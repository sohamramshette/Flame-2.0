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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFixture = (name) => fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8");

function makeMockApp(html) {
  const mockProcessPage = async (url) =>
    processPage(url, {}, {
      fetchPage: async (u) => ({
        requestedUrl: u,
        finalUrl: u,
        statusCode: 200,
        contentType: "text/html",
        html,
        fetchedAt: "2026-12-26T10:00:00.000Z"
      })
    });

  return createApp({
    inspectHandler: createInspectController({ processPageFn: mockProcessPage }),
    openHandler: createOpenController({ processPageFn: mockProcessPage })
  });
}

test("POST /open returns exact matching slice content, table structure, and excludes other slices", async () => {
  const app = makeMockApp(readFixture("financial-tables.html"));
  const url = "https://example.com/finance";

  const inspectRes = await request(app)
    .post("/inspect")
    .send({ contract: "agent-search/1", url, query: "Quarterly revenue" });
  assert.equal(inspectRes.status, 200);

  const targetSlice = inspectRes.body.outline.find((s) => s.title === "Quarterly Revenue");
  assert.ok(targetSlice);

  const openRes = await request(app)
    .post("/open")
    .send({ contract: "agent-search/1", url, slice_id: targetSlice.slice_id });

  assert.equal(openRes.status, 200);
  assert.equal(openRes.body.slice_id, targetSlice.slice_id);
  assert.equal(openRes.body.kind, "table");
  assert.equal(typeof openRes.body.content, "string");
  assert.match(openRes.body.content, /\| Quarter \| Revenue \| Growth YoY \|/);
  assert.match(openRes.body.content, /\$12 million/);
  assert.doesNotMatch(openRes.body.content, /Merged Region Summary/);
  assert.equal(openRes.body.date, null);
  assert.ok(Array.isArray(openRes.body.warnings));
});

test("POST /open preserves exact legal quotations", async () => {
  const app = makeMockApp(readFixture("legal-quotes.html"));
  const url = "https://example.com/license";

  const inspectRes = await request(app)
    .post("/inspect")
    .send({ contract: "agent-search/1", url, query: "Liability" });
  const target = inspectRes.body.outline.find((s) => s.title.includes("Limitation of Liability"));
  assert.ok(target);

  const openRes = await request(app)
    .post("/open")
    .send({ contract: "agent-search/1", url, slice_id: target.slice_id });

  assert.equal(openRes.status, 200);
  assert.match(
    openRes.body.content,
    /IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY/
  );
});

test("POST /open returns 404 not_found for unknown slice_id", async () => {
  const app = makeMockApp(readFixture("docs-nested.html"));
  const res = await request(app)
    .post("/open")
    .send({
      contract: "agent-search/1",
      url: "https://example.com/docs",
      slice_id: "slice-does-not-exist"
    });

  assert.equal(res.status, 404);
  assert.equal(res.body.error.code, "not_found");
});
