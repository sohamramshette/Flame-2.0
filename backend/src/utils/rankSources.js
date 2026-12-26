import { tokenizeText } from "./buildSearchDocument.js";
import { normalizeCacheUrl } from "../services/pageCache.js";
import { parseStrictDate } from "../services/searchProviders/benchmarkSearchProvider.js";
import { USABILITY_STATES } from "../services/sourceUsability.js";

const USABILITY_ADJUSTMENTS = {
  [USABILITY_STATES.ACCESSIBLE_HTML]: 2.5,
  [USABILITY_STATES.UNKNOWN]: 0,
  [USABILITY_STATES.RATE_LIMITED]: -2.0,
  [USABILITY_STATES.TIMEOUT]: -2.0,
  [USABILITY_STATES.NETWORK_FAILURE]: -2.0,
  [USABILITY_STATES.UPSTREAM_FORBIDDEN]: -4.0,
  [USABILITY_STATES.UPSTREAM_NOT_FOUND]: -4.0,
  [USABILITY_STATES.DNS_FAILURE]: -4.0,
  [USABILITY_STATES.UNSUPPORTED_CONTENT]: -5.0
};

function getUsabilityAdjustment(usabilityByUrl, normalizedUrl) {
  if (!usabilityByUrl) return 0;
  const entry = usabilityByUrl instanceof Map
    ? usabilityByUrl.get(normalizedUrl)
    : usabilityByUrl[normalizedUrl];
  const state = entry?.state || USABILITY_STATES.UNKNOWN;
  return USABILITY_ADJUSTMENTS[state] ?? 0;
}

const DEFAULT_SOURCE_WEIGHTS = {
  titleWeight: 4,
  snippetWeight: 3,
  urlPathWeight: 1.5
};

const ROLE_SIGNAL_TERMS = {
  engineering: ["docs", "documentation", "api", "reference", "config", "configuration", "limits", "runtime", "sdk", "specification", "guide", "developer"],
  finance: ["pricing", "billing", "investors", "10-k", "revenue", "balance", "plan", "cost", "fee", "financial", "paid"],
  security: ["security", "privacy", "isolation", "vulnerability", "cve", "advisory", "authentication", "encryption", "tls"],
  legal: ["legal", "terms", "policy", "court", "opinion", "statute", "regulation", "liability", "compliance", "act"]
};

function resolveRoleCategory(role) {
  if (typeof role !== "string" || !role.trim()) return null;
  const r = role.trim().toLowerCase();
  if (/eng|dev|tech|software/.test(r)) return "engineering";
  if (/fin|bill|account|pric/.test(r)) return "finance";
  if (/sec|auth|priv/.test(r)) return "security";
  if (/legal|comply|compliance|reg/.test(r)) return "legal";
  return null;
}

