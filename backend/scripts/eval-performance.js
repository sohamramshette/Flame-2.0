import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchPage } from "../src/services/fetchPage.js";
import { parsePage } from "../src/services/parser.js";
import { extractContent } from "../src/services/extractContent.js";
import { segmentContent } from "../src/services/segmenter.js";
import { rankSlices } from "../src/services/ranker.js";
import { countTokens } from "../src/services/tokenizer.js";
import { createPageCache } from "../src/services/pageCache.js";
import { processPage } from "../src/services/pagePipeline.js";
import { createFindController } from "../src/controllers/findController.js";
import { createInspectController } from "../src/controllers/inspectController.js";
import { createOpenController } from "../src/controllers/openController.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATASET_PATH = path.join(__dirname, "webpage-dataset.json");
const RESULTS_PATH = path.join(__dirname, "performance-results.json");
const SUMMARY_PATH = path.join(__dirname, "performance-summary.json");

function stats(values) {
  if (!values.length) {
    return { count: 0, minMs: 0, avgMs: 0, p50Ms: 0, p95Ms: 0, maxMs: 0 };
  }
  const s = [...values].sort((a, b) => a - b);
  const pct = (p) => {
    const idx = Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1);
    return Number(s[Math.max(0, idx)].toFixed(2));
  };
  return {
    count: s.length,
    minMs: Number(s[0].toFixed(2)),
    avgMs: Number((s.reduce((a, b) => a + b, 0) / s.length).toFixed(2)),
    p50Ms: pct(50),
    p95Ms: pct(95),
    maxMs: Number(s[s.length - 1].toFixed(2))
  };
}

function invokeController(handler, body) {
  return new Promise((resolve, reject) => {
    const res = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        const serialized = JSON.stringify(payload);
        resolve({ status: this.statusCode, body: payload, bytes: Buffer.byteLength(serialized, "utf8") });
      }
    };
    handler({ body }, res, reject);
  });
}

async function runConcurrencyLevel(level, totalRequests, taskFn) {
  const started = performance.now();
  const latencies = [];
  let errors = 0;
  let nextIdx = 0;

  async function worker() {
    while (nextIdx < totalRequests) {
      const idx = nextIdx;
      nextIdx += 1;
      const t0 = performance.now();
      try {
        await taskFn(idx);
        latencies.push(performance.now() - t0);
      } catch {
        errors += 1;
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(level, totalRequests) }, () => worker()));
  const elapsedSec = (performance.now() - started) / 1000;
  const lat = stats(latencies);
  return {
    concurrency: level,
    totalRequests,
    errors,
    errorRatePercent: Number(((errors / totalRequests) * 100).toFixed(2)),
    elapsedMs: Math.round(elapsedSec * 1000),
    requestsPerSecond: Number((totalRequests / elapsedSec).toFixed(1)),
    avgLatencyMs: lat.avgMs,
    p95LatencyMs: lat.p95Ms,
    rssMb: Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(1))
  };
}

