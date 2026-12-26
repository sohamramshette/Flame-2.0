import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";

const app = createApp();

test("accepts valid contract on root /find and returns JSON", async () => {
  const res = await request(app)
    .post("/find")
    .send({
      contract: "agent-search/1",
      query: "Pine Harbor ferry schedule",
      role: null,
      freshness: null
    });

  assert.equal(res.status, 200);
  assert.match(res.headers["content-type"], /application\/json/);
  assert.deepEqual(res.body, { results: [] });
});

test("rejects missing or unsupported contract version", async () => {
  for (const endpoint of ["/find", "/inspect", "/open"]) {
    const missing = await request(app).post(endpoint).send({ query: "test" });
    assert.equal(missing.status, 400);
    assert.equal(missing.body.error.code, "unsupported");

    const wrong = await request(app)
      .post(endpoint)
      .send({ contract: "agent-search/99", query: "test" });
    assert.equal(wrong.status, 400);
    assert.equal(wrong.body.error.code, "unsupported");
  }
});

test("rejects malformed JSON with contract error schema", async () => {
  const res = await request(app)
    .post("/inspect")
    .set("Content-Type", "application/json")
    .send('{"contract":"agent-search/1",');

  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, "unsupported");
  assert.equal(typeof res.body.error.message, "string");
});

test("rejects missing required fields and invalid field types", async () => {
  const findMissingQuery = await request(app)
    .post("/find")
    .send({ contract: "agent-search/1", query: "   ", role: null, freshness: null });
  assert.equal(findMissingQuery.status, 400);
  assert.equal(findMissingQuery.body.error.code, "unsupported");

  const inspectMissingUrl = await request(app)
    .post("/inspect")
    .send({ contract: "agent-search/1", query: "anything" });
  assert.equal(inspectMissingUrl.status, 400);
  assert.equal(inspectMissingUrl.body.error.code, "unsupported");

  const openMissingSlice = await request(app)
    .post("/open")
    .send({ contract: "agent-search/1", url: "https://example.com", slice_id: "" });
  assert.equal(openMissingSlice.status, 400);
  assert.equal(openMissingSlice.body.error.code, "unsupported");
});
