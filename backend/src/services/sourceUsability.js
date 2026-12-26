import { fetchPage, getFetchConfig } from "./fetchPage.js";
import { normalizeCacheUrl } from "./pageCache.js";
import { parsePage } from "./parser.js";
import { extractContent } from "./extractContent.js";
import { AppError } from "../utils/errors.js";

export const USABILITY_STATES = {
  ACCESSIBLE_HTML: "accessible_html",
  UNSUPPORTED_CONTENT: "unsupported_content",
  UPSTREAM_FORBIDDEN: "upstream_forbidden",
  UPSTREAM_NOT_FOUND: "upstream_not_found",
  RATE_LIMITED: "rate_limited",
  DNS_FAILURE: "dns_failure",
  TIMEOUT: "timeout",
  NETWORK_FAILURE: "network_failure",
  UNKNOWN: "unknown"
};

const DEFAULT_CACHE_TTL_MS = 60000;
const DEFAULT_CACHE_MAX_ENTRIES = 200;
const DEFAULT_MAX_CANDIDATES = 8;
const DEFAULT_CONCURRENCY = 3;
const DEFAULT_TIMEOUT_MS = 1800;
const PRIMARY_PREFLIGHT_HOST_RE =
  /(?:^|\.)(?:sec\.gov|law\.cornell\.edu|rfc-editor\.org|ietf\.org|peps\.python\.org|wikipedia\.org|statcan\.gc\.ca|census\.gov|go\.dev|sqlite\.org|postgresql\.org|nobelprize\.org)$/i;

export function classifyUsabilityError(error) {
  if (!error) return USABILITY_STATES.UNKNOWN;
  const code = String(error.code || "").toUpperCase();
  const status = error.upstreamStatus;

  if (code === "UNSUPPORTED_CONTENT_TYPE" || code === "RESPONSE_TOO_LARGE" || code === "NO_READABLE_CONTENT" || code === "EMPTY_PAGE_CONTENT") {
    return USABILITY_STATES.UNSUPPORTED_CONTENT;
  }
  if (code === "DNS_RESOLUTION_FAILED") return USABILITY_STATES.DNS_FAILURE;
  if (code === "UPSTREAM_TIMEOUT") return USABILITY_STATES.TIMEOUT;
  if (status === 401 || status === 403) return USABILITY_STATES.UPSTREAM_FORBIDDEN;
  if (status === 404 || status === 410) return USABILITY_STATES.UPSTREAM_NOT_FOUND;
  if (status === 429 || status === 503) return USABILITY_STATES.RATE_LIMITED;
  if (code === "UPSTREAM_HTTP_ERROR" || code === "NETWORK_ERROR" || code === "TOO_MANY_REDIRECTS") {
    return USABILITY_STATES.NETWORK_FAILURE;
  }
  return USABILITY_STATES.UNKNOWN;
}

export function createUsabilityCache(options = {}) {
  const ttlMs = options.ttlMs ?? DEFAULT_CACHE_TTL_MS;
  const maxEntries = options.maxEntries ?? DEFAULT_CACHE_MAX_ENTRIES;
  const now = options.now ?? (() => Date.now());
  const store = new Map();
  const inFlight = new Map();

  function get(rawUrl) {
    const key = normalizeCacheUrl(rawUrl);
    if (!key || !store.has(key)) return null;
    const entry = store.get(key);
    if (now() - entry.cachedAt >= ttlMs) {
      store.delete(key);
      return null;
    }
    store.delete(key);
    store.set(key, entry);
    return { ...entry.value };
  }

  function set(rawUrl, value) {
    const key = normalizeCacheUrl(rawUrl);
    if (!key || maxEntries <= 0) return;
    if (store.has(key)) {
      store.delete(key);
    } else if (store.size >= maxEntries) {
      const oldest = store.keys().next().value;
      if (oldest !== undefined) store.delete(oldest);
    }
    store.set(key, { value: { ...value }, cachedAt: now() });
  }

  async function getOrProbe(rawUrl, probeFn) {
    const cached = get(rawUrl);
    if (cached) {
      return { ...cached, fromCache: true };
    }
    const key = normalizeCacheUrl(rawUrl);
    if (key && inFlight.has(key)) {
      const shared = await inFlight.get(key);
      return { ...shared, fromCache: true };
    }
    const promise = (async () => {
      const result = await probeFn();
      set(rawUrl, result);
      return result;
    })();
    if (key) inFlight.set(key, promise);
    try {
      const res = await promise;
      return { ...res, fromCache: false };
    } finally {
      if (key) inFlight.delete(key);
    }
  }

  function clear() {
    store.clear();
    inFlight.clear();
  }

  return { get, set, getOrProbe, clear };
}

