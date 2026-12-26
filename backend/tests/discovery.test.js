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
import {
  getSearchProviderStatus,
  searchConfiguredProvider
} from "../src/services/searchProviders/configuredSearchProvider.js";
import { discoverSources } from "../src/services/discoveryService.js";
import { FetchError } from "../src/utils/errors.js";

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

test("getSearchProviderStatus reports all configuration states accurately", () => {
  assert.deepEqual(
    getSearchProviderStatus({ provider: "", apiKey: "" }),
    { configured: false, provider: null, reason: "unconfigured" }
  );

  assert.deepEqual(
    getSearchProviderStatus({ provider: "", apiKey: "test-key" }),
    { configured: false, provider: null, reason: "missing_provider" }
  );

  assert.deepEqual(
    getSearchProviderStatus({ provider: "bing", apiKey: "test-key" }),
    { configured: false, provider: "bing", reason: "unsupported_provider" }
  );

  assert.deepEqual(
    getSearchProviderStatus({ provider: "tavily", apiKey: "   " }),
    { configured: false, provider: "tavily", reason: "missing_api_key" }
  );

  assert.deepEqual(
    getSearchProviderStatus({ provider: "  TaViLy ", apiKey: "test-key" }),
    { configured: true, provider: "tavily", reason: "ready" }
  );
});

test("searchConfiguredProvider returns [] without calling HTTP when unconfigured", async () => {
  let called = false;
  const results = await searchConfiguredProvider("smartslice query", {
    provider: "",
    apiKey: "",
    postJson: async () => {
      called = true;
      return { results: [] };
    }
  });

  assert.deepEqual(results, []);
  assert.equal(called, false);
});

test("searchConfiguredProvider maps valid Tavily results, filters unsafe URLs, and handles missing dates", async () => {
  let capturedPayload = null;
  const results = await searchConfiguredProvider("Cloudflare Workers paid plan", {
    provider: "tavily",
    apiKey: "test-key",
    postJson: async (payload) => {
      capturedPayload = payload;
      return {
        results: [
          {
            url: "https://developers.cloudflare.com:443/workers/platform/pricing/#plans",
            title: "  Workers Pricing  ",
            content: "  Minimum $5/month for paid plan.  ",
            published_date: "2025-02-14T10:30:00Z"
          },
          {
            url: "javascript:alert(1)",
            title: "Unsafe Link",
            content: "Should be filtered out"
          },
          {
            url: "ftp://files.example.com/archive.zip",
            title: "Non-HTTP Link",
            content: "Should also be filtered out"
          },
          {
            url: "https://example.org/notes",
            title: "",
            content: "Release notes without a published date",
            published_date: "not-a-date"
          }
        ]
      };
    }
  });

  assert.deepEqual(capturedPayload, {
    api_key: "test-key",
    query: "Cloudflare Workers paid plan",
    max_results: 10
  });

  assert.equal(results.length, 2);
  assert.deepEqual(results[0], {
    url: "https://developers.cloudflare.com/workers/platform/pricing/",
    title: "Workers Pricing",
    snippet: "Minimum $5/month for paid plan.",
    date: "2025-02-14",
    isBenchmarkSource: false,
    sourcePosition: 0
  });
  assert.deepEqual(results[1], {
    url: "https://example.org/notes",
    title: "https://example.org/notes",
    snippet: "Release notes without a published date",
    date: null,
    isBenchmarkSource: false,
    sourcePosition: 1
  });
});

test("searchConfiguredProvider handles malformed or empty provider responses gracefully", async () => {
  for (const malformed of [null, undefined, {}, { results: "invalid" }]) {
    const results = await searchConfiguredProvider("test query", {
      provider: "tavily",
      apiKey: "test-key",
      postJson: async () => malformed
    });
    assert.deepEqual(results, []);
  }
});

