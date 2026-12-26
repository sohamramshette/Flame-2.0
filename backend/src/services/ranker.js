import { buildSearchDocument, tokenizeText } from "../utils/buildSearchDocument.js";

const DEFAULT_BM25_OPTIONS = {
  k1: 1.5,
  b: 0.75
};

const QUOTED_PHRASE_RE = /"([^"]{2,120})"/g;
const NUMERIC_OR_SECTION_RE = /^\d+(?:\.\d+)*$/;
const REVIEW_HEADING_RE = /\b(?:reviews?|comments?|customer feedback|user feedback|replies)\b/i;

function extractQuotedPhrases(query) {
  if (typeof query !== "string" || !query.includes('"')) return [];
  const phrases = [];
  for (const match of query.matchAll(QUOTED_PHRASE_RE)) {
    const phrase = match[1].trim().toLowerCase();
    if (phrase) phrases.push(phrase);
  }
  return Array.from(new Set(phrases));
}

const YEAR_TERM_RE = /^(19\d{2}|20\d{2})$/;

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

  const searchDocs = slices.map((slice) => buildSearchDocument(slice, options));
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

      const df = docFrequencies.get(term) || 0;
      const idf = Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
      const norm = tf + k1 * (1 - b + b * (doc.length / (avgDocLength || 1)));
      score += (idf * tf * (k1 + 1)) / norm;

      if (NUMERIC_OR_SECTION_RE.test(term)) {
        numericMatchBonus += 0.35;
      }
    }

    if (ownMatchedCount === 0) {
      score = 0;
    } else if (matchedTerms.length > 0) {
      score += numericMatchBonus;

      // Exact entity + year alignment bonus when slice co-locates year and entity/metric terms
      if (queryYears.length > 0 && ownYearMatches > 0 && ownMatchedCount >= 2) {
        score += 0.6 * (ownMatchedCount / queryTerms.length);
      }

      if (quotedPhrases.length > 0) {
        const lowerCombined = `${slice.heading || ""}\n${slice.content || ""}`.toLowerCase();
        for (const phrase of quotedPhrases) {
          if (lowerCombined.includes(phrase)) {
            score += 1.5;
          }
        }
      }

      if (!queryWantsReviews && REVIEW_HEADING_RE.test(slice.heading || "")) {
        score -= 0.4;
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
