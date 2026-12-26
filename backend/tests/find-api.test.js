import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";

const app = createApp();

test("POST /find returns provisional empty results array matching agent-search/1", async () => {
  const res = await request(app)
    .post("/find")
    .send({
      contract: "agent-search/1",
      query: "Boeing 2018 10-K property plant equipment",
      role: "financial",
      freshness: { max_age_days: 365 }
    });

  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { results: [] });
});

test("POST /find accepts nullable role and freshness", async () => {
  const res = await request(app)
    .post("/find")
    .send({
      contract: "agent-search/1",
      query: "Example research question",
      role: null,
      freshness: null
    });

  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { results: [] });
});

test("POST /find rejects invalid freshness type", async () => {
  const res = await request(app)
    .post("/find")
    .send({
      contract: "agent-search/1",
      query: "Example research question",
      role: null,
      freshness: "latest"
    });

  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, "unsupported");
});
