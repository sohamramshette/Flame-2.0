import { discoverSources } from "../src/services/discoveryService.js";
import { processPage } from "../src/services/pagePipeline.js";
import { rankSlices } from "../src/services/ranker.js";
import { countTokens } from "../src/services/tokenizer.js";
import { clearPageCache } from "../src/services/pageCache.js";
import { defaultUsabilityCache } from "../src/services/sourceUsability.js";
import { AppError } from "../src/utils/errors.js";
import { TASK_COMPLETION_CORPUS } from "../tests/fixtures/phase12-0/taskCompletionCorpus.js";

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

export async function runTaskCompletionEvaluation() {
  const results = [];

  for (const task of TASK_COMPLETION_CORPUS) {
    clearPageCache();
    defaultUsabilityCache.clear();
    const deps = createMockDeps(task);

    // 1. /find
    const found = await discoverSources(
      { query: task.query, role: task.role, freshness: null },
      {
        searchConfiguredProvider: deps.searchConfiguredProvider,
        fetchPage: deps.fetchPage,
        preflightOptions: { maxCandidates: 8, concurrency: 3 }
      }
    );

    // 2. Simulate real remote agent policy: inspect top 3 /find URLs, open rank-1 slice per page
    const top3Urls = found.slice(0, 3).map((r) => r.url);
    let inspectedOk = 0;
    let relevantSlicesRetrieved = 0;
    const openedContents = [];
    let totalTokens = 0;

    for (const url of top3Urls) {
      try {
        const processed = await processPage(url, {}, { fetchPage: deps.fetchPage });
        inspectedOk += 1;
        const ranked = rankSlices(task.query, processed.slices, { pageTitle: processed.title });
        const hasPositiveMatch = ranked.some((r) => r.score > 0);
        if (hasPositiveMatch) relevantSlicesRetrieved += 1;
        const topSlice = ranked[0]?.slice;
        if (topSlice) {
          openedContents.push(topSlice.content);
          totalTokens += countTokens(topSlice.content);
        }
      } catch {
        // Inspection failed for this candidate
      }
    }

    const combinedText = openedContents.join("\n").toLowerCase();
    let requiredEvidenceCoverage = 1;
    let entityYearOk = true;
    let taskSuccess = false;

    if (task.answerable) {
      const matched = task.requiredEvidence.filter((ev) => combinedText.includes(ev.toLowerCase()));
      requiredEvidenceCoverage = task.requiredEvidence.length > 0
        ? Number((matched.length / task.requiredEvidence.length).toFixed(4))
        : 1;
      entityYearOk = matched.length === task.requiredEvidence.length;
      taskSuccess = entityYearOk;
    } else {
      // Unanswerable negative control: succeed if no candidate falsely satisfies query entities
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
      requiredEvidenceCoverage,
      entityYearValueOk: entityYearOk,
      taskSuccess,
      tokensOpened: totalTokens,
      failureCategory
    });
  }

  const solved = results.filter((r) => r.taskSuccess).length;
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
    avgTokensOpened: Math.round(results.reduce((a, r) => a + r.tokensOpened, 0) / results.length),
    failureCounts,
    tasks: results
  };
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, "/")}` || process.argv[1]?.endsWith("eval-task-completion.js")) {
  const summary = await runTaskCompletionEvaluation();
  console.log(JSON.stringify(summary, null, 2));
}
