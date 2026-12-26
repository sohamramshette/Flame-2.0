import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createFindController } from "../src/controllers/findController.js";
import { searchConfiguredProvider } from "../src/services/searchProviders/configuredSearchProvider.js";
import { discoverSources } from "../src/services/discoveryService.js";
import { emitDiagnostic } from "../src/utils/diagnostics.js";

function createProviderDeps(responseOrError) {
  const outcomes = [];
  const payloads = [];
  return {
    outcomes,
    payloads,
    deps: {
      provider: "tavily",
      apiKey: "test-only-key",
      postJson: async (payload) => {
        payloads.push(payload);
        if (responseOrError instanceof Error) throw responseOrError;
        return responseOrError;
      },
      diagnostics: {
        requestId: "test-request",
        queryLength: 12,
        onProviderOutcome: (outcome) => outcomes.push(outcome)
      }
    }
  };
}

test("searchConfiguredProvider forwards the complete query and retains valid HTTPS results", async () => {
  const { deps, outcomes, payloads } = createProviderDeps({
    statusCode: 200,
    data: {
      results: [
        {
          url: "https://docs.example.com/limits#section",
          title: "Limits",
          content: "Supported limits",
          published_date: "2025-02-01"
        }
      ]
    }
  });
  const query = "A complete, untruncated provider query. ".repeat(25);

  const results = await searchConfiguredProvider(query, deps);

  assert.equal(payloads[0].query, query);
  assert.equal(payloads[0].max_results, 10);
  assert.equal(results.length, 1);
  assert.equal(results[0].url, "https://docs.example.com/limits");
  assert.equal(results[0].title, "Limits");
  assert.equal(results[0].date, "2025-02-01");
  assert.equal(outcomes[0].errorCategory, "none");
  assert.equal(outcomes[0].httpStatusCategory, "2xx");
});

test("searchConfiguredProvider deduplicates valid results and reports rejected URLs", async () => {
  const { deps, outcomes } = createProviderDeps({
    statusCode: 200,
    data: {
      results: [
        { url: "https://example.com/page" },
        { url: "https://example.com/page#duplicate" },
        { url: "javascript:alert(1)" },
        { url: "https://user:password@example.com/private" },
        { url: "not a URL" }
      ]
    }
  });

  const results = await searchConfiguredProvider("query", deps);

  assert.equal(results.length, 1);
  assert.deepEqual(outcomes[0].sourceRejectionReasons, {
    invalid_url: 1,
    unsupported_scheme: 1,
    credentialed_url: 1,
    duplicate_url: 1
  });
  assert.equal(outcomes[0].errorCategory, "none");
});

test("searchConfiguredProvider distinguishes an empty successful response", async () => {
  const { deps, outcomes } = createProviderDeps({
    statusCode: 200,
    data: { results: [] }
  });

  assert.deepEqual(await searchConfiguredProvider("query", deps), []);
  assert.equal(outcomes[0].errorCategory, "empty_results");
  assert.equal(outcomes[0].httpStatusCategory, "2xx");
});

test("searchConfiguredProvider distinguishes authentication, rate-limit, and server failures", async () => {
  const cases = [
    [401, "invalid_credentials"],
    [403, "provider_forbidden"],
    [429, "rate_limited"],
    [503, "provider_5xx"]
  ];

  for (const [statusCode, expectedCategory] of cases) {
    const { deps, outcomes } = createProviderDeps({
      statusCode,
      data: { detail: "Provider error details are not logged." }
    });

    assert.deepEqual(await searchConfiguredProvider("query", deps), []);
    assert.equal(outcomes[0].errorCategory, expectedCategory);
    assert.equal(outcomes[0].httpStatusCategory, `${Math.floor(statusCode / 100)}xx`);
  }
});

test("provider authentication errors retain the /find response contract", async () => {
  const app = createApp({
    findHandler: createFindController({
      discoverSourcesFn: (requestData, { diagnostics }) => discoverSources(requestData, {
        provider: "tavily",
        apiKey: "test-only-key",
        diagnostics,
        postJson: async () => ({
          statusCode: 401,
          data: { detail: "Credential details are not returned to clients." }
        })
      })
    })
  });

  const response = await request(app)
    .post("/find")
    .send({
      contract: "agent-search/1",
      query: "Search query",
      role: null,
      freshness: null
    });

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { results: [] });
});

test("searchConfiguredProvider distinguishes malformed JSON and malformed response bodies", async () => {
  const malformedJson = createProviderDeps({
    statusCode: 200,
    malformedJson: true
  });
  assert.deepEqual(await searchConfiguredProvider("query", malformedJson.deps), []);
  assert.equal(malformedJson.outcomes[0].errorCategory, "malformed_json");

  const malformedResponse = createProviderDeps({
    statusCode: 200,
    data: { error: "Malformed provider response" }
  });
  assert.deepEqual(await searchConfiguredProvider("query", malformedResponse.deps), []);
  assert.equal(malformedResponse.outcomes[0].errorCategory, "malformed_response");
});

