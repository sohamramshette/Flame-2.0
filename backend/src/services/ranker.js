import { buildSearchDocument, tokenizeText } from "../utils/buildSearchDocument.js";

const DEFAULT_BM25_OPTIONS = {
  k1: 1.5,
  b: 0.75
};

/**
 * Ranks an array of slices against a query using weighted BM25 without mutating inputs.
 * Ties break deterministically by originalPosition ascending.
 */
export function rankSlices(query, slices, options = {}) {
  if (!Array.isArray(slices) || slices.length === 0) {
    return [];
  }

  const k1 = options.k1 ?? DEFAULT_BM25_OPTIONS.k1;
  const b = options.b ?? DEFAULT_BM25_OPTIONS.b;
  const queryTerms = Array.from(new Set(tokenizeText(typeof query === "string" ? query : "")));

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

  const scored = slices.map((slice, originalPosition) => {
    const doc = searchDocs[originalPosition];
    const matchedTerms = [];
    let score = 0;

    for (const term of queryTerms) {
      const tf = doc.frequencies.get(term) || 0;
      if (tf <= 0) continue;

      matchedTerms.push(term);
      const df = docFrequencies.get(term) || 0;
      const idf = Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
      const norm = tf + k1 * (1 - b + b * (doc.length / (avgDocLength || 1)));
      score += (idf * tf * (k1 + 1)) / norm;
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