test("discoverSources keeps normal results untouched when already within 64 KiB limit", async () => {
  const query = "documentation runtime configuration limits architecture deployment authentication";
  const fixedNow = Date.parse("2025-03-01T00:00:00Z");
  const candidates = Array.from({ length: 3 }, (_, i) => ({
    url: `https://example.com/docs/page-${i}`,
    title: `Docs Page ${i} — documentation runtime configuration limits`,
    snippet: "Covers architecture, deployment, and authentication.",
    date: "2025-02-20",
    isBenchmarkSource: true,
    sourcePosition: i
  }));

  const results = await discoverSources(
    {
      query,
      role: "engineering",
      freshness: { max_age_days: 30 },
      source: { search_url: "https://example.com/search" }
    },
    { searchBenchmarkSource: async () => candidates, now: () => fixedNow }
  );

  assert.equal(results.length, 3);
  assert.ok(results[0].why.length > 80);
  assert.ok(Buffer.byteLength(JSON.stringify({ results }), "utf8") <= 65536);
});

test("discoverSources shortens oversized why descriptions to fit within 64 KiB", async () => {
  const query = "documentation runtime configuration limits architecture deployment authentication";
  const fixedNow = Date.parse("2025-03-01T00:00:00Z");
  // 10 results with ~6,350-char URLs exceed 65,536 bytes when `why` is > 120 chars,
  // but fit within 65,536 bytes once Step 1 shortens each `why` to 80 chars.
  const longSegment = "a".repeat(6320);
  const candidates = Array.from({ length: 10 }, (_, i) => ({
    url: `https://example.com/docs/${longSegment}-${i}`,
    title: `Docs Page ${i} — documentation runtime configuration limits`,
    snippet: "Covers architecture, deployment, and authentication.",
    date: "2025-02-20",
    isBenchmarkSource: true,
    sourcePosition: i
  }));

  const results = await discoverSources(
    {
      query,
      role: "engineering",
      freshness: { max_age_days: 30 },
      source: { search_url: "https://example.com/search" }
    },
    { searchBenchmarkSource: async () => candidates, now: () => fixedNow }
  );

  const totalBytes = Buffer.byteLength(JSON.stringify({ results }), "utf8");
  assert.equal(results.length, 10);
  assert.ok(totalBytes <= 65536, `Expected <= 65536 bytes, got ${totalBytes}`);
  for (const r of results) {
    assert.ok(r.why.length <= 80, `Expected why.length <= 80, got ${r.why.length}`);
    assert.ok(r.why.endsWith("..."));
  }
});

test("discoverSources drops lowest-ranked results when shortening why is not enough for 64 KiB", async () => {
  const query = "documentation runtime configuration limits architecture deployment authentication";
  const fixedNow = Date.parse("2025-03-01T00:00:00Z");
  // 10 results with ~10,000-char URLs still exceed 65,536 bytes even after shortening `why`,
  // forcing Step 2 to pop lowest-ranked results until the payload fits.
  const veryLongSegment = "b".repeat(10000);
  const candidates = Array.from({ length: 10 }, (_, i) => ({
    url: `https://example.com/docs/${veryLongSegment}-${i}`,
    title: `Docs Page ${i} — documentation runtime configuration limits`,
    snippet: "Covers architecture, deployment, and authentication.",
    date: "2025-02-20",
    isBenchmarkSource: true,
    sourcePosition: i
  }));

  const results = await discoverSources(
    {
      query,
      role: "engineering",
      freshness: { max_age_days: 30 },
      source: { search_url: "https://example.com/search" }
    },
    { searchBenchmarkSource: async () => candidates, now: () => fixedNow }
  );

  const totalBytes = Buffer.byteLength(JSON.stringify({ results }), "utf8");
  assert.ok(results.length > 0 && results.length < 10, `Expected fewer than 10 results, got ${results.length}`);
  assert.ok(totalBytes <= 65536, `Expected <= 65536 bytes, got ${totalBytes}`);
  for (const r of results) {
    assert.ok(r.why.length <= 80);
  }
});
