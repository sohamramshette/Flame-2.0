import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parsePage } from "../src/services/parser.js";
import { extractContent } from "../src/services/extractContent.js";
import { segmentContent } from "../src/services/segmenter.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFixture = (name) => fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8");

test("segmentContent preserves nested heading hierarchy and deterministic slice IDs", () => {
  const parsed = parsePage(readFixture("docs-nested.html"), "https://example.com/docs");
  const extracted = extractContent(parsed);

  const slicesA = segmentContent(extracted);
  const slicesB = segmentContent(extracted);

  assert.deepEqual(slicesA, slicesB);

  const configSlice = slicesA.find((s) => s.heading === "Configuration");
  assert.ok(configSlice);
  assert.deepEqual(configSlice.headingPath, ["Documentation", "Getting Started", "Configuration"]);
  assert.match(configSlice.sliceId, /^slice-[0-9a-f]{12}$/);
  assert.match(configSlice.content, /FETCH_TIMEOUT_MS/);
});

test("segmentContent handles pages without headings", () => {
  const parsed = parsePage(readFixture("no-headings.html"), "https://example.com/essay");
  const extracted = extractContent(parsed);
  const slices = segmentContent(extracted);

  assert.equal(slices.length, 1);
  assert.equal(slices[0].heading, "Plain Essay Without Headings");
  assert.deepEqual(slices[0].headingPath, []);
  assert.match(slices[0].content, /First paragraph/);
  assert.match(slices[0].content, /Second paragraph/);
});

test("segmentContent splits oversized sections with overlap without duplicating or dropping content", () => {
  const parsed = parsePage(readFixture("oversized-section.html"), "https://example.com/spec");
  const extracted = extractContent(parsed);
  const slices = segmentContent(extracted, {
    targetSliceChars: 250,
    maxSliceChars: 350,
    overlapChars: 60
  });

  assert.ok(slices.length >= 2, `Expected multiple slices, got ${slices.length}`);
  assert.match(slices[0].content, /Sentence one establishes/);
  assert.match(slices[slices.length - 1].content, /Paragraph three concludes/);
  assert.match(slices[1].content, /^\[\.\.\./);
});

test("segmentContent keeps tables and exact quotes intact as semantic units", () => {
  const tableExtracted = extractContent(
    parsePage(readFixture("financial-tables.html"), "https://example.com/finance")
  );
  const tableSlices = segmentContent(tableExtracted);
  const revenueSlice = tableSlices.find((s) => s.heading === "Quarterly Revenue");
  assert.ok(revenueSlice);
  assert.equal(revenueSlice.type, "table");
  assert.match(revenueSlice.content, /\| Quarter \| Revenue \| Growth YoY \|/);
  assert.match(revenueSlice.content, /\| Q1 2025 \| \$12 million \| 10% \|/);

  const legalExtracted = extractContent(
    parsePage(readFixture("legal-quotes.html"), "https://example.com/license")
  );
  const legalSlices = segmentContent(legalExtracted);
  const liabilitySlice = legalSlices.find((s) => s.heading === "Section 4: Limitation of Liability");
  assert.ok(liabilitySlice);
  assert.equal(legalSlices.length > 0, true);
  assert.match(liabilitySlice.content, /IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE/);
});

test("segmentContent preserves structured blocks and scopes sliceId by source URL", () => {
  const tableExtracted = extractContent(
    parsePage(readFixture("financial-tables.html"), "https://example.com/finance-a")
  );
  const tableExtractedOtherUrl = extractContent(
    parsePage(readFixture("financial-tables.html"), "https://example.com/finance-b")
  );

  const slicesA = segmentContent(tableExtracted);
  const slicesB = segmentContent(tableExtractedOtherUrl);

  const revA = slicesA.find((s) => s.heading === "Quarterly Revenue");
  const revB = slicesB.find((s) => s.heading === "Quarterly Revenue");
  assert.ok(revA && revB);
  assert.notEqual(revA.sliceId, revB.sliceId);
  assert.equal(revA.blocks[0].type, "table");
  assert.deepEqual(revA.blocks[0].headers, ["Quarter", "Revenue", "Growth YoY"]);
});

test("segmentContent splits oversized tables by row boundaries while preserving headers", () => {
  const rows = Array.from({ length: 30 }, (_, idx) => [`Row ${idx + 1}`, `$${idx + 1}M`]);
  const tableLines = [
    "Table: Big Financial Table",
    "| Metric | Value |",
    "| --- | --- |",
    ...rows.map((r) => `| ${r[0]} | ${r[1]} |`)
  ].join("\n");

  const extracted = {
    title: "Big Report",
    finalUrl: "https://example.com/big-table",
    blocks: [
      { type: "heading", level: 1, text: "Financials", links: [] },
      {
        type: "table",
        caption: "Big Financial Table",
        headers: ["Metric", "Value"],
        rows,
        text: tableLines,
        links: []
      }
    ]
  };

  const slices = segmentContent(extracted, { targetSliceChars: 300, maxSliceChars: 400 });
  assert.ok(slices.length >= 2, `Expected table to split into >= 2 slices, got ${slices.length}`);
  for (const s of slices) {
    assert.equal(s.type, "table");
    assert.match(s.content, /Table: Big Financial Table/);
    assert.match(s.content, /\| Metric \| Value \|/);
  }
  assert.match(slices[0].content, /Row 1/);
  assert.match(slices[slices.length - 1].content, /Row 30/);
});

test("segmentContent handles duplicate headings, identical paragraphs, and URL normalization", () => {
  const html = `<!doctype html><html><body><main>
    <h2>Notes</h2><p>Identical paragraph text.</p>
    <h2>Notes</h2><p>Identical paragraph text.</p>
  </main></body></html>`;

  const extractedA = extractContent(parsePage(html, "https://example.com:443/dup#one"));
  const extractedB = extractContent(parsePage(html, "https://example.com/dup#two"));

  const slicesA = segmentContent(extractedA);
  const slicesB = segmentContent(extractedB);

  assert.equal(slicesA.length, 2);
  assert.notEqual(slicesA[0].sliceId, slicesA[1].sliceId);
  assert.deepEqual(slicesA, slicesB);
});
