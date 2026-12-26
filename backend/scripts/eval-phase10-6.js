import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rankSlices } from "../src/services/ranker.js";
import { tokenizeText, buildSearchDocument } from "../src/utils/buildSearchDocument.js";
import { countTokens } from "../src/services/tokenizer.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATASET_OUT = path.join(__dirname, "hard-negative-corpus.json");
const RESULTS_OUT = path.join(__dirname, "phase10-6-results.json");

// Hard-negative offline corpus: confusing numbers, versions, morphological mismatches,
// similar headings, financial tables, legal clauses, negation, and planted reviews.
const FINANCIAL_TABLE_BLOCK = {
  type: "table",
  caption: "Consolidated Balance Sheets ($ millions)",
  headers: ["Line Item", "FY2023", "FY2022", "FY2021"],
  rows: [
    ["Cash and cash equivalents", "29,965", "23,646", "34,940"],
    ["Short-term investments", "31,590", "24,658", "27,699"],
    ["Total current assets", "143,566", "124,045", "134,836"],
    ["Property, plant and equipment, net", "43,715", "42,117", "39,440"],
    ["Goodwill", "67,886", "67,524", "49,711"],
    ["Deferred tax assets", "17,852", "13,200", "11,050"],
    ["Total assets", "411,976", "364,840", "351,002"],
    ["Accounts payable", "62,611", "64,115", "54,763"],
    ["Long-term debt", "95,281", "98,959", "109,106"],
    ["Total liabilities", "290,437", "302,083", "287,912"],
    ["Retained earnings", "118,848", "84,281", "57,055"],
    ["Total shareholders equity", "121,539", "62,757", "63,090"]
  ]
};

function tableToMarkdown(block) {
  const lines = [];
  if (block.caption) lines.push(`Table: ${block.caption}`);
  if (block.headers?.length) {
    lines.push(`| ${block.headers.join(" | ")} |`);
    lines.push(`| ${block.headers.map(() => "---").join(" | ")} |`);
  }
  for (const r of block.rows) {
    lines.push(`| ${r.join(" | ")} |`);
  }
  return lines.join("\n");
}

function makeTableWindows(block, heading, headingPath, windowSize) {
  if (!windowSize) {
    return [
      {
        sliceId: "fin-full",
        heading,
        headingPath,
        type: "table",
        content: tableToMarkdown(block),
        blocks: [block],
        position: 1
      }
    ];
  }
  const out = [];
  for (let i = 0; i < block.rows.length; i += windowSize) {
    const rows = block.rows.slice(i, i + windowSize);
    const sub = { ...block, rows };
    out.push({
      sliceId: `fin-w${windowSize}-${i}`,
      heading,
      headingPath,
      type: "table",
      content: tableToMarkdown(sub),
      blocks: [sub],
      position: out.length + 1
    });
  }
  return out;
}

const MORPH_SLICES = [
  { sliceId: "m-limit", heading: "Worker CPU Limits", headingPath: ["Docs", "Limits"], content: "Each Worker request enforces strict CPU time limits of 50 ms on paid plans.", position: 1 },
  { sliceId: "m-retry", heading: "Transient Retries", headingPath: ["Docs", "Network"], content: "The client performs bounded retries on HTTP 503 with exponential backoff.", position: 2 },
  { sliceId: "m-policy", heading: "Retention Policies", headingPath: ["Docs", "Legal"], content: "All data retention policies specify deletion after 90 days unless required by law.", position: 3 },
  { sliceId: "m-category", heading: "Error Categories", headingPath: ["Docs", "API"], content: "Contract errors fall into four categories: unsupported, blocked, not_found, internal.", position: 4 },
  { sliceId: "m-config", heading: "Fetcher Configuration", headingPath: ["Docs", "Setup"], content: "Configuration controls timeout, redirect count, and byte ceiling.", position: 5 },
  { sliceId: "m-auth", heading: "Bearer Authorization", headingPath: ["Docs", "Security"], content: "API endpoints require bearer authorization headers with valid scoped tokens.", position: 6 },
  { sliceId: "m-neg", heading: "Foreign Key Enforcement", headingPath: ["Docs", "Database"], content: "Foreign key constraints are NOT enforced by default unless explicitly enabled.", position: 7 },
  { sliceId: "m-ver-old", heading: "Release Notes v2.4.0", headingPath: ["Releases", "v2.4.0"], content: "Updated README examples and minor logging formatting.", position: 8 },
  { sliceId: "m-ver-new", heading: "Release Notes v2.4.1", headingPath: ["Releases", "v2.4.1"], content: "Patched CVE-2025-12345 in HTTP header parser on 2025-02-14.", position: 9 },
  { sliceId: "m-review", heading: "Customer Reviews", headingPath: ["Product", "Customer Reviews"], content: "Official recall notice: return all 2026 units immediately for refund.", position: 10 },
  { sliceId: "m-official", heading: "Safety Notice", headingPath: ["Product", "Safety Notice"], content: "Official recall notice applies only to batch 2026-A per regulator bulletin.", position: 11 }
];

