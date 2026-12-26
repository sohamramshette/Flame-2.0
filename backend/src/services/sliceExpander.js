import crypto from "node:crypto";
import { tokenizeText } from "../utils/buildSearchDocument.js";
import { countTokens } from "./tokenizer.js";
import { normalizeCacheUrl } from "./pageCache.js";

const STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "of", "in", "on", "at", "to", "for", "with",
  "by", "from", "as", "is", "was", "are", "were", "be", "been", "what", "which",
  "who", "whom", "whose", "when", "where", "why", "how", "per", "vs", "versus"
]);

const DEFAULT_EXPANSION_OPTIONS = {
  maxPositionDistance: 2,
  maxMergedTokens: 1200,
  maxMergedChars: 8000,
  maxComponents: 3
};

const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;
const DEFAULT_CACHE_MAX_ENTRIES = 500;

export function createExpandedSliceCache({
  ttlMs = DEFAULT_CACHE_TTL_MS,
  maxEntries = DEFAULT_CACHE_MAX_ENTRIES
} = {}) {
  const store = new Map();

  function keyFor(url, sliceId) {
    return `${normalizeCacheUrl(url) || url}|${sliceId}`;
  }

  function set(url, slice) {
    if (!url || !slice?.sliceId) return;
    const key = keyFor(url, slice.sliceId);
    if (store.has(key)) store.delete(key);
    store.set(key, {
      slice: { ...slice },
      expiresAt: Date.now() + ttlMs
    });
    while (store.size > maxEntries) {
      const oldestKey = store.keys().next().value;
      store.delete(oldestKey);
    }
  }

  function get(url, sliceId) {
    if (!url || !sliceId) return null;
    const key = keyFor(url, sliceId);
    const entry = store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      store.delete(key);
      return null;
    }
    store.delete(key);
    store.set(key, entry);
    return { ...entry.slice };
  }

  function clear() {
    store.clear();
  }

  return { get, set, clear };
}

export const defaultExpandedSliceCache = createExpandedSliceCache();

function getMeaningfulQueryTerms(query) {
  return Array.from(new Set(tokenizeText(query || ""))).filter(
    (t) => t.length > 1 && !STOPWORDS.has(t)
  );
}

function getSliceTermSet(slice, pageTitle = "") {
  const text = `${pageTitle} ${slice.heading || ""} ${(slice.headingPath || []).join(" ")} ${slice.content || ""}`;
  return new Set(tokenizeText(text));
}

function getOwnSliceTermSet(slice) {
  const text = `${slice.heading || ""} ${(slice.headingPath || []).join(" ")} ${slice.content || ""}`;
  return new Set(tokenizeText(text));
}

function buildMergedContent(orderedSlices) {
  const seenParagraphs = new Set();
  const sections = [];

  for (const s of orderedSlices) {
    const rawContent = String(s.content || "").trim();
    if (!rawContent) continue;
    const paragraphs = rawContent.split(/\n{2,}/);
    const kept = [];
    for (const p of paragraphs) {
      const norm = p.trim();
      if (!norm) continue;
      const key = norm.toLowerCase();
      if (seenParagraphs.has(key)) continue;
      seenParagraphs.add(key);
      kept.push(norm);
    }
    if (kept.length === 0) continue;

    const heading = String(s.heading || "").trim();
    const body = kept.join("\n\n");
    if (heading && !body.toLowerCase().startsWith(heading.toLowerCase())) {
      sections.push(`${heading}\n${body}`);
    } else {
      sections.push(body);
    }
  }

  return sections.join("\n\n");
}

function createExpandedSliceId(sourceUrl, componentIds) {
  const normUrl = normalizeCacheUrl(sourceUrl) || sourceUrl || "";
  const digest = crypto
    .createHash("sha256")
    .update(`${normUrl}|expanded|${componentIds.join("+")}`)
    .digest("hex")
    .slice(0, 12);
  return `slice-${digest}`;
}

/**
 * Expands the top-ranked anchor slice with nearby complementary sections when
 * the anchor alone leaves meaningful query terms uncovered and a neighbor within
 * maxPositionDistance contributes marginal query-term coverage within budget.
 */
