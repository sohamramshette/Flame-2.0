import { buildSearchDocument, tokenizeText } from "../utils/buildSearchDocument.js";

const DEFAULT_BM25_OPTIONS = {
  k1: 1.5,
  b: 0.75
};

const QUOTED_PHRASE_RE = /"([^"]{2,120})"/g;
const NUMERIC_OR_SECTION_RE = /^\d+(?:\.\d+)*$/;
const REVIEW_HEADING_RE = /\b(?:reviews?|comments?|customer feedback|user feedback|replies)\b/i;
const TABLE_INTENT_RE =
  /\b(?:table|standings|ranking|overall|all rounds|deprecated|deprecation|balance sheet|income statement|registry|census|medal|matrix|numeric types)\b/i;
const SUMMARY_TABLE_HEADING_RE =
  /\b(?:ranking|standings|summary|totals?|overall|deprecated|deprecations|balance sheet|income statement|registry|numeric types|final table)\b/i;
const SUBGROUP_OR_WITHDRAWN_RE =
  /\b(?:withdrawn|modules to keep|not deprecated|group [a-h])\b/i;
const END_SECTION_HEADING_RE =
  /^(?:external links|see also|references|further reading|bibliography|notes|sources|citations)\b/i;
const TOC_OR_EXHIBITS_RE =
  /(?:\(b\)\s*exhibits:|table of contents|incorporated herein by reference|item\s+15\.\s*exhibits|index\s+(?:for|to)\s+notes\s+to\s+consolidated)/i;
const CASE_CAPTION_HEADER_RE = /\bargued\b[\s\S]{0,120}\bdecided\b/i;
const BALANCE_SHEET_QUERY_RE = /\bbalance\s+sheets?\b|\bstatements?\s+of\s+financial\s+position\b/i;
const BALANCE_SHEET_BODY_RE = /\bconsolidated\s+balance\s+sheets?\b|\bstatements?\s+of\s+financial\s+position\b/i;
const INCOME_STMT_QUERY_RE = /\bincome\s+statements?\b|\bstatements?\s+of\s+(?:operations|earnings)\b/i;
const INCOME_STMT_BODY_RE = /\bconsolidated\s+statements?\s+of\s+(?:operations|income|earnings)\b/i;
const LEAD_FACT_INTENT_RE =
  /\b(?:born|birth|died|death|founded|launched|launch|named for|namesake|designed|discovered|invented|biography|opened)\b/i;
const MARKDOWN_TABLE_RE = /\|[\s-]{3,}\|/;

function extractQuotedPhrases(query) {
  if (typeof query !== "string" || !query.includes('"')) return [];
  const phrases = [];
  for (const match of query.matchAll(QUOTED_PHRASE_RE)) {
    const phrase = match[1].trim().toLowerCase();
    if (phrase) phrases.push(phrase);
  }
  return Array.from(new Set(phrases));
}

/**
 * Ranks an array of slices against a query using weighted BM25 without mutating inputs.
 * Applies modest exact-phrase and numeric/section bonuses while keeping review slices
 * accessible (slightly down-ranked when official sections also match).
 * Ties break deterministically by originalPosition ascending.
 */
