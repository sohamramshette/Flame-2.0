import crypto from "node:crypto";
import { discoverSources } from "../src/services/discoveryService.js";
import { processPage } from "../src/services/pagePipeline.js";
import { rankSlices } from "../src/services/ranker.js";
import { countTokens } from "../src/services/tokenizer.js";
import { clearPageCache } from "../src/services/pageCache.js";
import { defaultUsabilityCache } from "../src/services/sourceUsability.js";
import { AppError } from "../src/utils/errors.js";
import { TASK_COMPLETION_CORPUS } from "../tests/fixtures/phase12-0/taskCompletionCorpus.js";
import { HELD_OUT_TASK_CORPUS } from "../tests/fixtures/phase12-1/heldOutTaskCorpus.js";
import { DIFFICULT_HELD_OUT_CORPUS } from "../tests/fixtures/phase12-2/difficultHeldOutCorpus.js";

function createMockDeps(task) {
  const byUrl = new Map(task.candidates.map((c) => [c.url, c]));
  const searchConfiguredProvider = async () =>
    task.candidates.map((c, idx) => ({
      url: c.url,
      title: c.title,
      snippet: c.snippet,
      date: c.date || null,
      sourcePosition: idx + 1
    }));

  const fetchPage = async (url) => {
    const entry = byUrl.get(url);
    if (!entry) throw new AppError("UPSTREAM_HTTP_ERROR", "404", { statusCode: 502, upstreamStatus: 404 });
    if (entry.status >= 400) throw new AppError("UPSTREAM_HTTP_ERROR", `HTTP ${entry.status}`, { statusCode: 502, upstreamStatus: entry.status });
    if (entry.contentType && !entry.contentType.includes("text/html")) throw new AppError("UNSUPPORTED_CONTENT_TYPE", entry.contentType, { statusCode: 415 });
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

function mergeShortAdjacentSections(slices, maxMergedTokens = 180) {
  if (!Array.isArray(slices) || slices.length <= 1) return slices;
  const merged = [];
  let current = { ...slices[0], tokens: slices[0].tokens ?? countTokens(slices[0].content) };

  for (let i = 1; i < slices.length; i += 1) {
    const nextRaw = slices[i];
    const next = { ...nextRaw, tokens: nextRaw.tokens ?? countTokens(nextRaw.content) };
    const canMerge =
      current.type === "section" &&
      next.type === "section" &&
      current.tokens + next.tokens <= maxMergedTokens;

    if (canMerge) {
      const combinedContent = `${current.content}\n\n${next.content}`;
      const combinedTokens = countTokens(combinedContent);
      const idHash = crypto.createHash("sha256").update(`${current.sliceId}:${next.sliceId}`).digest("hex").slice(0, 12);
      current = {
        ...current,
        sliceId: `slice-${idHash}`,
        heading: current.heading || next.heading,
        content: combinedContent,
        tokens: combinedTokens,
        preview: combinedContent.slice(0, 220)
      };
    } else {
      merged.push(current);
      current = next;
    }
  }
  merged.push(current);
  return merged;
}

async function evalVariant(corpus, { mergeAdjacent = false, maxPreflightCandidates = 8 } = {}) {
  let solved = 0;
  let firstSliceCovSum = 0;
  let answerableCount = 0;
  let totalTokens = 0;
  let accessibleTop3 = 0;
  let totalTop3 = 0;
  const started = performance.now();

  for (const task of corpus) {
    clearPageCache();
    defaultUsabilityCache.clear();
    const deps = createMockDeps(task);

    const found = await discoverSources(
      { query: task.query, role: task.role, freshness: null },
      {
        searchConfiguredProvider: deps.searchConfiguredProvider,
        fetchPage: deps.fetchPage,
        preflightOptions: { maxCandidates: maxPreflightCandidates, concurrency: 3 }
      }
    );

    const top3 = found.slice(0, 3).map((r) => r.url);
    totalTop3 += top3.length;
    const opened = [];
    let firstContent = "";

    for (let i = 0; i < top3.length; i += 1) {
      try {
        const processed = await processPage(top3[i], {}, { fetchPage: deps.fetchPage });
        accessibleTop3 += 1;
        const slices = mergeAdjacent ? mergeShortAdjacentSections(processed.slices) : processed.slices;
        const ranked = rankSlices(task.query, slices, { pageTitle: processed.title });
        const top = ranked[0]?.slice;
        if (top) {
          if (i === 0) firstContent = top.content;
          opened.push(top.content);
          totalTokens += countTokens(top.content);
        }
      } catch {
        // ignore failed inspect
      }
    }

    const combined = opened.join("\n").toLowerCase();
    if (task.answerable) {
      answerableCount += 1;
      const mFirst = task.requiredEvidence.filter((e) => firstContent.toLowerCase().includes(e.toLowerCase())).length;
      firstSliceCovSum += mFirst / task.requiredEvidence.length;
      const mAll = task.requiredEvidence.filter((e) => combined.includes(e.toLowerCase())).length;
      if (mAll === task.requiredEvidence.length) solved += 1;
    } else {
      const qTokens = task.query.toLowerCase().split(/\s+/).filter((w) => w.length > 4);
      const falseHits = qTokens.filter((t) => combined.includes(t));
      if (falseHits.length < Math.ceil(qTokens.length * 0.6)) solved += 1;
    }
  }

  return {
    solved: `${solved}/${corpus.length} (${(solved / corpus.length).toFixed(4)})`,
    firstSliceCov: Number((firstSliceCovSum / (answerableCount || 1)).toFixed(4)),
    sourceAccessibility: Number((accessibleTop3 / Math.max(1, totalTop3)).toFixed(4)),
    avgTokensOpened: Math.round(totalTokens / corpus.length),
    latencyMs: Math.round(performance.now() - started)
  };
}

const heldOutAll = [...HELD_OUT_TASK_CORPUS, ...DIFFICULT_HELD_OUT_CORPUS];
const variants = [
  { name: "A_baseline_b4bbb2f", opts: { mergeAdjacent: false, maxPreflightCandidates: 8 } },
  { name: "B_adjacent_section_merge_180tok", opts: { mergeAdjacent: true, maxPreflightCandidates: 8 } },
  { name: "C_adaptive_preflight_12", opts: { mergeAdjacent: false, maxPreflightCandidates: 12 } },
  { name: "D_combined_merge_plus_preflight12", opts: { mergeAdjacent: true, maxPreflightCandidates: 12 } }
];

const results = {};
for (const v of variants) {
  results[v.name] = {
    dev22: await evalVariant(TASK_COMPLETION_CORPUS, v.opts),
    heldOut26: await evalVariant(heldOutAll, v.opts)
  };
}
console.log(JSON.stringify(results, null, 2));
