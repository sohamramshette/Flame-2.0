import test from "node:test";
import assert from "node:assert/strict";
import { segmentContent } from "../src/services/segmenter.js";
import { rankSlices } from "../src/services/ranker.js";
import { countTokens } from "../src/services/tokenizer.js";

test("segmentContent splits medium-large multi-row tables (>2500 chars) into header-preserving windows", () => {
  const rows = Array.from({ length: 45 }, (_, i) => [
    `Line Item ${i} Extended Description`,
    `${1000 + i * 17}`,
    `${900 + i * 13}`,
    `${800 + i * 11}`
  ]);
  const tableBlock = {
    type: "table",
    caption: "Consolidated Balance Sheets ($ millions)",
    headers: ["Line Item", "FY2023", "FY2022", "FY2021"],
    rows,
    text: [
      "Table: Consolidated Balance Sheets ($ millions)",
      "| Line Item | FY2023 | FY2022 | FY2021 |",
      "| --- | --- | --- | --- |",
      ...rows.map((r) => `| ${r.join(" | ")} |`)
    ].join("\n")
  };

  assert.ok(tableBlock.text.length > 2500 && tableBlock.text.length < 8000);

  const slices = segmentContent({
    finalUrl: "https://example.com/10k",
    title: "Form 10-K",
    blocks: [
      { type: "heading", level: 2, text: "Balance Sheet" },
      tableBlock
    ]
  });

  assert.ok(slices.length >= 2, "Expected large table to split into multiple row windows");
  for (const s of slices) {
    assert.ok(s.content.includes("Table: Consolidated Balance Sheets ($ millions)"));
    assert.ok(s.content.includes("| Line Item | FY2023 | FY2022 | FY2021 |"));
    assert.equal(s.heading, "Balance Sheet");
  }

  const ranked = rankSlices("Line Item 37 FY2023", slices);
  assert.ok(ranked[0].slice.content.includes("Line Item 37"));
  assert.ok(countTokens(ranked[0].slice.content) < countTokens(tableBlock.text));
});

test("rankSlices preserves negation and exact numeric/unit evidence", () => {
  const slices = [
    {
      heading: "Defaults",
      headingPath: ["Docs", "Defaults"],
      content: "Foreign key constraints are NOT enforced by default.",
      position: 1
    },
    {
      heading: "Limits",
      headingPath: ["Docs", "Limits"],
      content: "Maximum isolate memory is 128 MB per Worker.",
      position: 2
    }
  ];
  const r1 = rankSlices("Are foreign keys NOT enforced?", slices);
  assert.equal(r1[0].slice.heading, "Defaults");
  const r2 = rankSlices("128 MB memory limit", slices);
  assert.equal(r2[0].slice.heading, "Limits");
});
