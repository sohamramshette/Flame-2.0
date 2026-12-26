import { performance } from "node:perf_hooks";
import { discoverSources } from "../src/services/discoveryService.js";
import { rankSources } from "../src/utils/rankSources.js";
import { createUsabilityCache } from "../src/services/sourceUsability.js";
import { FetchError } from "../src/utils/errors.js";

const EVALUATION_CASES = [
  {
    id: "sec-403-with-ir-alt",
    query: "Microsoft FY2023 goodwill balance sheet",
    role: "finance",
    candidates: [
      { url: "https://www.sec.gov/Archives/edgar/msft2023.htm", title: "SEC Form 10-K Microsoft FY2023 Goodwill", snippet: "Microsoft FY2023 goodwill balance sheet", status: 403 },
      { url: "https://investor.microsoft.example.com/fy2023/balance-sheet", title: "Microsoft FY2023 Balance Sheet Goodwill", snippet: "Microsoft FY2023 goodwill balance sheet", status: 200 }
    ]
  },
  {
    id: "pdf-with-html-alt",
    query: "Cloudflare Workers runtime limits",
    role: "engineering",
    candidates: [
      { url: "https://example.org/workers-limits.pdf", title: "Cloudflare Workers Runtime Limits PDF", snippet: "Workers runtime CPU and memory limits", status: 415 },
      { url: "https://developers.example.org/workers/platform/limits", title: "Workers Runtime Limits Documentation", snippet: "Workers runtime CPU and memory limits", status: 200 }
    ]
  },
  {
    id: "403-and-404-with-accessible-alt",
    query: "Barcelona 1992 France bronze medals",
    role: null,
    candidates: [
      { url: "https://blocked-sports.example.org/barcelona-1992", title: "Barcelona 1992 Medal Table France", snippet: "France bronze medals Barcelona 1992", status: 403 },
      { url: "https://stale.example.org/1992-missing", title: "Barcelona 1992 Medal Table", snippet: "France bronze medals", status: 404 },
      { url: "https://archive.example.org/olympics/1992-medals", title: "1992 Summer Olympics Medal Table", snippet: "France bronze medals Barcelona 1992", status: 200 }
    ]
  },
  {
    id: "all-blocked-fallback",
    query: "Statistics Canada 2016 Saskatchewan population",
    role: null,
    candidates: [
      { url: "https://www12.statcan.example.gc.ca/census-2016", title: "2016 Census Population Saskatchewan", snippet: "Saskatchewan population change", status: 403 }
    ]
  }
];

async function runEvaluation() {
  const before = { top1Accessible: 0, top1Blocked: 0, top1Unsupported: 0 };
  const after = { top1Accessible: 0, top1Blocked: 0, top1Unsupported: 0 };
  const latencies = [];
  let totalProbes = 0;

  for (const tc of EVALUATION_CASES) {
    const statusMap = new Map(tc.candidates.map((c) => [c.url, c.status]));
    const baseRanked = rankSources(tc.candidates, { query: tc.query, role: tc.role });
    const baseTopStatus = statusMap.get(baseRanked[0].result.url);
    if (baseTopStatus === 200) before.top1Accessible += 1;
    else if (baseTopStatus === 415) before.top1Unsupported += 1;
    else before.top1Blocked += 1;

    const usabilityCache = createUsabilityCache();
    const t0 = performance.now();
    const results = await discoverSources(
      { query: tc.query, role: tc.role, freshness: null },
      {
        usabilityCache,
        searchConfiguredProvider: async () => tc.candidates,
        fetchPage: async (url) => {
          totalProbes += 1;
          const status = statusMap.get(url);
          if (status === 415) {
            throw new FetchError("UNSUPPORTED_CONTENT_TYPE", "Unsupported PDF", 415);
          }
          if (status !== 200) {
            const err = new FetchError("UPSTREAM_HTTP_ERROR", `HTTP ${status}`, 502);
            err.upstreamStatus = status;
            throw err;
          }
          return { statusCode: 200, contentType: "text/html", html: "<p>OK</p>", finalUrl: url };
        }
      }
    );
    latencies.push(performance.now() - t0);

    const afterTopStatus = statusMap.get(results[0].url);
    if (afterTopStatus === 200) after.top1Accessible += 1;
    else if (afterTopStatus === 415) after.top1Unsupported += 1;
    else after.top1Blocked += 1;
  }

  latencies.sort((a, b) => a - b);
  console.log(
    JSON.stringify(
      {
        cases: EVALUATION_CASES.length,
        before,
        after,
        avgLatencyMs: Number((latencies.reduce((s, v) => s + v, 0) / latencies.length).toFixed(2)),
        medianLatencyMs: Number(latencies[Math.floor(latencies.length / 2)].toFixed(2)),
        avgProbesPerQuery: Number((totalProbes / EVALUATION_CASES.length).toFixed(2))
      },
      null,
      2
    )
  );
}

runEvaluation();
