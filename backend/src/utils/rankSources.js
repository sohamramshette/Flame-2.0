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

const KNOWN_UNUSABLE_STATES = new Set([
  USABILITY_STATES.UNSUPPORTED_CONTENT,
  USABILITY_STATES.UPSTREAM_FORBIDDEN,
  USABILITY_STATES.UPSTREAM_NOT_FOUND,
  USABILITY_STATES.DNS_FAILURE,
  USABILITY_STATES.RATE_LIMITED,
  USABILITY_STATES.TIMEOUT,
  USABILITY_STATES.NETWORK_FAILURE
]);

function getUsabilityState(usabilityByUrl, normalizedUrl) {
  if (!usabilityByUrl) return USABILITY_STATES.UNKNOWN;
  const entry = usabilityByUrl instanceof Map
    ? usabilityByUrl.get(normalizedUrl)
    : usabilityByUrl[normalizedUrl];
  return entry?.state || USABILITY_STATES.UNKNOWN;
}

function getUsabilityAdjustment(usabilityByUrl, normalizedUrl) {
  const state = getUsabilityState(usabilityByUrl, normalizedUrl);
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
  /\.(gov|edu|int)$|\.ac\.[a-z]{2,}$|(?:^|\.)(?:sec\.gov|ietf\.org|rfc-editor\.org|w3\.org|iana\.org|courtlistener\.com|supremecourt\.gov|justia\.com|law\.cornell\.edu|oyez\.org|peps\.python\.org|docs\.python\.org|aclanthology\.org|nasa\.gov|nobelprize\.org|developer\.mozilla\.org|developers\.cloudflare\.com|wikipedia\.org|go\.dev|golang\.org|ruby-lang\.org|sqlite\.org|postgresql\.org|statcan\.gc\.ca|britannica\.com|thecanadianencyclopedia\.ca|olympics\.com|docs\.aws\.amazon\.com|aws\.amazon\.com|cloud\.google\.com|learn\.microsoft\.com|nodejs\.org|rust-lang\.org|ecma-international\.org|unicode\.org|arxiv\.org|pypi\.org|npmjs\.com)$/i;
const NON_EN_WIKI_HOST_RE = /^(?!en\.)[a-z]{2,3}\.wikipedia\.org$/i;
const PERSONAL_MIRROR_HOST_RE = /\.(?:vercel\.app|wordpress\.com|blogspot\.com|github\.io)$/i;
const PRIMARY_PATH_RE = /\/(?:docs|documentation|api|spec|reference|edgar|archives|recall|advisories?|security|rfc|financials?|investors?|annual-report|releaselog|releases)\b/i;
const IR_SUBDOMAIN_RE = /^(?:ir|investors?|investor)\./i;
const SOCIAL_VIDEO_HOST_RE =
  /(?:^|\.)(?:youtube\.com|youtu\.be|facebook\.com|fb\.com|instagram\.com|threads\.com|threads\.net|tiktok\.com|twitter\.com|x\.com|reddit\.com|quora\.com|pinterest\.com|linkedin\.com)$/i;
const LOW_VALUE_AGGREGATOR_RE =
  /(?:^|\.)(?:unanswered\.io|devnewsletter\.com|versio\.io|noizz\.io|rfp\.wiki|historysnob\.com|humansofhistory\.com|takemeback\.to|worldofhistorycheatsheet\.com|whereig\.com|quadrodemedalhas\.com|thestatuscode\.com|networkutility\.org|kids\.kiddle\.co|vedantu\.com|chegg\.com|coursehero\.com|sporcle\.com|peerspot\.com|capterra\.com|g2\.com|gartner\.com|producthunt\.com|legalclarity\.org|grokipedia\.com|shunhospital\.com|alchetron\.com|handwiki\.org|anygen\.io|natecue\.com|activepieces\.com|buildoto\.com|latestat\.com|upgradedjango\.com|osseva\.io|loopaloo\.com|trivcentral\.com)$/i;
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

function computeAuthorityBonus(candidate, docFreq, queryText = "") {
  let bonus = 0;
  try {
    const parsed = new URL(candidate.url);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();
    if (NON_EN_WIKI_HOST_RE.test(host) && /^[\x20-\x7E]+$/.test(String(queryText))) {
      bonus -= 3.5;
    } else if (PRIMARY_HOST_RE.test(host) || IR_SUBDOMAIN_RE.test(host)) bonus += 1.6;
    if (PRIMARY_PATH_RE.test(path)) bonus += 0.4;
    if (SOCIAL_VIDEO_HOST_RE.test(host)) {
      const qLower = String(queryText).toLowerCase();
      const explicitlyRequested = /\b(?:youtube|reddit|twitter|threads|instagram|facebook|tiktok|quora|linkedin|video)\b/.test(qLower);
      if (!explicitlyRequested) bonus -= 4.5;
    } else if (LOW_VALUE_AGGREGATOR_RE.test(host)) {
      bonus -= 2.5;
    } else if (PERSONAL_MIRROR_HOST_RE.test(host)) {
      bonus -= 0.9;
    } else if (UNTRUSTED_PATH_RE.test(path)) {
      bonus -= 0.5;
    }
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
      roleBonus = Math.min(4.5, roleMatches * 1.4);
      try {
        const pathname = new URL(candidate.url).pathname.toLowerCase();
        if (signals.some((sig) => pathname.includes(sig))) {
          roleBonus += 2.0;
        }
      } catch {}
    } else if (typeof options.role === "string" && options.role.trim()) {
      // General-purpose role matching for arbitrary user roles (e.g. "disaster relief coordinator")
      const roleTokens = Array.from(new Set(tokenizeText(options.role))).filter((t) => t.length > 2);
      let directRoleHits = 0;
      for (const rt of roleTokens) {
        if (doc.freq.has(rt)) directRoleHits += 1;
      }
      if (roleTokens.length > 0) {
        roleBonus = Math.min(4.0, (directRoleHits / roleTokens.length) * 4.5);
      }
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

    const authorityBonus = matchedTerms.length > 0 ? computeAuthorityBonus(candidate, doc.freq, options.query) : 0;
    const usabilityState = getUsabilityState(options.usabilityByUrl, candidate.url);
    const usabilityBonus = USABILITY_ADJUSTMENTS[usabilityState] ?? 0;
    const usabilityTier = usabilityState === USABILITY_STATES.ACCESSIBLE_HTML
      ? 2
      : KNOWN_UNUSABLE_STATES.has(usabilityState)
        ? 0
        : 1;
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
      usabilityTier,
      matchedTerms,
      sourcePosition: candidate.sourcePosition
    };
  });

  scored.sort((a, bItem) => {
    if (bItem.usabilityTier !== a.usabilityTier) {
      return bItem.usabilityTier - a.usabilityTier;
    }
    if (bItem.score !== a.score) {
      return bItem.score - a.score;
    }
    return a.sourcePosition - bItem.sourcePosition;
  });

  return scored;
}
