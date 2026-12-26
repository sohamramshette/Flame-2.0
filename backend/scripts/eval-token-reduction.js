import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchPage } from "../src/services/fetchPage.js";
import { parsePage } from "../src/services/parser.js";
import { extractContent } from "../src/services/extractContent.js";
import { processPage } from "../src/services/pagePipeline.js";
import { createPageCache } from "../src/services/pageCache.js";
import { createInspectController } from "../src/controllers/inspectController.js";
import { createOpenController } from "../src/controllers/openController.js";
import { countTokens } from "../src/services/tokenizer.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATASET_PATH = path.join(__dirname, "extraction-quality-dataset.json");
const RESULTS_PATH = path.join(__dirname, "token-reduction-results.json");
const SUMMARY_PATH = path.join(__dirname, "token-reduction-summary.json");
const CONFIG_KS = [1, 3, 5, 10];

function formatBlock(block) {
  if (block.type === "code") return `\`\`\`${block.language || ""}\n${block.text}\n\`\`\``;
  if (block.type === "quote") return `> ${block.text}`;
  return block.text || "";
}

function containsAllTerms(text, terms) {
  const lower = String(text || "").toLowerCase();
  return terms.every((t) => lower.includes(t.toLowerCase()));
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Number(((sorted[mid - 1] + sorted[mid]) / 2).toFixed(1))
    : Number(sorted[mid].toFixed(1));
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
        resolve({ status: this.statusCode, body: payload });
      }
    };
    handler({ body }, res, (err) => reject(err));
  });
}

async function main() {
  const dataset = JSON.parse(await fs.readFile(DATASET_PATH, "utf8"));
  const cache = createPageCache();
  const rawPages = new Map();

  // Fetch each unique URL once and measure full readable page tokens
  for (const q of dataset) {
    if (rawPages.has(q.url)) continue;
    const fetched = await fetchPage(q.url, { timeoutMs: 15000, maxBytes: 2097152, maxRedirects: 3 });
    const parsed = parsePage(fetched.html, fetched.finalUrl);
    const extracted = extractContent(parsed);
    const fullText = extracted.blocks.map(formatBlock).filter(Boolean).join("\n\n");
    const fullPageTokens = countTokens(fullText);
    rawPages.set(q.url, { fetched, extracted, fullPageTokens });
  }

  const processPageFn = (url) =>
    processPage(
      url,
      {},
      {
        cache,
        fetchPage: async (u) => rawPages.get(u).fetched
      }
    );

  const inspectHandler = createInspectController({ processPageFn });
  const openHandler = createOpenController({ processPageFn });

  const perQuestion = [];

  for (const q of dataset) {
    const { fullPageTokens } = rawPages.get(q.url);
    const inspectRes = await invokeController(inspectHandler, {
      contract: "agent-search/1",
      url: q.url,
      query: q.question
    });

    const outline = inspectRes.body.outline;
    const maxK = Math.min(10, outline.length);
    const openedSlices = [];
    const seenSliceIds = new Set();

    for (let i = 0; i < maxK; i += 1) {
      const slice = outline[i];
      if (seenSliceIds.has(slice.slice_id)) continue;
      seenSliceIds.add(slice.slice_id);

      const openRes = await invokeController(openHandler, {
        contract: "agent-search/1",
        url: q.url,
        slice_id: slice.slice_id
      });
      const content = openRes.body.content || "";
      const actualTokens = countTokens(content);
      openedSlices.push({
        rank: i + 1,
        slice_id: slice.slice_id,
        title: slice.title,
        kind: openRes.body.kind,
        inspectTokens: slice.tokens,
        openedTokens: actualTokens,
        tokenExactMatch: slice.tokens === actualTokens,
        relevant: containsAllTerms(content, q.answerTerms)
      });
    }

    const byK = {};
    for (const k of CONFIG_KS) {
      const subset = openedSlices.slice(0, k);
      const openedTokens = subset.reduce((s, item) => s + item.openedTokens, 0);
      const reductionPercent =
        fullPageTokens > 0
          ? Number((((fullPageTokens - openedTokens) / fullPageTokens) * 100).toFixed(1))
          : 0;
      const firstHit = subset.find((item) => item.relevant);
      const relevantCount = subset.filter((item) => item.relevant).length;
      byK[`top${k}`] = {
        slicesOpened: subset.length,
        openedTokens,
        reductionPercent,
        answerFound: Boolean(firstHit),
        tokensToFirstAnswer: firstHit
          ? subset.slice(0, subset.indexOf(firstHit) + 1).reduce((s, x) => s + x.openedTokens, 0)
          : null,
        firstRelevantRank: firstHit ? firstHit.rank : null,
        relevantCount
      };
    }

    perQuestion.push({
      id: q.id,
      pageId: q.pageId,
      url: q.url,
      question: q.question,
      fullPageTokens,
      inspectSliceCount: outline.length,
      inspectCappedAt200: outline.length <= 200,
      allTokenCountsExact: openedSlices.every((s) => s.tokenExactMatch),
      byK,
      openedSlices
    });
  }

  const configurations = {};
  for (const k of CONFIG_KS) {
    const key = `top${k}`;
    const reductions = perQuestion.map((q) => q.byK[key].reductionPercent);
    const openedList = perQuestion.map((q) => q.byK[key].openedTokens);
    const answersFound = perQuestion.filter((q) => q.byK[key].answerFound).length;
    const totalRelevant = perQuestion.reduce((s, q) => s + q.byK[key].relevantCount, 0);
    const totalOpened = perQuestion.reduce((s, q) => s + q.byK[key].slicesOpened, 0);

    configurations[key] = {
      k,
      datasetSize: perQuestion.length,
      answersFound,
      failedRetrievals: perQuestion.length - answersFound,
      answerCoveragePercent: Number(((answersFound / perQuestion.length) * 100).toFixed(1)),
      avgTokenReductionPercent: Number(
        (reductions.reduce((a, b) => a + b, 0) / reductions.length).toFixed(1)
      ),
      medianTokenReductionPercent: median(reductions),
      avgOpenedTokens: Math.round(openedList.reduce((a, b) => a + b, 0) / openedList.length),
      relevantSlicePrecisionPercent: totalOpened
        ? Number(((totalRelevant / totalOpened) * 100).toFixed(1))
        : 0
    };
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    nodeVersion: process.version,
    datasetSize: perQuestion.length,
    uniquePages: rawPages.size,
    allInspectCappedAt200: perQuestion.every((q) => q.inspectCappedAt200),
    allTokenCountsExact: perQuestion.every((q) => q.allTokenCountsExact),
    configurations
  };

  await fs.writeFile(RESULTS_PATH, JSON.stringify({ summary, perQuestion }, null, 2), "utf8");
  await fs.writeFile(SUMMARY_PATH, JSON.stringify(summary, null, 2), "utf8");

  console.log("=== SUMMARY ===");
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
