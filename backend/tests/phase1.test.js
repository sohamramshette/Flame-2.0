import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";

const app = createApp();

test("GET /api/health returns 200 and expected JSON", async () => {
  const response = await request(app).get("/api/health");
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {
    success: true,
    message: "SmartSlice API is running"
  });
});

test("POST /api/find returns 501 Not Implemented placeholder", async () => {
  const response = await request(app).post("/api/find").send({ query: "example" });
  assert.equal(response.status, 501);
  assert.deepEqual(response.body, {
    success: false,
    message: "Not implemented yet"
  });
});

test("POST /api/inspect returns 501 Not Implemented placeholder", async () => {
  const response = await request(app).post("/api/inspect").send({ url: "https://example.com" });
  assert.equal(response.status, 501);
  assert.deepEqual(response.body, {
    success: false,
    message: "Not implemented yet"
  });
});

test("POST /api/open returns 501 Not Implemented placeholder", async () => {
  const response = await request(app).post("/api/open").send({ slice_id: "slice_001" });
  assert.equal(response.status, 501);
  assert.deepEqual(response.body, {
    success: false,
    message: "Not implemented yet"
  });
});

test("Unknown routes return 404", async () => {
  const getUnknown = await request(app).get("/api/does-not-exist");
  assert.equal(getUnknown.status, 404);
  assert.deepEqual(getUnknown.body, {
    error: {
      code: "not_found",
      message: "Route not found."
    }
  });

  const postUnknown = await request(app).post("/unknown");
  assert.equal(postUnknown.status, 404);
  assert.deepEqual(postUnknown.body, {
    error: {
      code: "not_found",
      message: "Route not found."
    }
  });
});

test("Malformed JSON returns 400", async () => {
  const response = await request(app)
    .post("/api/find")
    .set("Content-Type", "application/json")
    .send('{"query":');

  assert.equal(response.status, 400);
  assert.deepEqual(response.body, {
    error: {
      code: "unsupported",
      message: "Request body must contain valid JSON."
    }
  });
});
