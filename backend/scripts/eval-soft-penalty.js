import { buildSearchDocument, tokenizeText } from "../src/utils/buildSearchDocument.js";
import { parsePage } from "../src/services/parser.js";
import { extractContent } from "../src/services/extractContent.js";
import { segmentContent } from "../src/services/segmenter.js";
import { countTokens } from "../src/services/tokenizer.js";
import { RANKING_FIXTURE_SLICES, RANKING_EVAL_CASES } from "../tests/fixtures/rankingCorpus.js";
import { EVIDENCE_COVERAGE_CASES } from "../tests/fixtures/phase11-5/evidenceCorpus.js";
import { INDEPENDENT_30_CASES } from "../tests/fixtures/phase11-7/independentCorpus.js";

const NUMERIC_OR_SECTION_RE = /\d|^[a-z]{1,4}\d+/i;
const REVIEW_HEADING_RE = /\b(review|reviews|comment|comments|discussion|thread|reaction|reactions)\b/i;
const YEAR_TERM_RE = /^(19\d{2}|20\d{2})$/;

function extractQuotedPhrases(query) {
  const phrases = [];
  const matches = String(query || "").matchAll(/"([^"]+)"/g);
  for (const match of matches) {
    const phrase = match[1].trim().toLowerCase();
    if (phrase.length >= 2) phrases.push(phrase);
  }
  return Array.from(new Set(phrases));
}

function getSliceOwnTerms(slice) {
  return new Set(
    tokenizeText(
      [
        slice?.heading || "",
        Array.isArray(slice?.headingPath) ? slice.headingPath.join(" ") : "",
        slice?.content || ""
      ].join(" ")
    )
  );
}

export function makeSoftPenaltyRanker({ titleOnlyFactor = 1.0, entityYearBoost = false } = {}) {
  return function rank(query, slices, options = {}) {
    if (!Array.isArray(slices) || slices.length === 0) return [];
    const k1 = options.k1 ?? 1.5;
    const b = options.b ?? 0.75;
    const queryText = typeof query === "string" ? query : "";
    const queryTerms = Array.from(new Set(tokenizeText(queryText)));
    const quotedPhrases = extractQuotedPhrases(queryText);

    if (queryTerms.length === 0) {
      return slices.map((slice, originalPosition) => ({
        slice,
        score: 0,
        matchedTerms: [],
        originalPosition
      }));
    }

    const searchDocs = slices.map((slice) => buildSearchDocument(slice, options));
    const totalDocs = searchDocs.length;
    const avgDocLength = searchDocs.reduce((sum, doc) => sum + doc.length, 0) / (totalDocs || 1);
    const dfMap = new Map();
    for (const term of queryTerms) {
      let df = 0;
      for (const doc of searchDocs) if (doc.frequencies.has(term)) df += 1;
      dfMap.set(term, df);
    }

    const queryWantsReviews = REVIEW_HEADING_RE.test(queryText);
    const queryYears = queryTerms.filter((t) => YEAR_TERM_RE.test(t));

    const scored = slices.map((slice, originalPosition) => {
      const doc = searchDocs[originalPosition];
      const ownTerms = getSliceOwnTerms(slice);
      const matchedTerms = [];
      let ownMatchedCount = 0;
      let ownYearMatches = 0;
      let score = 0;
      let numericMatchBonus = 0;

      for (const term of queryTerms) {
        const tf = doc.frequencies.get(term) || 0;
        if (tf <= 0) continue;
        matchedTerms.push(term);
        if (ownTerms.has(term)) {
          ownMatchedCount += 1;
          if (YEAR_TERM_RE.test(term)) ownYearMatches += 1;
        }
        const df = docFrequenciesCount(dfMap, term);
        const idf = Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
        const norm = tf + k1 * (1 - b + b * (doc.length / (avgDocLength || 1)));
        score += (idf * tf * (k1 + 1)) / norm;
        if (NUMERIC_OR_SECTION_RE.test(term)) numericMatchBonus += 0.35;
      }

      if (matchedTerms.length > 0) {
        score += numericMatchBonus;

        if (entityYearBoost && queryYears.length > 0 && ownYearMatches > 0 && ownMatchedCount >= 2) {
          score += 0.6 * (ownMatchedCount / queryTerms.length);
        }

        if (quotedPhrases.length > 0) {
          const lowerCombined = `${slice.heading || ""}\n${slice.content || ""}`.toLowerCase();
          for (const phrase of quotedPhrases) {
            if (lowerCombined.includes(phrase)) score += 1.5;
          }
        }

        if (!queryWantsReviews && REVIEW_HEADING_RE.test(slice.heading || "")) {
          score -= 0.4;
        }

        if (ownMatchedCount === 0 && score > 0) {
          score = score * titleOnlyFactor;
        }
      }

      return { slice, score, matchedTerms, originalPosition };
    });

    scored.sort((left, right) =>
      right.score !== left.score ? right.score - left.score : left.originalPosition - right.originalPosition
    );
    return scored;
  };
}

function dfMapCount(dfMap, term) {
  return dfMap.get(term) || 0;
}
const docFrequenciesCount = dfMapCount;

function coversAll(text, phrases) {
  const lower = text.toLowerCase();
  return phrases.every((p) => lower.includes(p.toLowerCase()));
}