async function main() {
  const dataset = JSON.parse(await fs.readFile(DATASET_PATH, "utf8"));
  const cache = createPageCache();
  const findHandler = createFindController();

  const findLatencies = [];
  const inspectColdLatencies = [];
  const inspectWarmLatencies = [];
  const openColdLatencies = [];
  const openWarmLatencies = [];

  const stageTotals = {
    fetchMs: 0,
    parseMs: 0,
    extractMs: 0,
    segmentMs: 0,
    tokenizeMs: 0,
    rankMs: 0,
    serializeMs: 0
  };
  const perPage = [];
  let coldErrors = 0;
  let warmErrors = 0;

  const inspectColdHandler = createInspectController({
    processPageFn: (url) => processPage(url, {}, { cache })
  });
  const openWarmHandler = createOpenController({
    processPageFn: (url) => processPage(url, {}, { cache })
  });

  // 1. /find baseline (direct URL + unconfigured query)
  for (const item of dataset) {
    const t0 = performance.now();
    await invokeController(findHandler, {
      contract: "agent-search/1",
      query: item.url,
      role: null,
      freshness: null
    });
    findLatencies.push(performance.now() - t0);
  }

  // 2. Cold/Warm /inspect + /open and stage breakdown across all 12 real pages
  const fetchedRaw = new Map();
  for (const item of dataset) {
    const pageRec = { id: item.id, url: item.url, ok: false };
    try {
      const f0 = performance.now();
      const fetched = await fetchPage(item.url, { timeoutMs: 15000, maxBytes: 2097152, maxRedirects: 3 });
      const fetchMs = performance.now() - f0;
      fetchedRaw.set(item.url, fetched);

      const p0 = performance.now();
      const parsed = parsePage(fetched.html, fetched.finalUrl);
      const parseMs = performance.now() - p0;

      const e0 = performance.now();
      const extracted = extractContent(parsed);
      const extractMs = performance.now() - e0;

      const s0 = performance.now();
      const slices = segmentContent(extracted);
      const segmentMs = performance.now() - s0;

      const tok0 = performance.now();
      const tokenCounts = slices.map((s) => countTokens(s.content || ""));
      const tokenizeMs = performance.now() - tok0;

      const r0 = performance.now();
      const ranked = rankSlices(item.query, slices, { pageTitle: extracted.title });
      const rankMs = performance.now() - r0;

      const ser0 = performance.now();
      JSON.stringify({
        outline: ranked.slice(0, 200).map((entry) => ({
          slice_id: entry.slice.sliceId,
          kind: entry.slice.type === "table" ? "table" : "section",
          title: entry.slice.heading,
          tokens: tokenCounts[entry.slice.position - 1] || 0
        })),
        warnings: extracted.warnings
      });
      const serializeMs = performance.now() - ser0;

      stageTotals.fetchMs += fetchMs;
      stageTotals.parseMs += parseMs;
      stageTotals.extractMs += extractMs;
      stageTotals.segmentMs += segmentMs;
      stageTotals.tokenizeMs += tokenizeMs;
      stageTotals.rankMs += rankMs;
      stageTotals.serializeMs += serializeMs;

      // Measure real cold /inspect (into isolated cache)
      const pageCache = createPageCache();
      const insp = createInspectController({
        processPageFn: (u) =>
          processPage(u, {}, { cache: pageCache, fetchPage: async (x) => fetchedRaw.get(x) })
      });
      const opn = createOpenController({
        processPageFn: (u) =>
          processPage(u, {}, { cache: pageCache, fetchPage: async (x) => fetchedRaw.get(x) })
      });

      const ic0 = performance.now();
      const coldInspRes = await invokeController(insp, {
        contract: "agent-search/1",
        url: item.url,
        query: item.query
      });
      const inspectColdMs = fetchMs + (performance.now() - ic0);
      inspectColdLatencies.push(inspectColdMs);

      const iw0 = performance.now();
      await invokeController(insp, {
        contract: "agent-search/1",
        url: item.url,
        query: item.query
      });
      inspectWarmLatencies.push(performance.now() - iw0);

      const sliceId = coldInspRes.body.outline[0].slice_id;

      // Open cold (fresh cache, includes simulated fetchMs)
      const openColdCache = createPageCache();
      const opnCold = createOpenController({
        processPageFn: (u) =>
          processPage(u, {}, { cache: openColdCache, fetchPage: async (x) => fetchedRaw.get(x) })
      });
      const oc0 = performance.now();
      await invokeController(opnCold, {
        contract: "agent-search/1",
        url: item.url,
        slice_id: sliceId
      });
      openColdLatencies.push(fetchMs + (performance.now() - oc0));

      // Open warm (cache hit)
      const ow0 = performance.now();
      await invokeController(opn, {
        contract: "agent-search/1",
        url: item.url,
        slice_id: sliceId
      });
      openWarmLatencies.push(performance.now() - ow0);

      // Populate shared warm cache for concurrency tests
      await invokeController(inspectColdHandler, {
        contract: "agent-search/1",
        url: item.url,
        query: item.query
      }).catch(() => {});

      pageRec.ok = true;
      pageRec.slices = slices.length;
      pageRec.fetchMs = Math.round(fetchMs);
      pageRec.parseMs = Math.round(parseMs);
      pageRec.extractMs = Math.round(extractMs);
      pageRec.segmentMs = Math.round(segmentMs);
      pageRec.tokenizeMs = Math.round(tokenizeMs);
      pageRec.rankMs = Math.round(rankMs);
      pageRec.serializeMs = Number(serializeMs.toFixed(2));
    } catch (err) {
      coldErrors += 1;
      pageRec.error = err?.message || String(err);
    }
    perPage.push(pageRec);
  }

  // 3. In-flight deduplication verification (10 simultaneous cold requests -> 1 fetch)
  const dedupCache = createPageCache();
  let dedupFetchCount = 0;
  const sampleHtml = fetchedRaw.values().next().value;
  await Promise.all(
    Array.from({ length: 10 }, () =>
      processPage(
        "https://dedup-test.example/page",
        {},
        {
          cache: dedupCache,
          fetchPage: async () => {
            dedupFetchCount += 1;
            await new Promise((r) => setTimeout(r, 30));
            return { ...sampleHtml, requestedUrl: "https://dedup-test.example/page", finalUrl: "https://dedup-test.example/page" };
          }
        }
      )
    )
  );

  // Failed fetch must not be cached
  const failCache = createPageCache();
  let failCalls = 0;
  for (let i = 0; i < 2; i += 1) {
    try {
      await failCache.getOrLoad("https://fail.example/", async () => {
        failCalls += 1;
        throw new Error("Simulated upstream failure");
      });
    } catch {
      // expected
    }
  }

  // 4. Controlled concurrency tests (1, 5, 10, 20) against warm cached /inspect
  const warmItems = dataset.filter((d) => fetchedRaw.has(d.url));
  const concurrencyCache = createPageCache();
  const warmInspectHandler = createInspectController({
    processPageFn: (u) =>
      processPage(u, {}, { cache: concurrencyCache, fetchPage: async (x) => fetchedRaw.get(x) })
  });
  for (const item of warmItems) {
    await invokeController(warmInspectHandler, {
      contract: "agent-search/1",
      url: item.url,
      query: item.query
    });
  }
  const beforeStats = concurrencyCache.stats();
  const concurrencyResults = [];
  for (const level of [1, 5, 10, 20]) {
    const res = await runConcurrencyLevel(level, level * 5, (idx) => {
      const target = warmItems[idx % warmItems.length];
      return invokeController(warmInspectHandler, {
        contract: "agent-search/1",
        url: target.url,
        query: target.query
      });
    });
    concurrencyResults.push(res);
  }
  const afterStats = concurrencyCache.stats();
  const hitsDelta = afterStats.hits - beforeStats.hits;
  const missesDelta = afterStats.misses - beforeStats.misses;
  const cacheHitRate =
    hitsDelta + missesDelta > 0
      ? Number(((hitsDelta / (hitsDelta + missesDelta)) * 100).toFixed(1))
      : 0;

  const totalStageMs = Object.values(stageTotals).reduce((a, b) => a + b, 0);
  const stageBreakdown = Object.fromEntries(
    Object.entries(stageTotals).map(([k, v]) => [
      k,
      {
        totalMs: Number(v.toFixed(1)),
        percent: totalStageMs > 0 ? Number(((v / totalStageMs) * 100).toFixed(1)) : 0
      }
    ])
  );

  const summary = {
    generatedAt: new Date().toISOString(),
    machine: {
      nodeVersion: process.version,
      platform: os.platform(),
      arch: os.arch(),
      cpuCount: os.cpus().length,
      totalMemoryGb: Number((os.totalmem() / 1024 ** 3).toFixed(1))
    },
    endpoints: {
      findDirectUrl: stats(findLatencies),
      inspectCold: { ...stats(inspectColdLatencies), errors: coldErrors },
      inspectWarm: { ...stats(inspectWarmLatencies), errors: warmErrors },
      openCold: { ...stats(openColdLatencies), errors: coldErrors },
      openWarm: { ...stats(openWarmLatencies), errors: warmErrors }
    },
    cacheVerification: {
      simultaneousIdenticalRequests: 10,
      actualFetchesExecuted: dedupFetchCount,
      deduplicationPassed: dedupFetchCount === 1,
      failedFetchNotCached: failCalls === 2,
      concurrencyCacheHitRatePercent: cacheHitRate
    },
    stageBreakdown,
    concurrency: concurrencyResults
  };

  await fs.writeFile(RESULTS_PATH, JSON.stringify({ summary, perPage }, null, 2), "utf8");
  await fs.writeFile(SUMMARY_PATH, JSON.stringify(summary, null, 2), "utf8");

  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
