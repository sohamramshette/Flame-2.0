import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchPage } from "../src/services/fetchPage.js";
import { parsePage } from "../src/services/parser.js";
import { extractContent } from "../src/services/extractContent.js";
import { segmentContent } from "../src/services/segmenter.js";
import { countTokens } from "../src/services/tokenizer.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATASET_PATH = path.join(__dirname, "webpage-dataset.json");
const OUTPUT_JSON_PATH = path.join(__dirname, "webpage-test-results.json");
const CONCURRENCY = 2;
const FETCH_CONFIG = {
  timeoutMs: 15000,
  maxBytes: 2097152,
  maxRedirects: 3
};

function formatBlockForFullCount(block) {
  if (block.type === "code") {
    return `\`\`\`${block.language || ""}\n${block.text}\n\`\`\``;
  }
  if (block.type === "quote") {
    return `> ${block.text}`;
  }
  return block.text || "";
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
    : sorted[mid];
}

function inspectSliceQuality(slices, extracted) {
  const seenContent = new Set();
  let duplicateSlices = 0;
  let tinySlices = 0;
  let oversizedSlices = 0;
  let emptySlices = 0;
  let untitledSlices = 0;

  for (const slice of slices) {
    const text = (slice.content || "").trim();
    if (!text) {
      emptySlices += 1;
    } else if (text.length < 40) {
      tinySlices += 1;
    }
    if (text.length > 8500) {
      oversizedSlices += 1;
    }
    if (text && seenContent.has(text)) {
      duplicateSlices += 1;
    } else if (text) {
      seenContent.add(text);
    }
    if (!slice.heading || !slice.heading.trim() || slice.heading === "Main Content") {
      untitledSlices += 1;
    }
  }

  const blockTypeCounts = extracted.blocks.reduce((acc, b) => {
    acc[b.type] = (acc[b.type] || 0) + 1;
    return acc;
  }, {});

  return {
    duplicateSlices,
    tinySlices,
    oversizedSlices,
    emptySlices,
    untitledSlices,
    tableBlocks: blockTypeCounts.table || 0,
    codeBlocks: blockTypeCounts.code || 0,
    headingBlocks: blockTypeCounts.heading || 0,
    blockTypeCounts
  };
}

async function evaluatePage(testCase) {
  const totalStart = performance.now();
  const base = {
    id: testCase.id,
    url: testCase.url,
    website: testCase.website,
    category: testCase.category,
    query: testCase.query,
    fetchSuccess: false,
    httpStatus: null,
    finalUrl: null,
    title: null,
    extractionSuccess: false,
    extractionMethod: null,
    fullReadableChars: 0,
    fullReadableTokens: 0,
    sliceCount: 0,
    sliceTokensSum: 0,
    minSliceTokens: 0,
    maxSliceTokens: 0,
    warningCount: 0,
    warnings: [],
    quality: null,
    fetchDurationMs: 0,
    extractDurationMs: 0,
    totalDurationMs: 0,
    errorCode: null,
    errorMessage: null,
    sampleHeadings: []
  };

  let fetched;
  const fetchStart = performance.now();
  try {
    fetched = await fetchPage(testCase.url, FETCH_CONFIG);
    base.fetchSuccess = true;
    base.httpStatus = fetched.statusCode;
    base.finalUrl = fetched.finalUrl;
    base.fetchDurationMs = Math.round(performance.now() - fetchStart);
  } catch (err) {
    base.fetchDurationMs = Math.round(performance.now() - fetchStart);
    base.totalDurationMs = Math.round(performance.now() - totalStart);
    base.errorCode = err?.code || "FETCH_ERROR";
    base.errorMessage = err?.message || String(err);
    return base;
  }

  const extractStart = performance.now();
  try {
    const parsed = parsePage(fetched.html, fetched.finalUrl);
    const extracted = extractContent(parsed);
    const slices = segmentContent(extracted);

    const fullReadableText = extracted.blocks
      .map(formatBlockForFullCount)
      .filter(Boolean)
      .join("\n\n");

    const sliceTokenCounts = slices.map((s) => countTokens(s.content || ""));
    const sliceTokensSum = sliceTokenCounts.reduce((a, b) => a + b, 0);

    base.extractDurationMs = Math.round(performance.now() - extractStart);
    base.totalDurationMs = Math.round(performance.now() - totalStart);
    base.title = extracted.title || null;
    base.extractionMethod = extracted.extractionMethod;
    base.fullReadableChars = fullReadableText.length;
    base.fullReadableTokens = countTokens(fullReadableText);
    base.sliceCount = slices.length;
    base.sliceTokensSum = sliceTokensSum;
    base.minSliceTokens = sliceTokenCounts.length ? Math.min(...sliceTokenCounts) : 0;
    base.maxSliceTokens = sliceTokenCounts.length ? Math.max(...sliceTokenCounts) : 0;
    base.warnings = extracted.warnings || [];
    base.warningCount = base.warnings.length;
    base.extractionSuccess = slices.length > 0 && base.fullReadableChars >= 100;
    base.quality = inspectSliceQuality(slices, extracted);
    base.sampleHeadings = slices.slice(0, 6).map((s) => s.heading);
  } catch (err) {
    base.extractDurationMs = Math.round(performance.now() - extractStart);
    base.totalDurationMs = Math.round(performance.now() - totalStart);
    base.errorCode = err?.code || "EXTRACTION_ERROR";
    base.errorMessage = err?.message || String(err);
  }

  return base;
}

