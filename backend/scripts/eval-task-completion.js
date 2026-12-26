import { discoverSources } from "../src/services/discoveryService.js";
import { processPage } from "../src/services/pagePipeline.js";
import { rankSlices } from "../src/services/ranker.js";
import { expandRankedSlices } from "../src/services/sliceExpander.js";
import { countTokens } from "../src/services/tokenizer.js";
import { clearPageCache } from "../src/services/pageCache.js";
import { defaultUsabilityCache } from "../src/services/sourceUsability.js";
import { AppError } from "../src/utils/errors.js";
import { TASK_COMPLETION_CORPUS } from "../tests/fixtures/phase12-0/taskCompletionCorpus.js";
import { HELD_OUT_TASK_CORPUS } from "../tests/fixtures/phase12-1/heldOutTaskCorpus.js";

function createMockDeps(task) {
  const byUrl = new Map(task.candidates.map((c) => [c.url, c]));

  const searchConfiguredProvider = async () =>
    task.candidates.map((c, idx) => ({
      url: c.url,
      title: c.title,
      snippet: c.snippet,
      date: c.date || null,
      sourcePosition: idx + 1,
      isBenchmarkSource: false,
      isDirectUrl: false
    }));

  const fetchPage = async (url) => {
    const entry = byUrl.get(url);
    if (!entry) {
      throw new AppError("UPSTREAM_HTTP_ERROR", `Not found in mock: ${url}`, {
        statusCode: 502,
        upstreamStatus: 404
      });
    }
    if (entry.status >= 400) {
      throw new AppError("UPSTREAM_HTTP_ERROR", `Upstream returned HTTP ${entry.status}`, {
        statusCode: 502,
        upstreamStatus: entry.status
      });
    }
    if (entry.contentType && !entry.contentType.includes("text/html")) {
      throw new AppError("UNSUPPORTED_CONTENT_TYPE", `Unsupported content type: ${entry.contentType}`, {
        statusCode: 415
      });
    }
    return {
      requestedUrl: url,
      finalUrl: url,
      statusCode: entry.status,
      contentType: entry.contentType || "text/html",
      html: entry.html,
      fetchedAt: "2026-12-27T00:00:00.000Z"
    };
  };

  return { searchConfiguredProvider, fetchPage };
}

function classifyFunnelFailure(task, { inspectedOk, rankedTop1Matches, evidenceCovered, entityYearOk }) {
  if (!task.answerable) {
    return entityYearOk ? "none" : "false_positive_answer";
  }
  if (inspectedOk === 0) return "source_discovery_or_access";
  if (!rankedTop1Matches && !evidenceCovered) return "slice_ranking_or_multi_slice";
  if (!evidenceCovered) return "incomplete_evidence_or_multi_slice";
  if (!entityYearOk) return "entity_year_disambiguation";
  return "none";
}