function extractUrlPathText(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.hostname} ${parsed.pathname.replace(/[/_-]+/g, " ")} ${parsed.search}`;
  } catch {
    return rawUrl;
  }
}

function addFieldTokens(freqMap, text, weight) {
  if (!text || weight <= 0) return 0;
  const tokens = tokenizeText(text);
  for (const t of tokens) {
    freqMap.set(t, (freqMap.get(t) || 0) + weight);
  }
  return tokens.length * weight;
}

const PRIMARY_HOST_RE =
  /\.(gov|edu|int)$|\.ac\.[a-z]{2,}$|(?:^|\.)(?:sec\.gov|ietf\.org|rfc-editor\.org|w3\.org|iana\.org|courtlistener\.com|supremecourt\.gov)$/i;
const PRIMARY_PATH_RE = /\/(?:docs|documentation|api|spec|reference|edgar|archives|recall|advisories?|security|rfc)\b/i;
const UNTRUSTED_PATH_RE = /\/(?:reviews?|comments?|forum|forums|discuss|community|threads?)\b/i;
const MEASUREMENT_TERMS = [
  "benchmark",
  "measured",
  "measurement",
  "latency",
  "p95",
  "p99",
  "throughput",
  "methodology",
  "reproducible",
  "experiment"
];
const LISTICLE_TITLE_RE = /^\s*(?:top\s+\d+|\d+\s+best\b|best\s+\d+\b|list\s+of\b)/i;

function computeTrustScore(candidate, matchedCount) {
  let trust = 0.5;
  if (candidate.isBenchmarkSource) trust += 0.15;

  try {
    const parsed = new URL(candidate.url);
    if (parsed.protocol === "https:") trust += 0.1;
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();
    if (PRIMARY_HOST_RE.test(host) || PRIMARY_PATH_RE.test(path)) {
      trust += 0.1;
    } else if (UNTRUSTED_PATH_RE.test(path)) {
      trust -= 0.1;
    }
  } catch {
    // Keep base trust
  }

  if (candidate.date) trust += 0.05;
  if (matchedCount > 0) trust += 0.05;

  return Math.min(0.95, Math.max(0.1, Number(trust.toFixed(2))));
}

function computeAuthorityBonus(candidate, docFreq) {
  let bonus = 0;
  try {
    const parsed = new URL(candidate.url);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();
    if (PRIMARY_HOST_RE.test(host)) bonus += 0.5;
    if (PRIMARY_PATH_RE.test(path)) bonus += 0.25;
    if (UNTRUSTED_PATH_RE.test(path)) bonus -= 0.35;
  } catch {
    // No URL bonus
  }

  if (MEASUREMENT_TERMS.some((term) => docFreq.has(term))) {
    bonus += 0.45;
  }
  if (LISTICLE_TITLE_RE.test(candidate.title || "")) {
    bonus -= 0.3;
  }
  return bonus;
}

function buildWhyExplanation(candidate, matchedTerms, roleCategory, freshnessStatus) {
  const parts = [];
  if (candidate.isBenchmarkSource) {
    parts.push("Benchmark search result");
  } else if (candidate.isDirectUrl) {
    parts.push("Direct public URL from query");
  } else {
    parts.push("Discovered web source");
  }

  if (matchedTerms.length > 0) {
    parts.push(`matching ${matchedTerms.slice(0, 4).join(", ")}`);
  }
  if (roleCategory) {
    parts.push(`for ${roleCategory}`);
  }
  if (freshnessStatus === "recent" && candidate.date) {
    parts.push(`(published ${candidate.date})`);
  }

  const text = `${parts.join(" ")}.`;
  return text.length <= 300 ? text : `${text.slice(0, 297)}...`;
}

/**
 * Deduplicates and ranks source candidates deterministically using source-level
 * BM25, query-term overlap, role signals, and freshness constraints.
 */
export function rankSources(candidates, options = {}) {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return [];
  }

  const now = options.now ?? (() => Date.now());
  const k1 = options.k1 ?? 1.5;
  const b = options.b ?? 0.75;
  const weights = { ...DEFAULT_SOURCE_WEIGHTS, ...options.weights };
  const roleCategory = resolveRoleCategory(options.role);
  const maxAgeDays = options.freshness?.max_age_days ?? null;

  // Deduplicate by normalized URL, preserving first-seen sourcePosition
  const seen = new Set();
  const unique = [];
  for (let i = 0; i < candidates.length; i += 1) {
    const c = candidates[i];
    const url = normalizeCacheUrl(c?.url || "");
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const validDate = parseStrictDate(c.date);
    unique.push({
      ...c,
      url,
      title: String(c.title || url).trim(),
      snippet: String(c.snippet || "").trim(),
      date: validDate,
      sourcePosition: c.sourcePosition ?? i
    });
  }

  const queryTerms = Array.from(new Set(tokenizeText(options.query || "")));
  const docs = unique.map((c) => {
    const freq = new Map();
    let len = 0;
    len += addFieldTokens(freq, c.title, weights.titleWeight);
    len += addFieldTokens(freq, c.snippet, weights.snippetWeight);
    len += addFieldTokens(freq, extractUrlPathText(c.url), weights.urlPathWeight);
    return { freq, len };
  });

  const N = docs.length;
  const avgLen = docs.reduce((s, d) => s + d.len, 0) / (N || 1);
  const dfMap = new Map();
  for (const term of queryTerms) {
    let df = 0;
    for (const d of docs) {
      if (d.freq.has(term)) df += 1;
    }
    dfMap.set(term, df);
  }

  const scored = unique.map((candidate, idx) => {
    const doc = docs[idx];
    const matchedTerms = [];
    let bm25 = 0;

    for (const term of queryTerms) {
      const tf = doc.freq.get(term) || 0;
      if (tf <= 0) continue;
      matchedTerms.push(term);
      const df = dfMap.get(term) || 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      const denom = tf + k1 * (1 - b + b * (doc.len / (avgLen || 1)));
      bm25 += (idf * tf * (k1 + 1)) / denom;
    }

    const overlapBonus = queryTerms.length > 0 ? (matchedTerms.length / queryTerms.length) * 1.5 : 0;

    let roleBonus = 0;
    if (roleCategory) {
      const signals = ROLE_SIGNAL_TERMS[roleCategory] || [];
      let roleMatches = 0;
      for (const sig of signals) {
        if (doc.freq.has(sig)) roleMatches += 1;
      }
      roleBonus = Math.min(2.0, roleMatches * 0.6);
    }

    let freshnessBonus = 0;
    let freshnessStatus = "undated";
    if (maxAgeDays !== null && candidate.date) {
      const publishedMs = Date.parse(`${candidate.date}T00:00:00Z`);
      const ageDays = (now() - publishedMs) / 86400000;
      if (ageDays >= 0 && ageDays <= maxAgeDays) {
        freshnessBonus = 2.0;
        freshnessStatus = "recent";
      } else if (ageDays > maxAgeDays) {
        freshnessBonus = -1.5;
        freshnessStatus = "stale";
      }
    }

    const authorityBonus = matchedTerms.length > 0 ? computeAuthorityBonus(candidate, doc.freq) : 0;
    const usabilityBonus = getUsabilityAdjustment(options.usabilityByUrl, candidate.url);
    const totalScore = bm25 + overlapBonus + roleBonus + freshnessBonus + authorityBonus + usabilityBonus;
    const trust = computeTrustScore(candidate, matchedTerms.length);
    const why = buildWhyExplanation(candidate, matchedTerms, roleCategory, freshnessStatus);

    return {
      result: {
        url: candidate.url,
        title: candidate.title.slice(0, 200),
        date: candidate.date,
        trust,
        why
      },
      score: totalScore,
      matchedTerms,
      sourcePosition: candidate.sourcePosition
    };
  });

  scored.sort((a, bItem) => {
    if (bItem.score !== a.score) {
      return bItem.score - a.score;
    }
    return a.sourcePosition - bItem.sourcePosition;
  });

  return scored;
}