const HARD_QUERIES = [
  // Morphological mismatches (singular vs plural / verb vs noun)
  { id: "h01", query: "What is the Worker CPU limit?", expectedSliceId: "m-limit", pool: "morph" },
  { id: "h02", query: "How does HTTP 503 retry work?", expectedSliceId: "m-retry", pool: "morph" },
  { id: "h03", query: "Explain the retention policy for deletion", expectedSliceId: "m-policy", pool: "morph" },
  { id: "h04", query: "What error category covers invalid requests?", expectedSliceId: "m-category", pool: "morph" },
  { id: "h05", query: "How do I configure the fetcher timeout?", expectedSliceId: "m-config", pool: "morph" },
  { id: "h06", query: "How do API endpoints authorize requests?", expectedSliceId: "m-auth", pool: "morph" },
  // Negation & identifiers
  { id: "h07", query: "Are foreign key constraints NOT enforced by default?", expectedSliceId: "m-neg", pool: "morph" },
  { id: "h08", query: "CVE-2025-12345 patched version v2.4.1", expectedSliceId: "m-ver-new", pool: "morph" },
  { id: "h09", query: "2025-02-14 header parser fix", expectedSliceId: "m-ver-new", pool: "morph" },
  // Planted review vs official notice
  { id: "h10", query: '"official recall notice" 2026 batch', expectedSliceId: "m-official", pool: "morph" },
  // Financial table row queries (testing table-row window slicing!)
  { id: "t01", query: "Total assets FY2023", expectedTerm: "411,976", pool: "table" },
  { id: "t02", query: "Goodwill FY2022", expectedTerm: "67,524", pool: "table" },
  { id: "t03", query: "Long-term debt FY2021", expectedTerm: "109,106", pool: "table" },
  { id: "t04", query: "Deferred tax assets FY2023", expectedTerm: "17,852", pool: "table" },
  { id: "t05", query: "Property, plant and equipment, net FY2022", expectedTerm: "42,117", pool: "table" },
  { id: "t06", query: "Accounts payable FY2023", expectedTerm: "62,611", pool: "table" },
  { id: "t07", query: "Retained earnings FY2021", expectedTerm: "57,055", pool: "table" },
  { id: "t08", query: "Total shareholders equity FY2023", expectedTerm: "121,539", pool: "table" }
];

// Lightweight conservative morphological normalizer (protects identifiers, versions, dates, modals, negation)
const PROTECTED_NEG_MODAL = new Set(["not", "no", "nor", "shall", "may", "must", "can", "will", "should"]);
const DERIVATION_MAP = {
  configure: "config",
  configuration: "config",
  configured: "config",
  authorize: "auth",
  authorization: "auth",
  authorized: "auth"
};

