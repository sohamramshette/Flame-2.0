// Conservative stop words: excludes legal/logical/modal terms (not, no, shall, may, must, all, any, etc.)
const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "been", "being", "by", "for",
  "from", "had", "has", "have", "he", "her", "hers", "him", "his", "how",
  "i", "in", "into", "is", "it", "its", "me", "my", "of", "on", "or", "our",
  "she", "that", "the", "their", "them", "they", "this", "those", "these",
  "to", "was", "we", "were", "what", "when", "where", "which", "who", "whom",
  "why", "with", "you", "your"
]);

const COMPOUND_TOKEN_RE = /[\p{L}\p{N}]+(?:[._/-][\p{L}\p{N}]+)*/gu;
const SIMPLE_TOKEN_RE = /[\p{L}\p{N}]+/gu;

export const DEFAULT_FIELD_WEIGHTS = {
  pageTitleWeight: 1,
  headingWeight: 3,
  headingPathWeight: 2,
  bodyWeight: 1,
  tableHeaderWeight: 2,
  codeIdentifierWeight: 1.5
};

/**
 * Normalizes and tokenizes text while preserving compound technical identifiers
 * (e.g., v2.4.1, CVE-2025-12345, model-X100, 2025-01-15) and their sub-parts.
 */
export function tokenizeText(text) {
  if (typeof text !== "string" || !text) {
    return [];
  }

  const normalized = text.normalize("NFKC").toLowerCase();
  const matches = normalized.match(COMPOUND_TOKEN_RE) || [];
  const tokens = [];

  for (const raw of matches) {
    if (/[._/-]/.test(raw)) {
      tokens.push(raw);
      const parts = raw.match(SIMPLE_TOKEN_RE) || [];
      for (const part of parts) {
        if (!STOP_WORDS.has(part)) {
          tokens.push(part);
        }
      }
    } else if (!STOP_WORDS.has(raw)) {
      tokens.push(raw);
    }
  }

  return tokens;
}

function addWeightedTerms(freqMap, text, weight) {
  if (!text || weight <= 0) return 0;
  const tokens = tokenizeText(text);
  for (const token of tokens) {
    freqMap.set(token, (freqMap.get(token) || 0) + weight);
  }
  return tokens.length * weight;
}

function extractTableHeadersText(slice) {
  if (!Array.isArray(slice?.blocks)) return "";
  const parts = [];
  for (const block of slice.blocks) {
    if (block?.type === "table") {
      if (block.caption) parts.push(block.caption);
      if (Array.isArray(block.headers)) parts.push(block.headers.join(" "));
      if (Array.isArray(block.rowHeaders)) parts.push(block.rowHeaders.join(" "));
    }
  }
  return parts.join(" ");
}

function extractCodeMetadataText(slice) {
  if (!Array.isArray(slice?.blocks)) return "";
  const parts = [];
  for (const block of slice.blocks) {
    if (block?.type === "code" && block.language) {
      parts.push(block.language);
    }
  }
  return parts.join(" ");
}

/**
 * Builds a weighted term-frequency representation for a slice without mutating
 * or duplicating its readable content.
 */
export function buildSearchDocument(slice, options = {}) {
  const weights = { ...DEFAULT_FIELD_WEIGHTS, ...options.weights };
  const pageTitle = options.pageTitle || "";
  const frequencies = new Map();
  let length = 0;

  length += addWeightedTerms(frequencies, pageTitle, weights.pageTitleWeight);
  length += addWeightedTerms(frequencies, slice?.heading || "", weights.headingWeight);
  length += addWeightedTerms(
    frequencies,
    Array.isArray(slice?.headingPath) ? slice.headingPath.join(" ") : "",
    weights.headingPathWeight
  );
  length += addWeightedTerms(frequencies, slice?.content || "", weights.bodyWeight);
  length += addWeightedTerms(frequencies, extractTableHeadersText(slice), weights.tableHeaderWeight);
  length += addWeightedTerms(frequencies, extractCodeMetadataText(slice), weights.codeIdentifierWeight);

  return {
    frequencies,
    length
  };
}
