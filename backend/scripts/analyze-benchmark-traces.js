import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractDomainForTrace } from "../src/utils/traceLogger.js";

export function parseTraceFile(filePath) {
  const raw = fs.readFileSync(path.resolve(filePath), "utf8");
  const records = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      records.push(JSON.parse(trimmed));
    } catch {
      // Ignore partial/corrupted trailing line if any
    }
  }
  return records;
}

export function analyzeTraces(records = []) {
  const requestsByEndpoint = { "/find": 0, "/inspect": 0, "/open": 0 };
  const latencySumByEndpoint = { "/find": 0, "/inspect": 0, "/open": 0 };
  const errorCountsByCategory = {};
  const sourceRejectionCounts = {};
  const warningFrequency = {};
  const domainFailures = {};

  let totalDurationMs = 0;
  let cacheHits = 0;
  let cacheMisses = 0;
  let emptyFindResponses = 0;
  let emptyInspectOutlines = 0;
  let missingSliceIds = 0;
  let truncatedOpenResponses = 0;

  for (const rec of records) {
    const ep = rec.endpoint;
    if (ep && Object.hasOwn(requestsByEndpoint, ep)) {
      requestsByEndpoint[ep] += 1;
      if (typeof rec.durationMs === "number" && rec.durationMs >= 0) {
        latencySumByEndpoint[ep] += rec.durationMs;
      }
    }
    if (typeof rec.durationMs === "number" && rec.durationMs >= 0) {
      totalDurationMs += rec.durationMs;
    }

    if (rec.errorCategory) {
      errorCountsByCategory[rec.errorCategory] = (errorCountsByCategory[rec.errorCategory] || 0) + 1;
      const domain = extractDomainForTrace(rec.sourceUrl);
      if (domain) {
        domainFailures[domain] = (domainFailures[domain] || 0) + 1;
      }
    }

    if (ep === "/find") {
      if (Array.isArray(rec.selectedUrls) && rec.selectedUrls.length === 0 && !rec.errorCategory) {
        emptyFindResponses += 1;
      }
      if (rec.rejectionReasons && typeof rec.rejectionReasons === "object") {
        for (const [reason, count] of Object.entries(rec.rejectionReasons)) {
          if (Number.isFinite(count) && count > 0) {
            sourceRejectionCounts[reason] = (sourceRejectionCounts[reason] || 0) + count;
          }
        }
      }
    }

    if (ep === "/inspect") {
      if (rec.cacheStatus === "hit") cacheHits += 1;
      if (rec.cacheStatus === "miss") cacheMisses += 1;
      if (!rec.errorCategory && Array.isArray(rec.rankedSliceIds) && rec.rankedSliceIds.length === 0) {
        emptyInspectOutlines += 1;
      }
      if (Array.isArray(rec.warnings)) {
        for (const code of rec.warnings) {
          warningFrequency[code] = (warningFrequency[code] || 0) + 1;
        }
      }
    }

    if (ep === "/open") {
      if (rec.sliceFound === false) missingSliceIds += 1;
      if (rec.truncated === true) truncatedOpenResponses += 1;
      if (Array.isArray(rec.warningCodes)) {
        for (const code of rec.warningCodes) {
          warningFrequency[code] = (warningFrequency[code] || 0) + 1;
        }
      }
    }
  }

  const totalRequests = records.length;
  const cacheTotal = cacheHits + cacheMisses;
  const cacheHitRate = cacheTotal > 0 ? Number((cacheHits / cacheTotal).toFixed(4)) : 0;

  const averageLatencyMs = {
    overall: totalRequests > 0 ? Number((totalDurationMs / totalRequests).toFixed(2)) : 0,
    "/find": requestsByEndpoint["/find"] > 0
      ? Number((latencySumByEndpoint["/find"] / requestsByEndpoint["/find"]).toFixed(2))
      : 0,
    "/inspect": requestsByEndpoint["/inspect"] > 0
      ? Number((latencySumByEndpoint["/inspect"] / requestsByEndpoint["/inspect"]).toFixed(2))
      : 0,
    "/open": requestsByEndpoint["/open"] > 0
      ? Number((latencySumByEndpoint["/open"] / requestsByEndpoint["/open"]).toFixed(2))
      : 0
  };

  const topFailingDomains = Object.entries(domainFailures)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 10)
    .map(([domain, count]) => ({ domain, count }));

  return {
    totalRequests,
    requestsByEndpoint,
    errorCountsByCategory,
    sourceRejectionCounts,
    cacheHitRate,
    cacheHits,
    cacheMisses,
    averageLatencyMs,
    emptyFindResponses,
    emptyInspectOutlines,
    missingSliceIds,
    truncatedOpenResponses,
    warningFrequency,
    topFailingDomains
  };
}

export function formatAnalysisMarkdown(summary) {
  const lines = [
    "# SmartSlice Benchmark Trace Analysis",
    "",
    `- **Total Requests:** ${summary.totalRequests} (\`/find\`: ${summary.requestsByEndpoint["/find"]}, \`/inspect\`: ${summary.requestsByEndpoint["/inspect"]}, \`/open\`: ${summary.requestsByEndpoint["/open"]})`,
    `- **Cache Hit Rate:** ${(summary.cacheHitRate * 100).toFixed(1)}% (${summary.cacheHits} hits / ${summary.cacheMisses} misses)`,
    `- **Average Latency (ms):** overall ${summary.averageLatencyMs.overall} ms | \`/find\` ${summary.averageLatencyMs["/find"]} ms | \`/inspect\` ${summary.averageLatencyMs["/inspect"]} ms | \`/open\` ${summary.averageLatencyMs["/open"]} ms`,
    `- **Empty \`/find\` Responses:** ${summary.emptyFindResponses}`,
    `- **Empty \`/inspect\` Outlines:** ${summary.emptyInspectOutlines}`,
    `- **Missing Slice IDs (\`/open\`):** ${summary.missingSliceIds}`,
    `- **Truncated \`/open\` Responses:** ${summary.truncatedOpenResponses}`,
    "",
    "## Error Counts by Category",
    ...(Object.keys(summary.errorCountsByCategory).length
      ? Object.entries(summary.errorCountsByCategory).map(([k, v]) => `- \`${k}\`: ${v}`)
      : ["- None"]),
    "",
    "## Source Rejection Counts",
    ...(Object.keys(summary.sourceRejectionCounts).length
      ? Object.entries(summary.sourceRejectionCounts).map(([k, v]) => `- \`${k}\`: ${v}`)
      : ["- None"]),
    "",
    "## Warning Frequency",
    ...(Object.keys(summary.warningFrequency).length
      ? Object.entries(summary.warningFrequency).map(([k, v]) => `- \`${k}\`: ${v}`)
      : ["- None"]),
    "",
    "## Top Failing Domains",
    ...(summary.topFailingDomains.length
      ? summary.topFailingDomains.map((d) => `- \`${d.domain}\`: ${d.count}`)
      : ["- None"])
  ];
  return lines.join("\n");
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const asJson = args.includes("--json");
  const files = args.filter((a) => !a.startsWith("--"));
  if (files.length === 0) {
    console.error("Usage: node backend/scripts/analyze-benchmark-traces.js <trace-file.jsonl> [--json]");
    process.exit(1);
  }
  const allRecords = files.flatMap((f) => parseTraceFile(f));
  const summary = analyzeTraces(allRecords);
  console.log(asJson ? JSON.stringify(summary, null, 2) : formatAnalysisMarkdown(summary));
}