test("searchConfiguredProvider preserves partial results and reports unusable entries", async () => {
  const { deps, outcomes } = createProviderDeps({
    statusCode: 200,
    data: {
      results: [
        { url: "https://relevant.example/docs" },
        { url: "mailto:help@example.com" },
        { url: "https://also-relevant.example/page" }
      ]
    }
  });

  const results = await searchConfiguredProvider("query", deps);

  assert.equal(results.length, 2);
  assert.equal(outcomes[0].resultCount, 2);
  assert.equal(outcomes[0].sourceRejectionReasons.unsupported_scheme, 1);
});

test("relevant HTTPS results survive provider filtering and source ranking", async () => {
  const results = await discoverSources(
    { query: "Cloudflare Workers CPU time limits", role: "engineering", freshness: null },
    {
      provider: "tavily",
      apiKey: "test-only-key",
      postJson: async () => ({
        statusCode: 200,
        data: {
          results: [
            {
              url: "https://developers.cloudflare.com/workers/platform/limits/",
              title: "Workers platform limits",
              content: "CPU time limits and runtime documentation"
            },
            {
              url: "https://example.com/unrelated",
              title: "Unrelated gardening guide",
              content: "Plants and gardens"
            },
            { url: "javascript:alert(1)", title: "Rejected unsafe scheme" }
          ]
        }
      }),
      processPage: async () => ({ slices: [] })
    }
  );

  assert.equal(results.length, 2);
  assert.equal(results[0].url, "https://developers.cloudflare.com/workers/platform/limits/");
});

test("searchConfiguredProvider returns an empty list when unconfigured without calling Tavily", async () => {
  let called = false;
  const results = await searchConfiguredProvider("query", {
    provider: "",
    apiKey: "",
    postJson: async () => {
      called = true;
      return { statusCode: 200, data: { results: [] } };
    }
  });

  assert.deepEqual(results, []);
  assert.equal(called, false);
});

test("searchConfiguredProvider prefers TAVILY_API_KEY and falls back to SEARCH_API_KEY", async () => {
  const originalTavilyKey = process.env.TAVILY_API_KEY;
  const originalSearchKey = process.env.SEARCH_API_KEY;
  const receivedKeys = [];
  process.env.TAVILY_API_KEY = "primary-test-key";
  process.env.SEARCH_API_KEY = "legacy-test-key";

  try {
    const postJson = async ({ api_key }) => {
      receivedKeys.push(api_key);
      return { statusCode: 200, data: { results: [] } };
    };

    await searchConfiguredProvider("query", { provider: "tavily", postJson });
    delete process.env.TAVILY_API_KEY;
    await searchConfiguredProvider("query", { provider: "tavily", postJson });

    assert.deepEqual(receivedKeys, ["primary-test-key", "legacy-test-key"]);
  } finally {
    if (originalTavilyKey === undefined) delete process.env.TAVILY_API_KEY;
    else process.env.TAVILY_API_KEY = originalTavilyKey;
    if (originalSearchKey === undefined) delete process.env.SEARCH_API_KEY;
    else process.env.SEARCH_API_KEY = originalSearchKey;
  }
});

test("searchConfiguredProvider classifies a provider timeout without exposing its message", async () => {
  const timeout = new Error("The provider timed out.");
  timeout.code = "ETIMEDOUT";
  const { deps, outcomes } = createProviderDeps(timeout);

  await assert.rejects(searchConfiguredProvider("query", deps), timeout);
  assert.equal(outcomes[0].errorCategory, "provider_timeout");
  assert.equal(outcomes[0].httpStatusCategory, "unknown");
});

test("diagnostic logging is opt-in and only emits allowlisted metadata", () => {
  const originalFlag = process.env.SMARTSLICE_DIAGNOSTICS;
  const originalInfo = console.info;
  const lines = [];
  console.info = (line) => lines.push(line);

  try {
    delete process.env.SMARTSLICE_DIAGNOSTICS;
    emitDiagnostic("search.test", { requestId: "r1", query: "secret query", apiKey: "do-not-log" });
    assert.equal(lines.length, 0);

    process.env.SMARTSLICE_DIAGNOSTICS = "true";
    emitDiagnostic("search.test", {
      requestId: "r1",
      queryLength: 12,
      provider: "tavily",
      resultCount: 0,
      httpStatusCategory: "4xx",
      errorCategory: "invalid_credentials",
      elapsedMs: 3,
      query: "secret query",
      apiKey: "do-not-log"
    });

    assert.equal(lines.length, 1);
    assert.doesNotMatch(lines[0], /secret query|do-not-log/);
    assert.deepEqual(JSON.parse(lines[0]), {
      event: "search.test",
      requestId: "r1",
      queryLength: 12,
      provider: "tavily",
      resultCount: 0,
      httpStatusCategory: "4xx",
      errorCategory: "invalid_credentials",
      elapsedMs: 3
    });
  } finally {
    console.info = originalInfo;
    if (originalFlag === undefined) delete process.env.SMARTSLICE_DIAGNOSTICS;
    else process.env.SMARTSLICE_DIAGNOSTICS = originalFlag;
  }
});
