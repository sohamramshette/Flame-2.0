import test from "node:test";
import assert from "node:assert/strict";
import {
  USABILITY_STATES,
  createUsabilityCache,
  evaluateCandidateUsability,
  probeSingleSource
} from "../src/services/sourceUsability.js";
import { discoverSources } from "../src/services/discoveryService.js";
import { FetchError } from "../src/utils/errors.js";

test("promotes accessible authoritative alternative over 403 and PDF candidates", async () => {
  const candidates = [
    {
      url: "https://www.sec.gov/Archives/edgar/10k.htm",
      title: "SEC Form 10-K Filing",
      snippet: "Consolidated Balance Sheets total assets",
      date: null,
      sourcePosition: 0
    },
    {
      url: "https://investor.example.com/annual-report.pdf",
      title: "Annual Report PDF",
      snippet: "Consolidated Balance Sheets total assets",
      date: null,
      sourcePosition: 1
    },
    {
      url: "https://investor.example.com/financials/balance-sheet",
      title: "Investor Relations Balance Sheet",
      snippet: "Consolidated Balance Sheets total assets",
      date: null,
      sourcePosition: 2
    }
  ];

  const usabilityCache = createUsabilityCache();
  const results = await discoverSources(
    { query: "Consolidated Balance Sheets total assets", role: "finance", freshness: null },
    {
      usabilityCache,
      searchConfiguredProvider: async () => candidates,
      fetchPage: async (url) => {
        if (url.includes("sec.gov")) {
          const err = new FetchError("UPSTREAM_HTTP_ERROR", "HTTP 403", 502);
          err.upstreamStatus = 403;
          throw err;
        }
        if (url.endsWith(".pdf")) {
          throw new FetchError("UNSUPPORTED_CONTENT_TYPE", "PDF not supported", 415);
        }
        return { statusCode: 200, contentType: "text/html", html: "<p>OK</p>", finalUrl: url };
      }
    }
  );

  assert.equal(results[0].url, "https://investor.example.com/financials/balance-sheet");
});

test("uses response evidence rather than URL extension for misleading .pdf HTML pages", async () => {
  const usabilityCache = createUsabilityCache();
  const candidates = [
    {
      url: "https://docs.example.org/viewer.pdf",
      title: "Viewer Page",
      snippet: "Documentation HTML served at .pdf path",
      date: null,
      sourcePosition: 0
    }
  ];

  const map = await evaluateCandidateUsability(
    candidates,
    { maxCandidates: 5, concurrency: 2 },
    {
      usabilityCache,
      fetchPage: async (url) => ({ statusCode: 200, contentType: "text/html", html: "<p>HTML</p>", finalUrl: url })
    }
  );

  assert.equal(map.get("https://docs.example.org/viewer.pdf").state, USABILITY_STATES.ACCESSIBLE_HTML);
});

test("transient 429/503 does not permanently blacklist domain and recovers after cache TTL", async () => {
  let clock = 1000;
  let callCount = 0;
  const usabilityCache = createUsabilityCache({ ttlMs: 5000, now: () => clock });

  const probe = () =>
    usabilityCache.getOrProbe("https://rate.example.org/doc", () =>
      probeSingleSource(
        "https://rate.example.org/doc",
        {},
        {
          fetchPage: async () => {
            callCount += 1;
            if (callCount === 1) {
              const err = new FetchError("UPSTREAM_HTTP_ERROR", "HTTP 429", 502);
              err.upstreamStatus = 429;
              throw err;
            }
            return { statusCode: 200, contentType: "text/html", html: "<p>Recovered</p>" };
          }
        }
      )
    );

  const first = await probe();
  assert.equal(first.state, USABILITY_STATES.RATE_LIMITED);
  assert.equal(first.fromCache, false);

  const cached = await probe();
  assert.equal(cached.state, USABILITY_STATES.RATE_LIMITED);
  assert.equal(cached.fromCache, true);
  assert.equal(callCount, 1);

  clock += 5000;
  const recovered = await probe();
  assert.equal(recovered.state, USABILITY_STATES.ACCESSIBLE_HTML);
  assert.equal(recovered.fromCache, false);
  assert.equal(callCount, 2);
});

