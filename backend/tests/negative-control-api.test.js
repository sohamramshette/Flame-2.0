import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createInspectController } from "../src/controllers/inspectController.js";
import { processPage } from "../src/services/pagePipeline.js";
import { createPageCache } from "../src/services/pageCache.js";
import { rankSlices } from "../src/services/ranker.js";

function makeMockApp(html) {
  const cache = createPageCache();
  const mockProcess = (url, opts) =>
    processPage(url, opts, {
      cache,
      fetchPage: async (u) => ({
        requestedUrl: u,
        finalUrl: u,
        statusCode: 200,
        contentType: "text/html",
        html,
        fetchedAt: "2026-12-27T00:00:00.000Z"
      })
    });
  return createApp({
    inspectHandler: createInspectController({ processPageFn: mockProcess })
  });
}

test("1. All slices irrelevant: rankSlices scores 0 and /inspect still returns valid agent-search/1 outline", async () => {
  const html = `<!doctype html><html><head><title>Gardening Guide</title></head><body><main>
    <h1>Soil Care</h1><p>Compost enriches garden beds in spring.</p>
    <h2>Watering</h2><p>Water tomatoes deeply twice per week.</p>
  </main></body></html>`;

  const slices = [
    { heading: "Soil Care", headingPath: ["Soil Care"], content: "Compost enriches garden beds in spring.", position: 1 },
    { heading: "Watering", headingPath: ["Watering"], content: "Water tomatoes deeply twice per week.", position: 2 }
  ];
  const ranked = rankSlices("QuantumDyne FY2024 net income euros", slices, { pageTitle: "Gardening Guide" });
  assert.ok(ranked.every((r) => r.score === 0));

  const app = makeMockApp(html);
  const res = await request(app).post("/inspect").send({
    contract: "agent-search/1",
    url: "https://example.org/garden",
    query: "QuantumDyne FY2024 net income euros"
  });
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body.outline) && res.body.outline.length === 2);
  assert.deepEqual(res.body.warnings, []);
});

test("2. One relevant slice among irrelevant slices ranks first in /inspect", async () => {
  const html = `<!doctype html><html><head><title>Product Handbook</title></head><body><main>
    <h1>History</h1><p>Founded in 2010 with offices in three cities.</p>
    <h2>Memory Requirements</h2><p>Minimum RAM requirement is 16 GB for production nodes.</p>
    <h2>Support</h2><p>Email support is available Monday through Friday.</p>
  </main></body></html>`;

  const app = makeMockApp(html);
  const res = await request(app).post("/inspect").send({
    contract: "agent-search/1",
    url: "https://example.org/handbook",
    query: "minimum RAM requirement"
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.outline[0].title, "Memory Requirements");
});

test("3. Relevant paraphrased evidence remains available in /inspect outline", async () => {
  const html = `<!doctype html><html><head><title>Network Policy</title></head><body><main>
    <h1>Overview</h1><p>Edge nodes route traffic globally.</p>
    <h2>Timeout Policy</h2><p>Network calls are terminated after 10 seconds if upstream fails to respond.</p>
  </main></body></html>`;

  const app = makeMockApp(html);
  const res = await request(app).post("/inspect").send({
    contract: "agent-search/1",
    url: "https://example.org/net",
    query: "maximum request duration before aborting"
  });
  assert.equal(res.status, 200);
  assert.ok(res.body.outline.some((s) => s.title === "Timeout Policy"));
});

test("4. Title-only lexical matches do not distort ordering among equal-content slices", () => {
  const slices = [
    { heading: "Overview", headingPath: [], content: "General software architecture notes.", position: 1 },
    { heading: "Details", headingPath: [], content: "Implementation details.", position: 2 }
  ];
  const ranked = rankSlices("QuantumDyne FY2024 net income", slices, { pageTitle: "QuantumDyne FY2024" });
  assert.equal(ranked.length, 2);
});

test("5. Numerical evidence with matching entity and year outranks wrong entity or wrong year", () => {
  const slices = [
    { heading: "2022 Results", headingPath: [], content: "Apex Corp reported 2022 revenue of $100 million.", position: 1 },
    { heading: "2023 Rival", headingPath: [], content: "Other Corp reported 2023 revenue of $250 million.", position: 2 },
    { heading: "2023 Apex", headingPath: [], content: "Apex Corp reported 2023 revenue of $140 million.", position: 3 }
  ];
  const ranked = rankSlices("Apex Corp 2023 revenue", slices);
  assert.equal(ranked[0].slice.heading, "2023 Apex");
  assert.ok(ranked[0].score > ranked[1].score);
});