function evalCaseSet(cases, rankFn) {
  const positives = cases.filter((c) => !c.isNegativeControl);
  const negatives = cases.filter((c) => c.isNegativeControl);

  let r1 = 0, r3 = 0, r5 = 0, mrrSum = 0, irrelevantTokens = 0;
  let paraCount = 0, paraR1 = 0;
  let exactCount = 0, exactR1 = 0;
  let tableCount = 0, tableR1 = 0;

  for (const tc of positives) {
    const parsed = parsePage(tc.html, tc.url);
    const extracted = extractContent(parsed);
    const slices = segmentContent(extracted);
    const ranked = rankFn(tc.query, slices, { pageTitle: extracted.title });

    const hit1 = coversAll(ranked.slice(0, 1).map((r) => r.slice.content).join("\n"), tc.expectedPhrases);
    const hit3 = coversAll(ranked.slice(0, 3).map((r) => r.slice.content).join("\n"), tc.expectedPhrases);
    const hit5 = coversAll(ranked.slice(0, 5).map((r) => r.slice.content).join("\n"), tc.expectedPhrases);
    if (hit1) r1 += 1;
    if (hit3) r3 += 1;
    if (hit5) r5 += 1;

    if (tc.category === "paraphrase") { paraCount += 1; if (hit1) paraR1 += 1; }
    if (tc.category === "numerical" || tc.category === "adversarial") { exactCount += 1; if (hit1) exactR1 += 1; }
    if (tc.category === "table") {
      tableCount += 1;
      const tbl = ranked.find((r) => r.slice.type === "table")?.slice;
      const headerOk = !tc.requireTableHeader || (tbl && tbl.content.includes(tc.requireTableHeader));
      if (hit1 && headerOk) tableR1 += 1;
    }

    let acc = "";
    for (let i = 0; i < ranked.length; i += 1) {
      const entry = ranked[i];
      acc += `\n${entry.slice.content}`;
      const hasAny = tc.expectedPhrases.some((p) => entry.slice.content.toLowerCase().includes(p.toLowerCase()));
      if (!hasAny) irrelevantTokens += countTokens(entry.slice.content);
      if (coversAll(acc, tc.expectedPhrases)) {
        mrrSum += 1 / (i + 1);
        break;
      }
    }
  }

  let negSlices = 0, zeroScored = 0, irrelevantTop1 = 0, negTop1Tokens = 0;
  for (const nc of negatives) {
    const parsed = parsePage(nc.html, nc.url);
    const extracted = extractContent(parsed);
    const slices = segmentContent(extracted);
    const ranked = rankFn(nc.query, slices, { pageTitle: extracted.title });
    for (const r of ranked) {
      negSlices += 1;
      if (r.score === 0) zeroScored += 1;
    }
    if ((ranked[0]?.score || 0) > 0) {
      irrelevantTop1 += 1;
      negTop1Tokens += countTokens(ranked[0].slice.content);
    }
  }

  const n = positives.length || 1;
  return {
    positives: n,
    r1Count: r1,
    r1: Number((r1 / n).toFixed(4)),
    r3: Number((r3 / n).toFixed(4)),
    r5: Number((r5 / n).toFixed(4)),
    mrr: Number((mrrSum / n).toFixed(4)),
    paraphraseR1: paraCount ? `${paraR1}/${paraCount} (${(paraR1 / paraCount).toFixed(4)})` : "n/a",
    exactValueR1: exactCount ? `${exactR1}/${exactCount} (${(exactR1 / exactCount).toFixed(4)})` : "n/a",
    tableR1: tableCount ? `${tableR1}/${tableCount} (${(tableR1 / tableCount).toFixed(4)})` : "n/a",
    irrelevantTokens,
    zeroScoreRate: negSlices ? `${zeroScored}/${negSlices} (${(zeroScored / negSlices).toFixed(4)})` : "n/a",
    outlineRejectionRate: "0/0 (0.0000; /inspect retains all slices)",
    irrelevantTop1Rate: negatives.length ? `${irrelevantTop1}/${negatives.length} (${(irrelevantTop1 / negatives.length).toFixed(4)})` : "n/a",
    negTop1Tokens
  };
}

function evalOriginalBm25(rankFn) {
  let top1 = 0, rr = 0;
  for (const ex of RANKING_EVAL_CASES) {
    const ranked = rankFn(ex.query, RANKING_FIXTURE_SLICES);
    const idx = ranked.findIndex((r) => r.slice.sliceId === ex.expectedId);
    if (idx === 0) top1 += 1;
    if (idx >= 0) rr += 1 / (idx + 1);
  }
  return {
    total: RANKING_EVAL_CASES.length,
    top1: `${top1}/${RANKING_EVAL_CASES.length} (${(top1 / RANKING_EVAL_CASES.length).toFixed(4)})`,
    mrr: Number((rr / RANKING_EVAL_CASES.length).toFixed(4))
  };
}

export function runSoftPenaltyAblation() {
  const variants = {
    factor_1_0_original_bm25: makeSoftPenaltyRanker({ titleOnlyFactor: 1.0, entityYearBoost: false }),
    factor_0_9_mild: makeSoftPenaltyRanker({ titleOnlyFactor: 0.9, entityYearBoost: false }),
    factor_0_75_moderate: makeSoftPenaltyRanker({ titleOnlyFactor: 0.75, entityYearBoost: false }),
    factor_0_5_strong: makeSoftPenaltyRanker({ titleOnlyFactor: 0.5, entityYearBoost: false }),
    factor_0_0_hard_gating: makeSoftPenaltyRanker({ titleOnlyFactor: 0.0, entityYearBoost: false }),
    phase11_5_combined: makeSoftPenaltyRanker({ titleOnlyFactor: 0.0, entityYearBoost: true })
  };

  const report = {};
  for (const [name, fn] of Object.entries(variants)) {
    report[name] = {
      original18: evalOriginalBm25(fn),
      phase11_5_corpus: evalCaseSet(EVIDENCE_COVERAGE_CASES, fn),
      independent_30: evalCaseSet(INDEPENDENT_30_CASES, fn)
    };
  }
  return report;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  console.log(JSON.stringify(runSoftPenaltyAblation(), null, 2));
}
