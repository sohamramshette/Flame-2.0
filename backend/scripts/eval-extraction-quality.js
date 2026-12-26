import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchPage } from "../src/services/fetchPage.js";
import { parsePage } from "../src/services/parser.js";
import { extractContent } from "../src/services/extractContent.js";
import { segmentContent } from "../src/services/segmenter.js";
import { rankSlices } from "../src/services/ranker.js";
import { countTokens } from "../src/services/tokenizer.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATASET_PATH = path.join(__dirname, "extraction-quality-dataset.json");
const label = process.argv[2] || "run";
const OUTPUT_PATH = path.join(
  __dirname,
  label === "final" ? "extraction-quality-results.json" : `extraction-quality-${label}.json`
);

const TOP_K = 3;

function containsAllTerms(text, terms) {
  const lower = String(text || "").toLowerCase();
  return terms.every((term) => lower.includes(term.toLowerCase()));
}

async function main() {
  const dataset = JSON.parse(await fs.readFile(DATASET_PATH, "utf8"));
  const pageCache = new Map();

  for (const item of dataset) {
    if (pageCache.has(item.url)) continue;
    const fetched = await fetchPage(item.url, { timeoutMs: 15000, maxBytes: 2097152, maxRedirects: 3 });
    const parsed = parsePage(fetched.html, fetched.finalUrl);
    const extracted = extractContent(parsed);
    const slices = segmentContent(extracted);
    pageCache.set(item.url, { extracted, slices });
  }

  let answersFound = 0;
  let relevantSelectedTotal = 0;
  let selectedTotal = 0;
  let reciprocalRankSum = 0;
  const rows = [];

  for (const q of dataset) {
    const { extracted, slices } = pageCache.get(q.url);
    const ranked = rankSlices(q.question, slices, { pageTitle: extracted.title });
    const topK = ranked.slice(0, TOP_K);

    let firstRelevantRank = null;
    const topDetails = topK.map((entry, idx) => {
      const hit = containsAllTerms(entry.slice.content, q.answerTerms);
      if (hit && firstRelevantRank === null) firstRelevantRank = idx + 1;
      return {
        rank: idx + 1,
        sliceId: entry.slice.sliceId,
        heading: entry.slice.heading,
        tokens: countTokens(entry.slice.content || ""),
        relevant: hit
      };
    });

    const foundInTopK = firstRelevantRank !== null;
    if (foundInTopK) {
      answersFound += 1;
      reciprocalRankSum += 1 / firstRelevantRank;
    }

    const relevantCount = topDetails.filter((d) => d.relevant).length;
    relevantSelectedTotal += relevantCount;
    selectedTotal += topDetails.length;

    rows.push({
      id: q.id,
      pageId: q.pageId,
      question: q.question,
      answerFound: foundInTopK,
      firstRelevantRank,
      relevantCount,
      selectedCount: topDetails.length,
      extractionMethod: extracted.extractionMethod,
      totalSlices: slices.length,
      topK: topDetails
    });
  }

  // Quality stats across unique pages
  let duplicateSlices = 0;
  let oversizedSlices = 0;
  let tinySlices = 0;
  let missingHeadingPages = 0;
  let pagesWithPermalinkGlyphs = 0;

  for (const [, { extracted, slices }] of pageCache) {
    const seen = new Set();
    let pageHasGlyph = false;
    for (const s of slices) {
      const t = (s.content || "").trim();
      if (t.length > 8500) oversizedSlices += 1;
      if (t.length < 40) tinySlices += 1;
      if (t && seen.has(t)) duplicateSlices += 1;
      else if (t) seen.add(t);
      if (/[¶#]$/.test(s.heading || "") && !/\b[CF]#$/i.test(s.heading || "")) {
        pageHasGlyph = true;
      }
    }
    if (extracted.blocks.filter((b) => b.type === "heading").length === 0) {
      missingHeadingPages += 1;
    }
    if (pageHasGlyph) pagesWithPermalinkGlyphs += 1;
  }

  const summary = {
    label,
    generatedAt: new Date().toISOString(),
    datasetSize: dataset.length,
    topK: TOP_K,
    answersFound,
    failedRetrievals: dataset.length - answersFound,
    answerCoveragePercent: Number(((answersFound / dataset.length) * 100).toFixed(1)),
    relevantSlicePrecisionPercent: selectedTotal
      ? Number(((relevantSelectedTotal / selectedTotal) * 100).toFixed(1))
      : 0,
    mrrAtK: Number((reciprocalRankSum / dataset.length).toFixed(3)),
    duplicateSlices,
    oversizedSlices,
    tinySlices,
    missingHeadingPages,
    pagesWithPermalinkGlyphs
  };

  await fs.writeFile(OUTPUT_PATH, JSON.stringify({ summary, rows }, null, 2), "utf8");
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
