import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";
import { clearPages, setPage } from "../src/services/cache.js";
import { countTokens } from "../src/services/tokenizer.js";

const app = createApp();

test("API validates required query and URL inputs with JSON errors", async () => {
  const findResponse = await request(app).post("/find").send({});
  assert.equal(findResponse.status, 400);
  assert.equal(findResponse.body.error.code, "INVALID_REQUEST");

  const inspectResponse = await request(app).post("/inspect").send({
    url: "http://127.0.0.1/",
    query: "anything"
  });
  assert.equal(inspectResponse.status, 400);
  assert.equal(inspectResponse.body.error.code, "BLOCKED_ADDRESS");

  const malformedJson = await request(app)
    .post("/find")
    .set("Content-Type", "application/json")
    .send('{"query":');
  assert.equal(malformedJson.status, 400);
  assert.equal(malformedJson.body.error.code, "INVALID_JSON");
});

test("open requires the URL to have been inspected first", async () => {
  const response = await request(app).post("/open").send({
    url: "https://93.184.216.34/",
    slice_id: "slice_001"
  });
  assert.equal(response.status, 404);
  assert.equal(response.body.error.code, "SLICE_NOT_FOUND");
});

test("open returns one cached slice with source and measured payload tokens", async () => {
  const url = "https://93.184.216.34/";
  clearPages();
  setPage(url, {
    url,
    originalTokens: 1000,
    slices: [{
      slice_id: "slice_001",
      heading: "Requirements",
      content: "The minimum requirement is 8 GB RAM.",
      context: "System documentation"
    }]
  });

  const response = await request(app).post("/open").send({ url, slice_id: "slice_001" });
  assert.equal(response.status, 200);
  assert.equal(response.body.content, "The minimum requirement is 8 GB RAM.");
  assert.equal(response.body.source_reference.section, "Requirements");
  assert.equal(response.body.returned_tokens, countTokens(JSON.stringify({
    url,
    slice_id: "slice_001",
    heading: "Requirements",
    content: "The minimum requirement is 8 GB RAM.",
    surrounding_context: "System documentation",
    source_reference: { url, section: "Requirements" },
    warnings: []
  })));
});