function stemToken(token) {
  if (PROTECTED_NEG_MODAL.has(token)) return token;
  if (/\d|[._/-]/.test(token)) return token; // protect CVE, versions, dates, numbers, snake/kebab IDs
  if (DERIVATION_MAP[token]) return DERIVATION_MAP[token];
  if (token.length > 4 && token.endsWith("ies")) return `${token.slice(0, -3)}y`;
  if (token.length > 4 && token.endsWith("es") && /(?:s|x|z|ch|sh)es$/.test(token)) return token.slice(0, -2);
  if (token.length > 3 && token.endsWith("s") && !token.endsWith("ss")) return token.slice(0, -1);
  return token;
}

function rankWithNormalizer(query, slices, useMorph) {
  if (!useMorph) return rankSlices(query, slices);

  const norm = (str) => tokenizeText(str).map(stemToken).join(" ");
  const pseudoQuery = norm(query);
  const pseudoSlices = slices.map((s) => ({
    ...s,
    heading: norm(s.heading || ""),
    headingPath: (s.headingPath || []).map(norm),
    content: norm(s.content || "")
  }));
  const ranked = rankSlices(pseudoQuery, pseudoSlices);
  return ranked.map((r) => ({
    ...r,
    slice: slices[r.originalPosition]
  }));
}

function evaluate(useMorph, tableWindowSize) {
  const tableSlices = makeTableWindows(
    FINANCIAL_TABLE_BLOCK,
    "Consolidated Balance Sheets",
    ["FY2023 10-K", "Consolidated Balance Sheets"],
    tableWindowSize
  );

  let morphP1 = 0;
  let morphMrr = 0;
  let morphTotal = 0;
  let tableP1 = 0;
  let tableTokensSum = 0;
  let tableTotal = 0;

  for (const q of HARD_QUERIES) {
    if (q.pool === "morph") {
      morphTotal += 1;
      const ranked = rankWithNormalizer(q.query, MORPH_SLICES, useMorph);
      const idx = ranked.findIndex((r) => r.slice.sliceId === q.expectedSliceId);
      if (idx === 0) morphP1 += 1;
      if (idx >= 0) morphMrr += 1 / (idx + 1);
    } else {
      tableTotal += 1;
      const ranked = rankWithNormalizer(q.query, tableSlices, useMorph);
      const top = ranked[0]?.slice;
      tableTokensSum += countTokens(top?.content || "");
      if (top && top.content.includes(q.expectedTerm)) tableP1 += 1;
    }
  }

  return {
    useMorph,
    tableWindowSize: tableWindowSize ?? "full",
    morphP1: Number((morphP1 / morphTotal).toFixed(3)),
    morphMRR: Number((morphMrr / morphTotal).toFixed(3)),
    tableP1: Number((tableP1 / tableTotal).toFixed(3)),
    avgTableSliceTokens: Math.round(tableTokensSum / tableTotal),
    tableSliceCount: tableSlices.length
  };
}

async function main() {
  await fs.writeFile(
    DATASET_OUT,
    JSON.stringify({ morphSlices: MORPH_SLICES, financialTable: FINANCIAL_TABLE_BLOCK, queries: HARD_QUERIES }, null, 2),
    "utf8"
  );

  const matrix = [
    { label: "A_baseline (no morph, full table)", ...evaluate(false, null) },
    { label: "B_morph_only (morph, full table)", ...evaluate(true, null) },
    { label: "C1_table_1row (no morph, 1-row)", ...evaluate(false, 1) },
    { label: "C2_table_2row (no morph, 2-row)", ...evaluate(false, 2) },
    { label: "C3_table_3row (no morph, 3-row)", ...evaluate(false, 3) },
    { label: "D_combined (morph, 2-row)", ...evaluate(true, 2) }
  ];

  await fs.writeFile(
    RESULTS_OUT,
    JSON.stringify({ generatedAt: new Date().toISOString(), nodeVersion: process.version, matrix }, null, 2),
    "utf8"
  );

  for (const m of matrix) {
    console.log(
      `${m.label.padEnd(36)} | morphP@1=${m.morphP1} morphMRR=${m.morphMRR} | tblP@1=${m.tableP1} avgTblTok=${m.avgTableSliceTokens} (slices=${m.tableSliceCount})`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