export const defaultUsabilityCache = createUsabilityCache();

const SOCIAL_LOGIN_HOST_RE =
  /(?:^|\.)(?:facebook\.com|fb\.com|instagram\.com|threads\.com|threads\.net|linkedin\.com|twitter\.com|x\.com)$/i;

export async function probeSingleSource(url, options = {}, deps = {}) {
  const startedAt = performance.now();
  let hostForTimeout = "";
  try { hostForTimeout = new URL(url).hostname; } catch {}
  const baseTimeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timeoutMs = PRIMARY_PREFLIGHT_HOST_RE.test(hostForTimeout)
    ? Math.max(baseTimeoutMs, 4500)
    : baseTimeoutMs;

  try {
    if (deps.processPage) {
      await deps.processPage(url, {
        fetchConfig: { timeoutMs },
        diagnostics: options.diagnostics
      });
    } else {
      const fetchFn = deps.fetchPage || fetchPage;
      const maxBytes = getFetchConfig().maxBytes;
      const fetched = await fetchFn(
        url,
        { timeoutMs, maxBytes, maxRedirects: 3 },
        { ...(deps.fetchDeps || {}), resolveHost: deps.resolveHost }
      );
      if (typeof fetched?.html === "string") {
        // Skip expensive full JSDOM/Readability parsing during preflight for very large HTML (>512 KiB)
        // such as SEC 10-K filings and long RFCs; verify non-empty markup quickly instead.
        if (fetched.html.length > 524288) {
          if (!/<(?:p|table|div|article|main|pre|section)\b/i.test(fetched.html)) {
            throw new AppError("Large HTML response lacks readable markup.", 422, "NO_READABLE_CONTENT");
          }
        } else {
          const parsed = parsePage(fetched.html, fetched.finalUrl || url);
          const extracted = extractContent(parsed);
          let host = "";
          try { host = new URL(fetched.finalUrl || url).hostname; } catch {}
          const wordCount = (extracted.blocks || [])
            .map((b) => String(b.text || "").trim())
            .join(" ")
            .split(/\s+/)
            .filter(Boolean).length;
          if (SOCIAL_LOGIN_HOST_RE.test(host) && wordCount < 45) {
            throw new AppError("Social page returned only a thin login/stub shell.", 422, "NO_READABLE_CONTENT");
          }
          if (/law\.cornell\.edu$/i.test(host) && /^Cases for \d+ U\.S\. \d+/i.test(parsed.title || "")) {
            throw new AppError("Cornell LII returned a disambiguation stub.", 422, "NO_READABLE_CONTENT");
          }
        }
      }
    }
    return {
      state: USABILITY_STATES.ACCESSIBLE_HTML,
      latencyMs: Math.round(performance.now() - startedAt),
      errorCategory: null
    };
  } catch (error) {
    if (!(error instanceof AppError) || error.code === "PIPELINE_ERROR") {
      throw error;
    }
    return {
      state: classifyUsabilityError(error),
      latencyMs: Math.round(performance.now() - startedAt),
      errorCategory: Number.isInteger(error.upstreamStatus)
        ? `upstream_http_${error.upstreamStatus}`
        : String(error.code || "source_unavailable").toLowerCase()
    };
  }
}

/**
 * Evaluates usability of up to maxCandidates with bounded concurrency and short-lived caching.
 */
export async function evaluateCandidateUsability(candidates, options = {}, deps = {}) {
  const maxCandidates = options.maxCandidates ?? (Number(process.env.FIND_PREFLIGHT_MAX_CANDIDATES) || DEFAULT_MAX_CANDIDATES);
  const concurrency = Math.max(1, options.concurrency ?? (Number(process.env.FIND_PREFLIGHT_CONCURRENCY) || DEFAULT_CONCURRENCY));
  const timeoutMs = options.timeoutMs ?? (Number(process.env.FIND_PREFLIGHT_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS);
  const cache = deps.usabilityCache || defaultUsabilityCache;

  const targets = candidates.slice(0, maxCandidates);
  const results = new Map();
  let index = 0;

  async function worker() {
    while (index < targets.length) {
      const current = targets[index];
      index += 1;
      const key = normalizeCacheUrl(current.url);
      if (!key || results.has(key)) continue;

      const outcome = await cache.getOrProbe(key, () =>
        probeSingleSource(current.url, { timeoutMs, diagnostics: options.diagnostics }, deps)
      );
      results.set(key, outcome);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, targets.length) }, () => worker());
  await Promise.all(workers);

  return results;
}
