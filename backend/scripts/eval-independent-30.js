import { INDEPENDENT_30_CASES } from "../tests/fixtures/phase11-7/independentCorpus.js";
import { parsePage } from "../src/services/parser.js";
import { extractContent } from "../src/services/extractContent.js";
import { segmentContent } from "../src/services/segmenter.js";
import { countTokens } from "../src/services/tokenizer.js";
import { runRankerAblation } from "./ablate-ranker.js";
import { evaluateEvidenceCoverage } from "./eval-evidence-coverage.js";
import { buildSearchDocument, tokenizeText } from "../src/utils/buildSearchDocument.js";

const YEAR_TERM_RE = /^(19\d{2}|20\d{2})$/;
const NUMERIC_OR_SECTION_RE = /\d|^[a-z]{1,4}\d+/i;
const REVIEW_HEADING_RE = /\b(review|reviews|comment|comments|discussion|thread|reaction|reactions)\b/i;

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

function makeVariant({ ownGating, entityYearBoost }) {
  return function rank(query, slices, options = {}) {
    if (!Array.isArray(slices) || slices.length === 0) return [];
    const k1 = options.k1 ?? 1.5;
    const b = options.b ?? 0.75;
    const queryText = typeof query === "string" ? query : "";
    const queryTerms = Array.from(new Set(tokenizeText(queryText)));
    if (queryTerms.length === 0) {
      return slices.map((slice, originalPosition) => ({ slice, score: 0, matchedTerms: [], originalPosition }));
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
        const df = dfMap.get(term) || 0;
        const idf = Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
        const norm = tf + k1 * (1 - b + b * (doc.length / (avgDocLength || 1)));
        score += (idf * tf * (k1 + 1)) / norm;
        if (NUMERIC_OR_SECTION_RE.test(term)) numericMatchBonus += 0.35;
      }

      if (ownGating && ownMatchedCount === 0) {
        score = 0;
      } else if (matchedTerms.length > 0) {
        score += numericMatchBonus;
        if (entityYearBoost && queryYears.length > 0 && ownYearMatches > 0 && ownMatchedCount >= 2) {
          score += 0.6 * (ownMatchedCount / queryTerms.length);
        }
        if (!queryWantsReviews && REVIEW_HEADING_RE.test(slice.heading || "")) {
          score -= 0.4;
        }
      }

      return { slice, score, matchedTerms, originalPosition };
    });

    scored.sort((a, bItem) => (bItem.score !== a.score ? bItem.score - a.score : a.originalPosition - bItem.originalPosition));
    return scored;
  };
}

export function runIndependent30Evaluation() {
  const variants = {
    A_phase11_4_baseline: makeVariant({ ownGating: false, entityYearBoost: false }),
    B_own_gating_only: makeVariant({ ownGating: true, entityYearBoost: false }),
    C_entity_year_boost_only: makeVariant({ ownGating: false, entityYearBoost: true }),
    D_combined_phase11_5: makeVariant({ ownGating: true, entityYearBoost: true })
  };

  const out = {};
  for (const [name, fn] of Object.entries(variants)) {
    const r = evaluateEvidenceCoverage(INDEPENDENT_30_CASES, fn);
    out[name] = {
      positiveCount: r.positiveCount,
      negativeCount: r.negativeCount,
      recall1: r.overallRecall1,
      recall3: r.overallRecall3,
      recall5: r.overallRecall5,
      mrr: r.mrr,
      numericalR1: r.byCategory.numerical.recall1 / r.byCategory.numerical.count,
      tableR1: r.byCategory.table.recall1 / r.byCategory.table.count,
      paraphraseR1: r.byCategory.paraphrase.recall1 / r.byCategory.paraphrase.count,
      adversarialR1: r.byCategory.adversarial.recall1 / r.byCategory.adversarial.count,
      multiR3: r.byCategory.multi_evidence.recall3 / r.byCategory.multi_evidence.count,
      irrelevantTokens: r.totalIrrelevantTokens,
      negativeControlRejection: r.negativeControlRejection,
      negativeIrrelevantTokens: r.negativeIrrelevantTokens
    };
  }
  return out;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  console.log(JSON.stringify(runIndependent30Evaluation(), null, 2));
}
