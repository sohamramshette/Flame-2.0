import { parsePage } from "../src/services/parser.js";
import { extractContent } from "../src/services/extractContent.js";
import { segmentContent } from "../src/services/segmenter.js";
import { rankSlices } from "../src/services/ranker.js";
import { countTokens } from "../src/services/tokenizer.js";
import { EVIDENCE_COVERAGE_CASES } from "../tests/fixtures/phase11-5/evidenceCorpus.js";

function coversAllPhrases(combinedText, phrases) {
  const lower = combinedText.toLowerCase();
  return phrases.every((p) => lower.includes(p.toLowerCase()));
}

export function evaluateEvidenceCoverage(cases = EVIDENCE_COVERAGE_CASES, rankFn = rankSlices) {
  const positiveCases = cases.filter((c) => !c.isNegativeControl);
  const negativeCases = cases.filter((c) => c.isNegativeControl);
  const byCategory = {};
  const details = [];

  for (const tc of positiveCases) {
    const parsed = parsePage(tc.html, tc.url);
    const extracted = extractContent(parsed);
    const slices = segmentContent(extracted);
    const ranked = rankFn(tc.query, slices, { pageTitle: extracted.title });

    const top1Text = ranked.slice(0, 1).map((r) => r.slice.content).join("\n");
    const top3Text = ranked.slice(0, 3).map((r) => r.slice.content).join("\n");
    const top5Text = ranked.slice(0, 5).map((r) => r.slice.content).join("\n");

    const recall1 = coversAllPhrases(top1Text, tc.expectedPhrases) ? 1 : 0;
    const recall3 = coversAllPhrases(top3Text, tc.expectedPhrases) ? 1 : 0;
    const recall5 = coversAllPhrases(top5Text, tc.expectedPhrases) ? 1 : 0;

    // Reciprocal rank of the earliest prefix that covers all expected phrases
    let rr = 0;
    let acc = "";
    let minTokensNeeded = 0;
    let irrelevantTokensSpent = 0;

    for (let i = 0; i < ranked.length; i += 1) {
      const entry = ranked[i];
      const tok = countTokens(entry.slice.content);
      acc += `\n${entry.slice.content}`;
      const hasAnyExpected = tc.expectedPhrases.some((p) =>
        entry.slice.content.toLowerCase().includes(p.toLowerCase())
      );
      if (!hasAnyExpected) {
        irrelevantTokensSpent += tok;
      }
      minTokensNeeded += tok;
      if (coversAllPhrases(acc, tc.expectedPhrases)) {
        rr = 1 / (i + 1);
        break;
      }
    }

    let tableHeaderOk = true;
    if (tc.requireTableHeaderAssociation) {
      const tableSlice = ranked.find((r) => r.slice.type === "table")?.slice;
      tableHeaderOk = Boolean(tableSlice && /\| Team \| Gold \| Silver \|/.test(tableSlice.content));
    }

    if (!byCategory[tc.category]) {
      byCategory[tc.category] = { count: 0, recall1: 0, recall3: 0, recall5: 0, mrr: 0, minTokens: 0, irrelevantTokens: 0 };
    }
    const cat = byCategory[tc.category];
    cat.count += 1;
    cat.recall1 += recall1;
    cat.recall3 += recall3;
    cat.recall5 += recall5;
    cat.mrr += rr;
    cat.minTokens += minTokensNeeded;
    cat.irrelevantTokens += irrelevantTokensSpent;

    details.push({
      id: tc.id,
      category: tc.category,
      recall1,
      recall3,
      recall5,
      rr: Number(rr.toFixed(4)),
      minTokensNeeded,
      irrelevantTokensSpent,
      tableHeaderOk
    });
  }

  let negativeRejected = 0;
  let negativeIrrelevantTokens = 0;
  for (const nc of negativeCases) {
    const parsed = parsePage(nc.html, nc.url);
    const extracted = extractContent(parsed);
    const slices = segmentContent(extracted);
    const ranked = rankFn(nc.query, slices, { pageTitle: extracted.title });
    const topScore = ranked[0]?.score || 0;
    if (topScore === 0) {
      negativeRejected += 1;
    } else {
      negativeIrrelevantTokens += countTokens(ranked[0].slice.content);
    }
  }

  const posTotal = positiveCases.length || 1;
  return {
    positiveCount: positiveCases.length,
    negativeCount: negativeCases.length,
    overallRecall1: Number((details.reduce((s, d) => s + d.recall1, 0) / posTotal).toFixed(4)),
    overallRecall3: Number((details.reduce((s, d) => s + d.recall3, 0) / posTotal).toFixed(4)),
    overallRecall5: Number((details.reduce((s, d) => s + d.recall5, 0) / posTotal).toFixed(4)),
    mrr: Number((details.reduce((s, d) => s + d.rr, 0) / posTotal).toFixed(4)),
    totalIrrelevantTokens: details.reduce((s, d) => s + d.irrelevantTokensSpent, 0),
    negativeControlRejection: negativeCases.length > 0 ? Number((negativeRejected / negativeCases.length).toFixed(4)) : 1,
    negativeIrrelevantTokens,
    byCategory,
    details
  };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  console.log(JSON.stringify(evaluateEvidenceCoverage(), null, 2));
}
