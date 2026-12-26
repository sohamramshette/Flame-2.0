import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createInspectController } from "../src/controllers/inspectController.js";
import { createOpenController } from "../src/controllers/openController.js";
import { processPage } from "../src/services/pagePipeline.js";
import { createPageCache } from "../src/services/pageCache.js";
import { countTokens } from "../src/services/tokenizer.js";
import { FetchError } from "../src/utils/errors.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFixture = (name) => fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8");

function makeMockApp(html, fetchError = null) {
  const mockProcessPage = async (url) => {
    if (fetchError) throw fetchError;
    return processPage(url, {}, {
      fetchPage: async (u) => ({
        requestedUrl: u,
        finalUrl: u,
        statusCode: 200,
        contentType: "text/html",
        html,
        fetchedAt: "2026-12-26T10:00:00.000Z"
      })
    });
  };
  return createApp({
    inspectHandler: createInspectController({ processPageFn: mockProcessPage }),
    openHandler: createOpenController({ processPageFn: mockProcessPage })
  });
}

test("POST /inspect ranks relevant slice first with exact cl100k_base tokens and /open retrieves it", async () => {
  const app = makeMockApp(readFixture("docs-nested.html"));
  const url = "https://example.com/docs";
  const inspectRes = await request(app)
    .post("/inspect")
    .send({
      contract: "agent-search/1",
      url,
      query: "Which configuration option controls FETCH_TIMEOUT_MS?"
    });

  assert.equal(inspectRes.status, 200);
  assert.ok(Buffer.byteLength(JSON.stringify(inspectRes.body), "utf8") <= 65536);
  assert.equal(inspectRes.body.outline[0].title, "Configuration");

  const topSlice = inspectRes.body.outline[0];
  const openRes = await request(app)
    .post("/open")
    .send({ contract: "agent-search/1", url, slice_id: topSlice.slice_id });

  assert.equal(openRes.status, 200);
  assert.equal(openRes.body.slice_id, topSlice.slice_id);
  assert.equal(topSlice.tokens, countTokens(openRes.body.content));
});

test("cached /inspect + /open fetches webpage once, reuses across queries, and guarantees token consistency", async () => {
  let fetchCount = 0;
  let clock = 1000;
  const cache = createPageCache({ ttlMs: 5000, maxEntries: 10, now: () => clock });
  const html = `<!doctype html><html><head><title>Multi-type Page</title></head><body><main>
    <h1>Overview</h1>
    <p>Café résumé Zürich 日本語テスト with "exact quotes" and Unicode.</p>
    <h2>Financial Table</h2>
    <table><thead><tr><th>Year</th><th>Revenue</th></tr></thead><tbody><tr><td>2025</td><td>$10M</td></tr></tbody></table>
    <h2>Code Example</h2>
    <pre><code class="language-js">const x = "hello";</code></pre>
  </main></body></html>`;

  const cachedProcessPage = (url) =>
    processPage(url, {}, {
      cache,
      fetchPage: async (u) => {
        fetchCount += 1;
        return {
          requestedUrl: u,
          finalUrl: u,
          statusCode: 200,
          contentType: "text/html",
          html,
          fetchedAt: "2026-12-26T10:00:00.000Z"
        };
      }
    });

  const app = createApp({
    inspectHandler: createInspectController({ processPageFn: cachedProcessPage }),
    openHandler: createOpenController({ processPageFn: cachedProcessPage })
  });

  const url = "https://example.com/cached-page";
  const inspect1 = await request(app)
    .post("/inspect")
    .send({ contract: "agent-search/1", url, query: "Financial Table" });
  assert.equal(inspect1.status, 200);
  assert.equal(fetchCount, 1);

  const inspect2 = await request(app)
    .post("/inspect")
    .send({ contract: "agent-search/1", url, query: "Code Example" });
  assert.equal(inspect2.status, 200);
  assert.equal(fetchCount, 1);
  assert.equal(inspect2.body.outline[0].title, "Code Example");

  for (const item of inspect1.body.outline) {
    const openRes = await request(app)
      .post("/open")
      .send({ contract: "agent-search/1", url, slice_id: item.slice_id });
    assert.equal(openRes.status, 200);
    assert.equal(fetchCount, 1);
    assert.equal(item.tokens, countTokens(openRes.body.content));
    assert.ok(Buffer.byteLength(JSON.stringify(openRes.body), "utf8") <= 262144);
  }

  // Advance clock past TTL -> triggers reprocessing
  clock += 6000;
  const inspect3 = await request(app)
    .post("/inspect")
    .send({ contract: "agent-search/1", url, query: "Overview" });
  assert.equal(inspect3.status, 200);
  assert.equal(fetchCount, 2);
});

test("POST /inspect returns outline with valid slice_id values and warnings array", async () => {
  const app = makeMockApp(readFixture("docs-nested.html"));
  const res = await request(app)
    .post("/inspect")
    .send({
      contract: "agent-search/1",
      url: "https://example.com/docs",
      query: "FETCH_TIMEOUT_MS"
    });

  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body.outline));
  assert.ok(res.body.outline.length >= 1);
  assert.ok(Array.isArray(res.body.warnings));

  for (const item of res.body.outline) {
    assert.equal(typeof item.slice_id, "string");
    assert.ok(item.slice_id.length >= 1 && item.slice_id.length <= 200);
    assert.ok(["section", "table", "chart"].includes(item.kind));
    assert.equal(typeof item.title, "string");
    assert.ok(Number.isInteger(item.tokens) && item.tokens >= 0);
    assert.equal(item.content, undefined);
  }
});

test("POST /inspect produces deterministic slice IDs on repeated requests", async () => {
  const app = makeMockApp(readFixture("financial-tables.html"));
  const payload = {
    contract: "agent-search/1",
    url: "https://example.com/finance",
    query: "Q1 revenue"
  };

  const first = await request(app).post("/inspect").send(payload);
  const second = await request(app).post("/inspect").send(payload);

  assert.equal(first.status, 200);
  assert.deepEqual(first.body.outline, second.body.outline);
});

test("POST /inspect maps blocked destination and fetch failures safely", async () => {
  const blockedApp = makeMockApp(
    "",
    new FetchError("BLOCKED_DESTINATION", "The URL address is not publicly accessible.", 400)
  );
  const blockedRes = await request(blockedApp)
    .post("/inspect")
    .send({ contract: "agent-search/1", url: "http://127.0.0.1/", query: "test" });
  assert.equal(blockedRes.status, 400);
  assert.equal(blockedRes.body.error.code, "blocked");

  const timeoutApp = makeMockApp(
    "",
    new FetchError("UPSTREAM_TIMEOUT", "The webpage request timed out.", 504)
  );
  const timeoutRes = await request(timeoutApp)
    .post("/inspect")
    .send({ contract: "agent-search/1", url: "https://example.com/slow", query: "test" });
  assert.equal(timeoutRes.status, 504);
  assert.equal(timeoutRes.body.error.code, "internal");
});
