import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { processPage } from "../src/services/pagePipeline.js";
import { FetchError } from "../src/utils/errors.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFixture = (name) => fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8");

test("processPage runs fetch -> parse -> extract -> segment end-to-end with mocked fetch", async () => {
  const html = readFixture("article-noise.html");
  const result = await processPage(
    "https://example.com/blog/agentic-extraction",
    {},
    {
      fetchPage: async (url) => ({
        requestedUrl: url,
        finalUrl: url,
        statusCode: 200,
        contentType: "text/html",
        html,
        fetchedAt: "2026-12-26T10:00:00.000Z"
      })
    }
  );

  assert.equal(result.requestedUrl, "https://example.com/blog/agentic-extraction");
  assert.equal(result.finalUrl, "https://example.com/blog/agentic-extraction");
  assert.equal(result.title, "Understanding Agentic Extraction | TechBlog");
  assert.equal(result.fetchedAt, "2026-12-26T10:00:00.000Z");
  assert.ok(["readability", "dom-fallback"].includes(result.extractionMethod));
  assert.ok(Array.isArray(result.slices) && result.slices.length >= 1);
  assert.ok(Array.isArray(result.warnings));
});

test("processPage propagates FetchError safely without leaking internal details", async () => {
  await assert.rejects(
    processPage(
      "http://127.0.0.1/secret",
      {},
      {
        fetchPage: async () => {
          throw new FetchError("BLOCKED_DESTINATION", "The URL address is not publicly accessible.", 400);
        }
      }
    ),
    { code: "BLOCKED_DESTINATION", statusCode: 400 }
  );
});
