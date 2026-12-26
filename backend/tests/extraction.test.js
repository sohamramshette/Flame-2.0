import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cleanHtml } from "../src/utils/cleanHtml.js";
import { parsePage } from "../src/services/parser.js";
import { extractContent } from "../src/services/extractContent.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFixture = (name) => fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8");

test("cleanHtml removes scripts, styles, iframes, svgs, templates, and inline handlers", () => {
  const html = readFixture("unsafe-scripts.html");
  const cleaned = cleanHtml(html);

  assert.doesNotMatch(cleaned, /<script|<style|<noscript|<iframe|<svg|<template/i);
  assert.doesNotMatch(cleaned, /onload=|onclick=/i);
  assert.match(cleaned, /Safe Heading/);
  assert.match(cleaned, /Legitimate content that must survive cleaning/);
});

test("extractContent removes navigation, cookie, ad, and footer noise while keeping article content", () => {
  const parsed = parsePage(readFixture("article-noise.html"), "https://example.com/blog/agentic-extraction");
  const extracted = extractContent(parsed);

  const joined = extracted.blocks.map((b) => b.text).join("\n");
  assert.match(joined, /Targeted extraction retrieves only the section needed/);
  assert.match(joined, /Lower token cost/);
  assert.doesNotMatch(joined, /Buy Cloud Credits Now|We use cookies|Subscribe to our newsletter/);
  assert.equal(extracted.blocks.some((b) => b.type === "list"), true);
});

test("extractContent preserves structured tables with caption, headers, rows, and spans", () => {
  const parsed = parsePage(readFixture("financial-tables.html"), "https://example.com/finance");
  const extracted = extractContent(parsed);

  const tables = extracted.blocks.filter((b) => b.type === "table");
  assert.equal(tables.length, 2);

  assert.equal(tables[0].caption, "Quarterly revenue (USD millions)");
  assert.deepEqual(tables[0].headers, ["Quarter", "Revenue", "Growth YoY"]);
  assert.deepEqual(tables[0].rows[0], ["Q1 2025", "$12 million", "10%"]);

  assert.equal(tables[1].caption, "Merged Region Summary");
  assert.ok(tables[1].spans.some((s) => s.rowspan === 2 && s.text === "North America"));
  assert.equal(tables[1].rows[0][0], "North America");
  assert.equal(tables[1].rows[1][0], "North America");
});

test("extractContent preserves exact legal quotations", () => {
  const parsed = parsePage(readFixture("legal-quotes.html"), "https://example.com/license");
  const extracted = extractContent(parsed);

  const quote = extracted.blocks.find((b) => b.type === "quote");
  assert.ok(quote);
  assert.match(
    quote.text,
    /IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY/
  );
});

test("extractContent preserves documentation code blocks and links without duplication", () => {
  const parsed = parsePage(readFixture("docs-nested.html"), "https://example.com/docs");
  const extracted = extractContent(parsed);

  const code = extracted.blocks.find((b) => b.type === "code");
  assert.ok(code);
  assert.equal(code.language, "javascript");
  assert.match(code.text, /fetchPage\("https:\/\/example\.com"\)/);

  const configOccurrences = extracted.blocks.filter((b) => b.text.includes("Set FETCH_TIMEOUT_MS"));
  assert.equal(configOccurrences.length, 1);
});

test("extractContent falls back cleanly when Readability is unsuitable or returns null", () => {
  const forumParsed = parsePage(readFixture("forum-replies.html"), "https://example.com/forum/1");
  const forumExtracted = extractContent(forumParsed);
  const forumText = forumExtracted.blocks.map((b) => b.text).join("\n");
  assert.match(forumText, /Original Post by alice/);
  assert.match(forumText, /Reply 1 by bob/);
  assert.match(forumText, /Reply 2 by carol/);

  const minimalHtml = '<!doctype html><html><body><main><ul><li><a href="/docs/a">API Reference A</a></li><li><a href="/docs/b">API Reference B</a></li></ul></main></body></html>';
  const minimalParsed = parsePage(minimalHtml, "https://example.com/index");
  const minimalExtracted = extractContent(minimalParsed, { readabilityParse: () => null });
  assert.equal(minimalExtracted.extractionMethod, "dom-fallback");
  assert.equal(minimalExtracted.blocks[0].type, "list");
  assert.deepEqual(minimalExtracted.blocks[0].items, ["API Reference A", "API Reference B"]);
});