export async function evaluateCorpus(corpus, options = {}) {
  const rankSlicesFn = options.rankSlices || rankSlices;
  const rankSourcesOptions = options.rankSourcesOptions || {};
  const results = [];
  const startedAll = performance.now();

  for (const task of corpus) {
    clearPageCache();
    defaultUsabilityCache.clear();
    const deps = createMockDeps(task);

    const found = await discoverSources(
      { query: task.query, role: task.role, freshness: null, ...rankSourcesOptions },
      {
        searchConfiguredProvider: deps.searchConfiguredProvider,
        fetchPage: deps.fetchPage,
        preflightOptions: { maxCandidates: 8, concurrency: 3 }
      }
    );

    const top3Urls = found.slice(0, 3).map((r) => r.url);
    let inspectedOk = 0;
    let relevantSlicesRetrieved = 0;
    const openedContents = [];
    let firstSliceContent = "";
    let firstSliceRecall1 = 0;
    let recall3Hit = 0;
    let recall5Hit = 0;
    let totalTokens = 0;

    for (let uIdx = 0; uIdx < top3Urls.length; uIdx += 1) {
      const url = top3Urls[uIdx];
      try {
        const processed = await processPage(url, {}, { fetchPage: deps.fetchPage });
        inspectedOk += 1;
        const rankedRaw = rankSlicesFn(task.query, processed.slices, { pageTitle: processed.title });
        const ranked = options.disableExpansion
          ? rankedRaw
          : expandRankedSlices(task.query, rankedRaw, processed.slices, {
              sourceUrl: processed.finalUrl || url,
              pageTitle: processed.title
            });
        if (ranked.some((r) => r.score > 0)) relevantSlicesRetrieved += 1;
        const topSlice = ranked[0]?.slice;
        if (topSlice) {
          if (uIdx === 0) firstSliceContent = topSlice.content;
          openedContents.push(topSlice.content);
          totalTokens += countTokens(topSlice.content);
        }
        if (uIdx === 0 && task.answerable && task.requiredEvidence.length > 0) {
          const r1Text = (ranked[0]?.slice?.content || "").toLowerCase();
          const r3Text = ranked.slice(0, 3).map((r) => r.slice.content).join("\n").toLowerCase();
          const r5Text = ranked.slice(0, 5).map((r) => r.slice.content).join("\n").toLowerCase();
          const m1 = task.requiredEvidence.filter((ev) => r1Text.includes(ev.toLowerCase())).length;
          const m3 = task.requiredEvidence.filter((ev) => r3Text.includes(ev.toLowerCase())).length;
          const m5 = task.requiredEvidence.filter((ev) => r5Text.includes(ev.toLowerCase())).length;
          firstSliceRecall1 = Math.max(firstSliceRecall1, m1 / task.requiredEvidence.length);
          if (m3 === task.requiredEvidence.length) recall3Hit = 1;
          if (m5 === task.requiredEvidence.length) recall5Hit = 1;
        }
      } catch {
        // Inspection failed
      }
    }

    const combinedText = openedContents.join("\n").toLowerCase();
    let requiredEvidenceCoverage = 1;
    let firstSliceCoverage = 1;
    let entityYearOk = true;
    let taskSuccess = false;

    if (task.answerable) {
      const matched = task.requiredEvidence.filter((ev) => combinedText.includes(ev.toLowerCase()));
      const firstMatched = task.requiredEvidence.filter((ev) => firstSliceContent.toLowerCase().includes(ev.toLowerCase()));
      requiredEvidenceCoverage = task.requiredEvidence.length > 0
        ? Number((matched.length / task.requiredEvidence.length).toFixed(4))
        : 1;
      firstSliceCoverage = task.requiredEvidence.length > 0
        ? Number((firstMatched.length / task.requiredEvidence.length).toFixed(4))
        : 1;
      entityYearOk = matched.length === task.requiredEvidence.length;
      taskSuccess = entityYearOk;
    } else {
      const queryTokens = task.query.toLowerCase().split(/\s+/).filter((w) => w.length > 4);
      const falseHits = queryTokens.filter((t) => combinedText.includes(t));
      entityYearOk = falseHits.length < Math.ceil(queryTokens.length * 0.6);
      taskSuccess = entityYearOk;
    }

    const failureCategory = classifyFunnelFailure(task, {
      inspectedOk,
      rankedTop1Matches: relevantSlicesRetrieved > 0,
      evidenceCovered: requiredEvidenceCoverage === 1,
      entityYearOk
    });

    results.push({
      id: task.id,
      category: task.category,
      answerable: task.answerable,
      requiredEvidenceCount: task.requiredEvidence.length,
      sourcesDiscovered: found.length,
      top3Urls,
      sourcesInspectedOk: inspectedOk,
      relevantSlicesRetrieved,
      firstSliceCoverage,
      requiredEvidenceCoverage,
      recall3Hit,
      recall5Hit,
      entityYearValueOk: entityYearOk,
      taskSuccess,
      tokensOpened: totalTokens,
      failureCategory
    });
  }

  const answerable = results.filter((r) => r.answerable);
  const negative = results.filter((r) => !r.answerable);
  const solved = results.filter((r) => r.taskSuccess).length;
  const falsePositives = negative.filter((r) => !r.taskSuccess).length;
  const failureCounts = {};
  for (const r of results) {
    if (!r.taskSuccess) {
      failureCounts[r.failureCategory] = (failureCounts[r.failureCategory] || 0) + 1;
    }
  }

  return {
    totalTasks: results.length,
    solved,
    solveRate: Number((solved / results.length).toFixed(4)),
    firstSliceCoverageAvg: Number((answerable.reduce((a, r) => a + r.firstSliceCoverage, 0) / (answerable.length || 1)).toFixed(4)),
    evidenceRecall1: Number((answerable.filter((r) => r.firstSliceCoverage === 1).length / (answerable.length || 1)).toFixed(4)),
    evidenceRecall3: Number((answerable.reduce((a, r) => a + r.recall3Hit, 0) / (answerable.length || 1)).toFixed(4)),
    evidenceRecall5: Number((answerable.reduce((a, r) => a + r.recall5Hit, 0) / (answerable.length || 1)).toFixed(4)),
    falsePositiveRate: negative.length ? Number((falsePositives / negative.length).toFixed(4)) : 0,
    sourceAccessibilityRate: Number((results.reduce((a, r) => a + r.sourcesInspectedOk, 0) / Math.max(1, results.reduce((a, r) => a + r.top3Urls.length, 0))).toFixed(4)),
    avgTokensOpened: Math.round(results.reduce((a, r) => a + r.tokensOpened, 0) / results.length),
    latencyMs: Math.round(performance.now() - startedAll),
    failureCounts
  };
}

export async function runTaskCompletionEvaluation(options = {}) {
  const dev = await evaluateCorpus(TASK_COMPLETION_CORPUS, options);
  const heldOut = await evaluateCorpus(HELD_OUT_TASK_CORPUS, options);
  const combined = await evaluateCorpus([...TASK_COMPLETION_CORPUS, ...HELD_OUT_TASK_CORPUS], options);
  return { dev, heldOut, combined };
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, "/")}` || process.argv[1]?.endsWith("eval-task-completion.js")) {
  const summary = await runTaskCompletionEvaluation();
  console.log(JSON.stringify(summary, null, 2));
}
