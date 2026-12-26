import { performance } from "node:perf_hooks";
import { SOURCE_RECOVERY_CASES } from "../tests/fixtures/phase11-9/sourceRecoveryCorpus.js";
import { discoverSources } from "../src/services/discoveryService.js";
import { createUsabilityCache } from "../src/services/sourceUsability.js";
import { FetchError } from "../src/utils/errors.js";
import { parsePage } from "../src/services/parser.js";
import { extractContent } from "../src/services/extractContent.js";

export async function runSourceRecoveryEvaluation() {
  let accessibleRelevantR1 = 0;
  let accessibleRelevantR3 = 0;
  let accessibleRelevantR5 = 0;
  let expectedAccessibleCount = 0;
  let top1InspectSuccess = 0;
  let falseAccessible = 0;
  let falseInaccessible = 0;
  let duplicateCount = 0;
  let fallbackCorrect = 0;
  let fallbackTotal = 0;
  let totalUpstreamRequests = 0;
  const latencies = [];

  for (const tc of SOURCE_RECOVERY_CASES) {
    const usabilityCache = createUsabilityCache();
    const candidateMap = new Map((tc.candidates || []).map((c) => [c.url, c]));

    const mockFetchPage = async (url, config = {}) => {
      totalUpstreamRequests += 1;
      if (tc.type === "benchmark_search" && url.includes("/search")) {
        return { requestedUrl: url, finalUrl: url, statusCode: 200, contentType: "text/html", html: tc.searchHtml, fetchedAt: new Date().toISOString() };
      }
      const c = candidateMap.get(url);
      const r = c?.response || { status: 200, contentType: "text/html", html: "<p>OK</p>" };
      if (r.code === "BLOCKED_DESTINATION") throw new FetchError("BLOCKED_DESTINATION", "Blocked", 400);
      if (r.code === "UNSUPPORTED_CONTENT_TYPE") throw new FetchError("UNSUPPORTED_CONTENT_TYPE", "Unsupported", 415);
      if (r.code === "UPSTREAM_TIMEOUT") throw new FetchError("UPSTREAM_TIMEOUT", "Timeout", 504);
      if (r.code === "DNS_RESOLUTION_FAILED") throw new FetchError("DNS_RESOLUTION_FAILED", "DNS failed", 502);
      if (r.byteLength && config.maxBytes && r.byteLength > config.maxBytes) {
        throw new FetchError("RESPONSE_TOO_LARGE", "Too large", 413);
      }
      if (r.status && r.status >= 400) {
        const err = new FetchError("UPSTREAM_HTTP_ERROR", `HTTP ${r.status}`, 502);
        err.upstreamStatus = r.status;
        throw err;
      }
      return {
        requestedUrl: url,
        finalUrl: r.finalUrl || url,
        statusCode: 200,
        contentType: r.contentType || "text/html",
        html: r.html || "<p>OK</p>",
        fetchedAt: new Date().toISOString()
      };
    };

    const t0 = performance.now();
    const results = await discoverSources(
      {
        query: tc.query,
        role: tc.role,
        freshness: null,
        ...(tc.searchUrl ? { source: { search_url: tc.searchUrl } } : {})
      },
      {
        usabilityCache,
        validateUrl: async (u) => ({ url: new URL(u) }),
        resolveHost: async () => [{ address: "93.184.216.34", family: 4 }],
        searchConfiguredProvider: async () => tc.candidates || [],
        fetchPage: mockFetchPage
      }
    );
    latencies.push(performance.now() - t0);

    // Check duplicates
    const uniqueUrls = new Set(results.map((r) => r.url));
    if (uniqueUrls.size !== results.length) duplicateCount += 1;

    if (tc.expectAccessibleTop1) {
      expectedAccessibleCount += 1;
      const top1 = results[0]?.url;
      const top3 = results.slice(0, 3).map((r) => r.url);
      const top5 = results.slice(0, 5).map((r) => r.url);
      if (top1 === tc.expectedTopUrl) accessibleRelevantR1 += 1;
      if (top3.includes(tc.expectedTopUrl)) accessibleRelevantR3 += 1;
      if (top5.includes(tc.expectedTopUrl)) accessibleRelevantR5 += 1;
    } else {
      fallbackTotal += 1;
      if (results[0]?.url === tc.expectedTopUrl) fallbackCorrect += 1;
    }

    // Simulate /inspect on top1
    if (results[0] && tc.type === "configured") {
      const topCand = candidateMap.get(results[0].url);
      const r = topCand?.response || {};
      let inspectOk = false;
      try {
        if (!r.code && (!r.status || r.status < 400) && (!r.byteLength || r.byteLength <= 4194304)) {
          const parsed = parsePage(r.html || "<p>OK</p>", results[0].url);
          const extracted = extractContent(parsed);
          if (extracted.blocks.length > 0) inspectOk = true;
        }
      } catch {
        inspectOk = false;
      }
      if (inspectOk) top1InspectSuccess += 1;
      if (tc.expectAccessibleTop1 && !inspectOk) falseAccessible += 1;
    }

    // Check if an expected accessible candidate (like 500KB HTML) was falsely marked non-accessible
    if (tc.expectAccessibleTop1 && results[0]?.url !== tc.expectedTopUrl) {
      const expectedCand = candidateMap.get(tc.expectedTopUrl);
      if (expectedCand && expectedCand.response?.status === 200) {
        falseInaccessible += 1;
      }
    }
  }

  const configuredCount = SOURCE_RECOVERY_CASES.filter((c) => c.type === "configured").length;
  return {
    totalCases: SOURCE_RECOVERY_CASES.length,
    accessibleRelevantR1: `${accessibleRelevantR1}/${expectedAccessibleCount} (${(accessibleRelevantR1 / expectedAccessibleCount).toFixed(4)})`,
    accessibleRelevantR3: `${accessibleRelevantR3}/${expectedAccessibleCount} (${(accessibleRelevantR3 / expectedAccessibleCount).toFixed(4)})`,
    accessibleRelevantR5: `${accessibleRelevantR5}/${expectedAccessibleCount} (${(accessibleRelevantR5 / expectedAccessibleCount).toFixed(4)})`,
    top1InspectSuccessRate: `${top1InspectSuccess}/${configuredCount} (${(top1InspectSuccess / configuredCount).toFixed(4)})`,
    falseAccessibleCount: falseAccessible,
    falseInaccessibleCount: falseInaccessible,
    duplicateSourceCases: duplicateCount,
    fallbackCorrect: `${fallbackCorrect}/${fallbackTotal}`,
    avgLatencyMs: Number((latencies.reduce((s, v) => s + v, 0) / latencies.length).toFixed(2)),
    totalUpstreamRequests
  };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  runSourceRecoveryEvaluation().then((res) => console.log(JSON.stringify(res, null, 2)));
}