async function runWithConcurrency(items, worker, limit) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function next() {
    while (nextIndex < items.length) {
      const idx = nextIndex;
      nextIndex += 1;
      console.log(`[${idx + 1}/${items.length}] Testing ${items[idx].url}`);
      results[idx] = await worker(items[idx]);
      const r = results[idx];
      if (r.extractionSuccess) {
        console.log(
          `  -> OK (${r.httpStatus}, ${r.extractionMethod}) slices=${r.sliceCount} fullTok=${r.fullReadableTokens} sliceTokSum=${r.sliceTokensSum} totalMs=${r.totalDurationMs}`
        );
      } else {
        console.log(
          `  -> FAIL (${r.errorCode || "LOW_CONTENT"}) status=${r.httpStatus ?? "n/a"} ${r.errorMessage || ""}`
        );
      }
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => next());
  await Promise.all(workers);
  return results;
}

async function runFailureCases() {
  const cases = [
    { name: "Unavailable host", url: "https://this-domain-should-not-exist.invalid/" },
    { name: "Invalid URL", url: "not-a-url" },
    { name: "Localhost SSRF", url: "http://127.0.0.1:8787/" },
    { name: "Private IP SSRF", url: "http://10.0.0.1/" },
    { name: "Unsupported content type (JSON)", url: "https://jsonplaceholder.typicode.com/todos/1" }
  ];

  const out = [];
  for (const c of cases) {
    try {
      const fetched = await fetchPage(c.url, { timeoutMs: 8000, maxBytes: 2097152, maxRedirects: 3 });
      out.push({
        name: c.name,
        url: c.url,
        blockedOrFailed: false,
        status: fetched.statusCode,
        contentType: fetched.contentType
      });
    } catch (err) {
      out.push({
        name: c.name,
        url: c.url,
        blockedOrFailed: true,
        errorCode: err?.code || "ERROR",
        statusCode: err?.statusCode || null,
        message: err?.message || String(err)
      });
    }
  }
  return out;
}

async function main() {
  const dataset = JSON.parse(await fs.readFile(DATASET_PATH, "utf8"));
  const results = await runWithConcurrency(dataset, evaluatePage, CONCURRENCY);
  const failureCases = await runFailureCases();

  const successful = results.filter((r) => r.extractionSuccess);
  const durations = successful.map((r) => r.totalDurationMs);
  const slowest = successful.length
    ? successful.reduce((a, b) => (b.totalDurationMs > a.totalDurationMs ? b : a))
    : null;
  const fastest = successful.length
    ? successful.reduce((a, b) => (b.totalDurationMs < a.totalDurationMs ? b : a))
    : null;

  const summary = {
    generatedAt: new Date().toISOString(),
    nodeVersion: process.version,
    totalUrls: results.length,
    fetchSucceeded: results.filter((r) => r.fetchSuccess).length,
    extractionSucceeded: successful.length,
    extractionFailed: results.length - successful.length,
    extractionSuccessPercent: Number(((successful.length / results.length) * 100).toFixed(1)),
    totalFullReadableTokens: successful.reduce((s, r) => s + r.fullReadableTokens, 0),
    totalSliceTokensSum: successful.reduce((s, r) => s + r.sliceTokensSum, 0),
    avgFullReadableTokensPerPage: successful.length
      ? Math.round(successful.reduce((s, r) => s + r.fullReadableTokens, 0) / successful.length)
      : 0,
    avgSliceTokensSumPerPage: successful.length
      ? Math.round(successful.reduce((s, r) => s + r.sliceTokensSum, 0) / successful.length)
      : 0,
    avgProcessingMs: durations.length
      ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
      : 0,
    medianProcessingMs: median(durations),
    slowestPage: slowest ? { id: slowest.id, url: slowest.url, totalDurationMs: slowest.totalDurationMs } : null,
    fastestPage: fastest ? { id: fastest.id, url: fastest.url, totalDurationMs: fastest.totalDurationMs } : null
  };

  await fs.writeFile(
    OUTPUT_JSON_PATH,
    JSON.stringify({ summary, results, failureCases }, null, 2),
    "utf8"
  );

  console.log("\n=== SUMMARY ===");
  console.log(JSON.stringify(summary, null, 2));
  console.log("\n=== FAILURE CASES ===");
  console.log(JSON.stringify(failureCases, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
