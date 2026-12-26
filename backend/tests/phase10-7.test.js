import test from "node:test";
import assert from "node:assert/strict";
import { extractBlocks } from "../src/utils/extractBlocks.js";
import { segmentContent } from "../src/services/segmenter.js";
import { rankSlices } from "../src/services/ranker.js";

test("extractBlocks + segmentContent preserve merged cells, units, negatives, percentages, dates, and footnotes", () => {
  const html = `
    <h2>FY2023 Regional Results</h2>
    <table>
      <caption>Revenue &amp; Margin ($ millions) *</caption>
      <thead>
        <tr>
          <th rowspan="2">Region</th>
          <th colspan="2">Reporting Period 2023-12-31</th>
        </tr>
        <tr>
          <th>Net Change</th>
          <th>Margin %</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th>North America</th>
          <td>-$142.5M</td>
          <td>-3.4%</td>
        </tr>
        <tr>
          <th>Europe</th>
          <td>$88.0M</td>
          <td>12.1%</td>
        </tr>
      </tbody>
    </table>
    <p>* Restated per 2024 footnote update.</p>
  `;
  const blocks = extractBlocks(html, "https://example.com/finance");
  const table = blocks.find((b) => b.type === "table");
  assert.ok(table);
  assert.ok(table.spans && table.spans.length >= 2);
  assert.match(table.text, /-\$142\.5M/);
  assert.match(table.text, /-3\.4%/);
  assert.match(table.text, /2023-12-31/);
  assert.match(table.caption, /\$ millions/);

  const slices = segmentContent({
    finalUrl: "https://example.com/finance",
    title: "Annual Report",
    blocks
  });
  // Small table remains intact as a single slice with its footnote and heading
  assert.equal(slices.length, 1);
  assert.equal(slices[0].heading, "FY2023 Regional Results");
  assert.match(slices[0].content, /Restated per 2024 footnote update/);
});

test("segmentContent preserves caption and headers across split slices with long row descriptions", () => {
  const rows = Array.from({ length: 20 }, (_, i) => [
    `Metric ${i} (${2020 + (i % 5)})`,
    `Detailed operational explanation for row ${i} with units (${i * 10} ms, ${i + 1}.5% change, negative variance -${i})`.repeat(2),
    `${i % 2 === 0 ? "" : `$${i}.2M`}`
  ]);
  const tableText = [
    "Table: Long Spec Table (ms / % / $M)",
    "| Metric | Description | Value |",
    "| --- | --- | --- |",
    ...rows.map((r) => `| ${r.join(" | ")} |`)
  ].join("\n");

  const slices = segmentContent({
    finalUrl: "https://example.com/spec",
    title: "Spec",
    blocks: [
      { type: "heading", level: 2, text: "Specifications" },
      {
        type: "table",
        caption: "Long Spec Table (ms / % / $M)",
        headers: ["Metric", "Description", "Value"],
        rows,
        text: tableText
      }
    ]
  });

  assert.ok(slices.length >= 2);
  for (const s of slices) {
    assert.ok(s.content.includes("Table: Long Spec Table (ms / % / $M)"));
    assert.ok(s.content.includes("| Metric | Description | Value |"));
    assert.equal(s.heading, "Specifications");
  }

  const ranked = rankSlices("Metric 17 negative variance -17", slices);
  assert.ok(ranked[0].slice.content.includes("Metric 17"));
  assert.ok(ranked[0].slice.content.includes("-$") || ranked[0].slice.content.includes("-17"));
});

test("segmentContent keeps small tables (<2500 chars) completely intact", () => {
  const smallRows = [
    ["Free", "10 ms"],
    ["Paid", "50 ms"]
  ];
  const smallText = [
    "| Plan | CPU Time |",
    "| --- | --- |",
    ...smallRows.map((r) => `| ${r.join(" | ")} |`)
  ].join("\n");

  const slices = segmentContent({
    finalUrl: "https://example.com/small",
    title: "Plans",
    blocks: [
      { type: "heading", level: 2, text: "CPU Limits" },
      { type: "table", caption: "", headers: ["Plan", "CPU Time"], rows: smallRows, text: smallText }
    ]
  });

  assert.equal(slices.length, 1);
  assert.equal(slices[0].type, "table");
  assert.ok(slices[0].content.includes("Free") && slices[0].content.includes("Paid"));
});