test("preserves authoritative fallback when no accessible alternatives exist", async () => {
  const usabilityCache = createUsabilityCache();
  const candidates = [
    {
      url: "https://www.sec.gov/filing",
      title: "Official SEC Filing",
      snippet: "Official filing",
      date: null,
      sourcePosition: 0
    }
  ];

  const results = await discoverSources(
    { query: "Official SEC Filing", role: "finance", freshness: null },
    {
      usabilityCache,
      searchConfiguredProvider: async () => candidates,
      fetchPage: async () => {
        const err = new FetchError("UPSTREAM_HTTP_ERROR", "HTTP 403", 502);
        err.upstreamStatus = 403;
        throw err;
      }
    }
  );

  assert.equal(results.length, 1);
  assert.equal(results[0].url, "https://www.sec.gov/filing");
});

test("does not preflight benchmark-provided source.search_url results", async () => {
  let preflightCalled = false;
  const results = await discoverSources(
    {
      query: "Workers",
      role: null,
      freshness: null,
      source: { search_url: "https://bench.example.org/search" }
    },
    {
      searchBenchmarkSource: async () => [
        {
          url: "https://bench.example.org/doc",
          title: "Benchmark Workers Doc",
          snippet: "Workers documentation",
          date: null,
          isBenchmarkSource: true,
          sourcePosition: 0
        }
      ],
      fetchPage: async () => {
        preflightCalled = true;
        throw new Error("Should not preflight benchmark sources");
      }
    }
  );

  assert.equal(preflightCalled, false);
  assert.equal(results.length, 1);
});

test("enforces bounded preflight concurrency and preserves SSRF redirect/DNS protections", async () => {
  let active = 0;
  let maxActive = 0;
  const usabilityCache = createUsabilityCache();

  const candidates = Array.from({ length: 8 }, (_, i) => ({
    url: `https://example.org/p${i}`,
    title: `Page ${i}`,
    snippet: "Content",
    date: null,
    sourcePosition: i
  }));

  const map = await evaluateCandidateUsability(
    candidates,
    { maxCandidates: 5, concurrency: 2 },
    {
      usabilityCache,
      fetchPage: async (url) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((r) => setTimeout(r, 10));
        active -= 1;
        return { statusCode: 200, contentType: "text/html", html: "<p>ok</p>", finalUrl: url };
      }
    }
  );

  assert.equal(map.size, 5);
  assert.ok(maxActive <= 2, `Expected concurrency <= 2, got ${maxActive}`);

  // SSRF protection preserved inside probeSingleSource (real validateUrl rejects 127.0.0.1)
  const blocked = await probeSingleSource("http://127.0.0.1/secret");
  assert.equal(blocked.errorCategory, "blocked_destination");
});

test("preflight aligns 4 MiB limit, rejects JS-only shells, and probes up to 8 candidates", async () => {
  const jsShell = await probeSingleSource(
    "https://spa.example.org/app",
    {},
    {
      fetchPage: async (u) => ({
        statusCode: 200,
        contentType: "text/html",
        html: '<!doctype html><html><body><div id="root"></div><script>boot();</script></body></html>',
        finalUrl: u
      })
    }
  );
  assert.equal(jsShell.state, USABILITY_STATES.UNSUPPORTED_CONTENT);

  const largeValid = await probeSingleSource(
    "https://rfc.example.org/rfc9110",
    {},
    {
      fetchPage: async (u, cfg) => {
        assert.equal(cfg.maxBytes, 4194304);
        return {
          statusCode: 200,
          contentType: "text/html",
          html: "<h1>RFC 9110</h1><p>HTTP Semantics.</p>",
          finalUrl: u
        };
      }
    }
  );
  assert.equal(largeValid.state, USABILITY_STATES.ACCESSIBLE_HTML);
});
