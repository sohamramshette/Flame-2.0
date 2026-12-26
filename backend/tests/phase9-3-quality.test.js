import test from "node:test";
import assert from "node:assert/strict";
import { extractBlocks } from "../src/utils/extractBlocks.js";
import { extractContent } from "../src/services/extractContent.js";
import { segmentContent } from "../src/services/segmenter.js";
import { countTokens } from "../src/services/tokenizer.js";

test("extractBlocks strips trailing permalink glyphs while preserving C# and F#", () => {
  const html = `
    <h1>HTTP#</h1>
    <h2>Coroutines¶</h2>
    <h3>6.4 Bash Conditional Expressions ¶</h3>
    <h3>C#</h3>
    <h3>F#</h3>
    <p>Sample content paragraph.</p>
  `;
  const blocks = extractBlocks(html, "https://example.com/docs");
  const headings = blocks.filter((b) => b.type === "heading").map((b) => b.text);
  assert.deepEqual(headings, [
    "HTTP",
    "Coroutines",
    "6.4 Bash Conditional Expressions",
    "C#",
    "F#"
  ]);
});

test("extractContent uses dom-fallback when Readability strips all headings (>=3 in fallback)", () => {
  const html = `
    <!doctype html>
    <html>
      <head><title>Limits</title></head>
      <body>
        <main>
          <h1>Limits</h1>
          <p>Overview paragraph.</p>
          <h2>CPU time</h2>
          <p>Workers allow 50 ms CPU time on paid plans.</p>
          <h2>Memory</h2>
          <p>Workers allow 128 MB memory per isolate.</p>
          <h2>Subrequests</h2>
          <p>Up to 50 subrequests on free plans.</p>
        </main>
      </body>
    </html>
  `;
  const result = extractContent(
    { html, finalUrl: "https://example.com/limits", title: "Limits" },
    {
      readabilityParse: () => ({
        title: "Limits",
        content: "<p>Workers allow 50 ms CPU time on paid plans. Workers allow 128 MB memory per isolate.</p>"
      })
    }
  );
  assert.equal(result.extractionMethod, "dom-fallback");
  assert.ok(result.blocks.filter((b) => b.type === "heading").length >= 3);
});

test("segmentContent deduplicates exact duplicate slices (>=40 chars) and keeps deterministic IDs", () => {
  const repeatedText =
    "This exact paragraph is repeated identically in two sections and exceeds forty characters easily.";
  const extracted = {
    finalUrl: "https://example.com/dup",
    title: "Dup Test",
    blocks: [
      { type: "heading", level: 2, text: "Section A" },
      { type: "paragraph", text: repeatedText },
      { type: "heading", level: 2, text: "Section B" },
      { type: "paragraph", text: repeatedText },
      { type: "heading", level: 2, text: "Unique" },
      { type: "paragraph", text: "Unique section text that should remain untouched in the output." }
    ]
  };
  const first = segmentContent(extracted);
  const second = segmentContent(extracted);
  assert.equal(first.length, 2);
  assert.deepEqual(
    first.map((s) => s.sliceId),
    second.map((s) => s.sliceId)
  );
});

test("segmentContent splits oversized code and list blocks without losing lines or fences", () => {
  const lines = Array.from({ length: 300 }, (_, i) => `const item_${i} = "value_${i}_padding_text";`);
  const codeText = lines.join("\n");
  const listItems = Array.from({ length: 250 }, (_, i) => `- Entry number ${i}: detailed description text.`);
  const listText = listItems.join("\n");

  const extracted = {
    finalUrl: "https://example.com/large",
    title: "Large Blocks",
    blocks: [
      { type: "heading", level: 2, text: "Big Code" },
      { type: "code", language: "js", text: codeText },
      { type: "heading", level: 2, text: "Big List" },
      { type: "list", ordered: false, items: listItems, text: listText }
    ]
  };

  const slices = segmentContent(extracted);
  assert.ok(slices.length > 2, "Expected oversized blocks to be split into multiple slices");
  for (const s of slices) {
    assert.ok(s.content.length <= 8500, `Slice exceeded bound: ${s.content.length}`);
    assert.ok(countTokens(s.content) > 0);
  }
  assert.ok(slices.some((s) => s.content.includes("const item_0 =")));
  assert.ok(slices.some((s) => s.content.includes("const item_299 =")));
  assert.ok(slices.some((s) => s.content.includes("Entry number 249")));
});
