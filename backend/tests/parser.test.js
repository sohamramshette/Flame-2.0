import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parsePage } from "../src/services/parser.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFixture = (name) => fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8");

test("extracts page title, canonical URL, description, and language", () => {
  const html = readFixture("article-noise.html");
  const parsed = parsePage(html, "https://example.com/blog/agentic-extraction?utm=1");

  assert.equal(parsed.title, "Understanding Agentic Extraction | TechBlog");
  assert.equal(parsed.canonicalUrl, "https://example.com/blog/agentic-extraction");
  assert.equal(parsed.description, "How SmartSlice reduces token usage for AI agents.");
  assert.equal(parsed.language, "en");
  assert.equal(parsed.html, html);
});

test("resolves relative URLs, strips fragments, preserves query params, and ignores unsafe links", () => {
  const html = readFixture("links.html");
  const parsed = parsePage(html, "https://example.com/home");

  assert.deepEqual(parsed.links, [
    { text: "API Guide", url: "https://example.com/docs/api?version=2" },
    { text: "External Spec", url: "https://external.example.org/spec" }
  ]);
});

test("handles malformed HTML and normalizes whitespace", () => {
  const html = readFixture("malformed.html");
  const parsed = parsePage(html, "https://example.com/broken");

  assert.equal(parsed.title, "Broken HTML Page");
  assert.equal(parsed.finalUrl, "https://example.com/broken");
});

test("validates inputs and rejects empty HTML or invalid finalUrl", () => {
  assert.throws(() => parsePage("", "https://example.com"), { code: "EMPTY_PAGE_CONTENT" });
  assert.throws(() => parsePage("<html></html>", "not-a-url"), { code: "INVALID_URL" });
  assert.throws(() => parsePage("<html></html>", "ftp://example.com"), { code: "INVALID_URL" });
});