export function rankSlices(query, slices, options = {}) {
  if (!Array.isArray(slices) || slices.length === 0) {
    return [];
  }

  const k1 = options.k1 ?? DEFAULT_BM25_OPTIONS.k1;
  const b = options.b ?? DEFAULT_BM25_OPTIONS.b;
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

  // Prevent identical pageTitle tokens from inflating short header/stub slices across a multi-slice document.
  const pageTitleNorm = String(options.pageTitle || "").trim().toLowerCase();
  const searchDocs = slices.map((slice) => {
    let sliceOpts =
      slices.length > 1 && options.weights?.pageTitleWeight === undefined
        ? { ...options, weights: { ...(options.weights || {}), pageTitleWeight: 0 } }
        : options;
    const headingStr = String(slice.heading || "").trim();
    if (
      slices.length > 1 &&
      ((slice.type === "section" && pageTitleNorm && headingStr.toLowerCase() === pageTitleNorm) ||
        headingStr.length > 75)
    ) {
      sliceOpts = {
        ...sliceOpts,
        weights: { ...(sliceOpts.weights || {}), pageTitleWeight: 0, headingWeight: 0.75, headingPathWeight: 0.5 }
      };
    }
    return buildSearchDocument(slice, sliceOpts);
  });
  const totalDocs = searchDocs.length;
  const avgDocLength =
    searchDocs.reduce((sum, doc) => sum + doc.length, 0) / (totalDocs || 1);

  const docFrequencies = new Map();
  for (const term of queryTerms) {
    let df = 0;
    for (const doc of searchDocs) {
      if (doc.frequencies.has(term)) {
        df += 1;
      }
    }
    docFrequencies.set(term, df);
  }

  const queryWantsReviews = REVIEW_HEADING_RE.test(queryText);
  const queryWantsTableOrRanking = TABLE_INTENT_RE.test(queryText);
  const queryWantsOverall = /\b(?:final|overall|all rounds|standings|ranking|deprecated|deprecation)\b/i.test(queryText);
  const queryWantsLeadFact = LEAD_FACT_INTENT_RE.test(queryText);
  const queryWantsEndSection = END_SECTION_HEADING_RE.test(queryText.trim());
  const queryWantsExhibits = /\b(?:exhibit|exhibits|table of contents)\b/i.test(queryText);
  const bodyTokenSets = slices.map((slice) => new Set(tokenizeText(slice.content || "")));
  const bodyDocFreq = new Map();
  for (const term of queryTerms) {
    let bdf = 0;
    for (const set of bodyTokenSets) {
      if (set.has(term)) bdf += 1;
    }
    bodyDocFreq.set(term, bdf);
  }
  const rareDfThreshold = Math.max(2, Math.floor(totalDocs * 0.08));

  const scored = slices.map((slice, originalPosition) => {
    const doc = searchDocs[originalPosition];
    const matchedTerms = [];
    let score = 0;
    let numericMatchBonus = 0;

    for (const term of queryTerms) {
      const tf = doc.frequencies.get(term) || 0;
      if (tf <= 0) continue;

      matchedTerms.push(term);
      const df = docFrequencies.get(term) || 0;
      const idf = Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
      const norm = tf + k1 * (1 - b + b * (doc.length / (avgDocLength || 1)));
      score += (idf * tf * (k1 + 1)) / norm;

      if (NUMERIC_OR_SECTION_RE.test(term)) {
        numericMatchBonus += 0.35;
      }
    }

    if (matchedTerms.length > 0) {
      score += numericMatchBonus;

      // Reward distinct query-term coverage and rare terms inside the slice's OWN body text
      // (skip tiny leading metadata/RFC banner headers so they cannot dominate long specs).
      const contentText = slice.content || "";
      const isTinyLeadingBanner =
        originalPosition === 0 &&
        slices.length > 3 &&
        slice.type === "table" &&
        contentText.length < 220;
      if (slices.length > 1 && queryTerms.length > 1 && !isTinyLeadingBanner) {
        const bodySet = bodyTokenSets[originalPosition];
        let bodyHits = 0;
        let rareBodyHits = 0;
        for (const term of queryTerms) {
          if (bodySet.has(term)) {
            bodyHits += 1;
            if ((bodyDocFreq.get(term) || 0) <= rareDfThreshold) {
              rareBodyHits += 1;
            }
          }
        }
        score += (bodyHits / queryTerms.length) * 5.0;
        score += Math.min(4.5, rareBodyHits * 1.5);
      }

      if (isTinyLeadingBanner && slice.type === "table") {
        score -= 6.0;
      }

      if (quotedPhrases.length > 0) {
        const lowerCombined = `${slice.heading || ""}\n${contentText}`.toLowerCase();
        for (const phrase of quotedPhrases) {
          if (lowerCombined.includes(phrase)) {
            score += 1.5;
          }
        }
      }

      if (!queryWantsReviews && REVIEW_HEADING_RE.test(slice.heading || "")) {
        score -= 0.4;
      }

      if (!queryWantsEndSection && END_SECTION_HEADING_RE.test(String(slice.heading || "").trim())) {
        score -= 4.0;
      }

      if (!queryWantsExhibits && slices.length > 2 && TOC_OR_EXHIBITS_RE.test(contentText.slice(0, 600))) {
        score -= 3.5;
      }

      if (BALANCE_SHEET_QUERY_RE.test(queryText) && BALANCE_SHEET_BODY_RE.test(contentText.slice(0, 600))) {
        score += 3.5;
      }
      if (INCOME_STMT_QUERY_RE.test(queryText) && INCOME_STMT_BODY_RE.test(contentText.slice(0, 600))) {
        score += 3.0;
      }

      if (
        /\bmajority opinion\b/i.test(queryText) &&
        originalPosition === 0 &&
        slices.length > 3 &&
        CASE_CAPTION_HEADER_RE.test(contentText.slice(0, 500))
      ) {
        score -= 5.0;
      }

      if (
        queryWantsLeadFact &&
        originalPosition <= 1 &&
        contentText.length >= 250 &&
        !END_SECTION_HEADING_RE.test(String(slice.heading || "").trim())
      ) {
        score += 4.5;
      }

      if (queryWantsTableOrRanking) {
        const headingText = String(slice.heading || "");
        const isSubstantialTable = contentText.length >= 250;
        const isPureTable = slice.type === "table" && isSubstantialTable;
        const hasTable = isPureTable || (isSubstantialTable && MARKDOWN_TABLE_RE.test(contentText));
        const tableRowCount = hasTable ? (contentText.match(/\n\|/g) || []).length : 0;
        if (isPureTable) {
          score += 3.2;
        } else if (hasTable) {
          score += 2.2;
        }
        if (tableRowCount >= 12) {
          score += 4.0;
        }
        if (SUMMARY_TABLE_HEADING_RE.test(headingText)) {
          score += 2.2;
        }
        if (queryWantsOverall && SUBGROUP_OR_WITHDRAWN_RE.test(`${headingText} ${contentText.slice(0, 120)}`)) {
          score -= 2.5;
        }
      }
    }

    return {
      slice,
      score,
      matchedTerms,
      originalPosition
    };
  });

  scored.sort((left, right) => {
    if (right.score !== left.score) {
      return right.score - left.score;
    }
    return left.originalPosition - right.originalPosition;
  });

  return scored;
}

/**
 * Legacy helper preserved for compatibility with prototype tests.
 */
export function rankDocuments(query, documents) {
  const pseudoSlices = documents.map((text, idx) => ({
    heading: "",
    headingPath: [],
    content: text,
    position: idx + 1
  }));
  return rankSlices(query, pseudoSlices).map((entry) => ({
    index: entry.originalPosition,
    score: entry.score,
    matchedTerms: entry.matchedTerms
  }));
}
