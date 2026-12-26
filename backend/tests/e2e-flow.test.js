import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createFindController } from "../src/controllers/findController.js";
import { createInspectController } from "../src/controllers/inspectController.js";
import { createOpenController } from "../src/controllers/openController.js";
import { discoverSources } from "../src/services/discoveryService.js";
import { processPage } from "../src/services/pagePipeline.js";
import { createPageCache } from "../src/services/pageCache.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFixture = (name) => fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8");

test("end-to-end offline find -> inspect -> open flow with mocked benchmark search source", async () => {
  const searchHtml = readFixture("search-cards.html");
  const targetPageHtml = readFixture("docs-nested.html");
  const cache = createPageCache();

  const mockFetchPage = async (url) => {
    if (url.includes("/search")) {
      return {
        requestedUrl: url,
        finalUrl: "https://bench.example.org/search",
        statusCode: 200,
        contentType: "text/html",
        html: searchHtml,
        fetchedAt: "2026-12-26T10:00:00.000Z"
      };
    }
    return {
      requestedUrl: url,
      finalUrl: url,
      statusCode: 200,
      contentType: "text/html",
      html: targetPageHtml,
      fetchedAt: "2026-12-26T10:00:00.000Z"
    };
  };

  const mockProcessPage = (url) => processPage(url, {}, { cache, fetchPage: mockFetchPage });

  const app = createApp({
    findHandler: createFindController({
      discoverSourcesFn: (req) =>
        discoverSources(req, {
          validateUrl: async (u) => ({ url: new URL(u) }),
          fetchPage: mockFetchPage
        })
    }),
    inspectHandler: createInspectController({ processPageFn: mockProcessPage }),
    openHandler: createOpenController({ processPageFn: mockProcessPage })
  });

  // 1. /find
  const findRes = await request(app)
    .post("/find")
    .send({
      contract: "agent-search/1",
      query: "Workers runtime limits configuration",
      role: "engineering",
      freshness: null,
      source: { search_url: "https://bench.example.org/search" }
    });

  assert.equal(findRes.status, 200);
  assert.ok(findRes.body.results.length >= 1);
  assert.ok(Buffer.byteLength(JSON.stringify(findRes.body), "utf8") <= 65536);

  const chosenUrl = findRes.body.results[0].url;

  // 2. /inspect
  const inspectRes = await request(app)
    .post("/inspect")
    .send({
      contract: "agent-search/1",
      url: chosenUrl,
      query: "FETCH_TIMEOUT_MS"
    });

  assert.equal(inspectRes.status, 200);
  assert.equal(inspectRes.body.outline[0].title, "Configuration");

  // 3. /open
  const openRes = await request(app)
    .post("/open")
    .send({
      contract: "agent-search/1",
      url: chosenUrl,
      slice_id: inspectRes.body.outline[0].slice_id
    });

  assert.equal(openRes.status, 200);
  assert.match(openRes.body.content, /FETCH_TIMEOUT_MS/);
});
