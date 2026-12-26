import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  extractSearchCandidates,
  buildSearchTargetUrl,
  searchBenchmarkSource
} from "../src/services/searchProviders/benchmarkSearchProvider.js";
import { extractDirectUrlCandidates } from "../src/services/searchProviders/directUrlProvider.js";
import { discoverSources } from "../src/services/discoveryService.js";
import { AppError, FetchError } from "../src/utils/errors.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFixture = (name) => fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8");

test("extractSearchCandidates resolves relative URLs, preserves query params, deduplicates, and filters unsafe links", () => {
  const html = readFixture("search-cards.html");
  const candidates = extractSearchCandidates(
    html,
    "https://dyn-123.bench.example.org/search?token=abc",
    { isBenchmarkSource: true }
  );

  assert.equal(candidates.length, 2);
  assert.equal(candidates[0].url, "https://dyn-123.bench.example.org/docs/workers-pricing?plan=paid");
  assert.equal(candidates[0].date, "2025-02-01");
  assert.equal(candidates[1].url, "https://dyn-123.bench.example.org/docs/workers-limits");
  assert.equal(candidates[1].date, "2024-06-01");
});

test("buildSearchTargetUrl preserves dynamic domains and existing query parameters", () => {
  const target = buildSearchTargetUrl(
    "https://tenant-99.bench.example.org/search?token=secret123",
    "workers paid plan"
  );
  const parsed = new URL(target);
  assert.equal(parsed.hostname, "tenant-99.bench.example.org");
  assert.equal(parsed.searchParams.get("token"), "secret123");
  assert.equal(parsed.searchParams.get("q"), "workers paid plan");
});

test("searchBenchmarkSource does not silently fall back when benchmark source fails", async () => {
  await assert.rejects(
    searchBenchmarkSource(
      "https://bench.example.org/search",
      "test",
      {
        validateUrl: async () => ({ url: new URL("https://bench.example.org/search") }),
        fetchPage: async () => {
          throw new FetchError("UPSTREAM_TIMEOUT", "The webpage request timed out.", 504);
        }
      }
    ),
    { code: "UPSTREAM_TIMEOUT" }
  );
});

test("extractDirectUrlCandidates validates public URLs in query and blocks private/loopback URLs", async () => {
  const valid = await extractDirectUrlCandidates(
    "Check https://example.com/docs for limits",
    { resolveHost: async () => [{ address: "93.184.216.34", family: 4 }] }
  );
  assert.equal(valid.length, 1);
  assert.equal(valid[0].url, "https://example.com/docs");

  await assert.rejects(
    extractDirectUrlCandidates("Inspect http://127.0.0.1/secret"),
    { code: "BLOCKED_DESTINATION" }
  );
  await assert.rejects(
    extractDirectUrlCandidates("Inspect http://169.254.169.254/latest/meta-data/"),
    { code: "BLOCKED_DESTINATION" }
  );
});

test("discoverSources caps results at 10 and returns empty array when no provider is configured", async () => {
  const empty = await discoverSources(
    { query: "plain query without url", role: null, freshness: null },
    { searchConfiguredProvider: async () => [] }
  );
  assert.deepEqual(empty, []);

  const manyCandidates = Array.from({ length: 15 }, (_, i) => ({
    url: `https://example.com/page-${i}`,
    title: `Result ${i} documentation`,
    snippet: "Relevant documentation snippet",
    date: null,
    isBenchmarkSource: true,
    sourcePosition: i
  }));

  const capped = await discoverSources(
    { query: "documentation", role: "engineering", freshness: null, source: { search_url: "https://example.com/search" } },
    { searchBenchmarkSource: async () => manyCandidates }
  );
  assert.equal(capped.length, 10);
  for (const r of capped) {
    assert.ok(r.trust >= 0 && r.trust <= 1);
    assert.ok(r.why.length <= 300);
  }
});

test("configured search skips inaccessible sources and promotes the next fetchable candidate", async () => {
  const candidates = Array.from({ length: 5 }, (_, index) => ({
    url: `https://example.com/result-${index + 1}`,
    title: "Ukraine total medals Sydney 2000 Olympics",
    snippet: "Ukraine total medals Sydney 2000 Olympics",
    date: null,
    trust: 0.65,
    sourcePosition: index
  }));
  const attempts = [];

  const results = await discoverSources(
    { query: "Ukraine total medals Sydney 2000 Olympics", role: null, freshness: null },
    {
      searchConfiguredProvider: async () => candidates,
      processPage: async (url, options) => {
        attempts.push({ url, timeoutMs: options.fetchConfig.timeoutMs });
        if (url === candidates[0].url) {
          const error = new FetchError("UPSTREAM_HTTP_ERROR", "Upstream returned 403.", 502);
          error.upstreamStatus = 403;
          throw error;
        }
        if (url === candidates[1].url) {
          throw new AppError("DNS lookup failed.", 502, "DNS_LOOKUP_FAILED");
        }
        if (url === candidates[2].url) {
          throw new FetchError("UPSTREAM_TIMEOUT", "The webpage request timed out.", 504);
        }
        return { slices: [] };
      }
    }
  );

  assert.deepEqual(attempts.map((attempt) => attempt.url), candidates.slice(0, 4).map((item) => item.url));
  assert.ok(attempts.every((attempt) => attempt.timeoutMs === 1500));
  assert.equal(results[0].url, candidates[3].url);
  assert.equal(results[1].url, candidates[4].url);
});

test("configured-source preflight rethrows unexpected programming errors", async () => {
  const candidates = [{
    url: "https://example.com/result",
    title: "Relevant result",
    snippet: "Relevant result",
    date: null,
    trust: 0.65,
    sourcePosition: 0
  }];

  await assert.rejects(
    discoverSources(
      { query: "relevant result", role: null, freshness: null },
      {
        searchConfiguredProvider: async () => candidates,
        processPage: async () => {
          throw new Error("unexpected implementation failure");
        }
      }
    ),
    { message: "unexpected implementation failure" }
  );
});

test("benchmark-supplied search results are not preflighted or silently replaced", async () => {
  const candidates = [{
    url: "https://example.com/benchmark-result",
    title: "Relevant result",
    snippet: "Relevant result",
    date: null,
    trust: 0.65,
    sourcePosition: 0,
    isBenchmarkSource: true
  }];
  let preflightCalls = 0;

  const results = await discoverSources(
    {
      query: "relevant result",
      role: null,
      freshness: null,
      source: { search_url: "https://example.com/search" }
    },
    {
      searchBenchmarkSource: async () => candidates,
      processPage: async () => {
        preflightCalls += 1;
        throw new Error("benchmark source fallback must not run");
      }
    }
  );

  assert.equal(preflightCalls, 0);
  assert.equal(results[0].url, candidates[0].url);
});