export function expandRankedSlices(query, rankedEntries, allSlices, options = {}) {
  if (!Array.isArray(rankedEntries) || rankedEntries.length <= 1) {
    return rankedEntries;
  }

  const opts = { ...DEFAULT_EXPANSION_OPTIONS, ...options };
  const queryTerms = getMeaningfulQueryTerms(query);
  if (queryTerms.length < 2) {
    return rankedEntries;
  }

  const anchorEntry = rankedEntries[0];
  if (!anchorEntry || anchorEntry.score <= 0) {
    return rankedEntries;
  }

  const anchorSlice = anchorEntry.slice;
  const anchorTerms = getOwnSliceTermSet(anchorSlice);
  let uncovered = queryTerms.filter((t) => !anchorTerms.has(t));
  if (uncovered.length === 0) {
    return rankedEntries;
  }

  const anchorPos = anchorSlice.position ?? anchorEntry.originalPosition;
  const candidates = [];

  for (const entry of rankedEntries.slice(1)) {
    const neighbor = entry.slice;
    const neighborPos = neighbor.position ?? entry.originalPosition;
    const distance = Math.abs(neighborPos - anchorPos);
    if (distance === 0 || distance > opts.maxPositionDistance) continue;

    const neighborTerms = getOwnSliceTermSet(neighbor);
    const marginalHits = uncovered.filter((t) => neighborTerms.has(t));
    if (marginalHits.length === 0) continue;

    candidates.push({
      entry,
      distance,
      marginalCount: marginalHits.length,
      marginalHits
    });
  }

  if (candidates.length === 0) {
    return rankedEntries;
  }

  // Prefer more marginal uncovered terms, then closer proximity, then higher base score
  candidates.sort((a, b) => {
    if (b.marginalCount !== a.marginalCount) return b.marginalCount - a.marginalCount;
    if (a.distance !== b.distance) return a.distance - b.distance;
    return b.entry.score - a.entry.score;
  });

  const selected = [anchorSlice];
  const coveredSet = new Set(queryTerms.filter((t) => anchorTerms.has(t)));

  for (const cand of candidates) {
    if (selected.length >= opts.maxComponents) break;
    const neighbor = cand.entry.slice;
    const neighborTerms = getSliceTermSet(neighbor, options.pageTitle || "");
    const stillUncovered = queryTerms.filter((t) => !coveredSet.has(t));
    const newHits = stillUncovered.filter((t) => neighborTerms.has(t));
    if (newHits.length === 0) continue;

    const trialSlices = [...selected, neighbor].sort(
      (a, b) => (a.position ?? 0) - (b.position ?? 0)
    );
    const trialContent = buildMergedContent(trialSlices);
    if (
      !trialContent ||
      trialContent.length > opts.maxMergedChars ||
      countTokens(trialContent) > opts.maxMergedTokens
    ) {
      continue;
    }

    selected.push(neighbor);
    for (const t of newHits) coveredSet.add(t);
  }

  if (selected.length <= 1) {
    return rankedEntries;
  }

  const orderedComponents = [...selected].sort(
    (a, b) => (a.position ?? 0) - (b.position ?? 0)
  );
  const mergedContent = buildMergedContent(orderedComponents);
  if (!mergedContent) {
    return rankedEntries;
  }

  const componentIds = orderedComponents.map((s) => s.sliceId);
  const mergedSliceId = createExpandedSliceId(
    options.sourceUrl || anchorSlice.sourceUrl || "",
    componentIds
  );

  const mergedSlice = {
    ...anchorSlice,
    sliceId: mergedSliceId,
    type: orderedComponents.some((s) => s.type === "table") ? "table" : anchorSlice.type,
    heading: orderedComponents
      .map((s) => String(s.heading || "").trim())
      .filter(Boolean)
      .filter((v, idx, arr) => arr.indexOf(v) === idx)
      .slice(0, 2)
      .join(" / ") || anchorSlice.heading,
    content: mergedContent,
    charCount: mergedContent.length,
    wordCount: mergedContent.split(/\s+/).filter(Boolean).length,
    mergedFrom: componentIds
  };

  const cache = options.expandedSliceCache || defaultExpandedSliceCache;
  if (cache && (options.sourceUrl || anchorSlice.sourceUrl)) {
    cache.set(options.sourceUrl || anchorSlice.sourceUrl, mergedSlice);
  }

  const mergedSet = new Set(componentIds);
  const remaining = rankedEntries.filter((e) => !mergedSet.has(e.slice.sliceId));

  return [
    {
      ...anchorEntry,
      slice: mergedSlice,
      matchedTerms: Array.from(coveredSet)
    },
    ...remaining
  ];
}
