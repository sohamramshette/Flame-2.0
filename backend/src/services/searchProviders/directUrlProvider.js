import { validateUrl } from "../../utils/validateUrl.js";
import { normalizeCacheUrl } from "../pageCache.js";

const URL_IN_QUERY_RE = /https?:\/\/[^\s<>"')]+/gi;

/**
 * Extracts and SSRF-validates any direct HTTP/HTTPS URLs present in the user query.
 */
export async function extractDirectUrlCandidates(query, deps = {}) {
  if (typeof query !== "string" || !query.trim()) {
    return [];
  }

  const matches = query.match(URL_IN_QUERY_RE) || [];
  if (matches.length === 0) {
    return [];
  }

  const validateFn = deps.validateUrl || validateUrl;
  const seen = new Set();
  const candidates = [];

  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;!?]+$/, "");
    const { url } = await validateFn(cleaned, deps.resolveHost);
    const normalized = normalizeCacheUrl(url.href);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);

    candidates.push({
      url: normalized,
      title: `${url.hostname}${url.pathname === "/" ? "" : url.pathname}`,
      snippet: query,
      date: null,
      isDirectUrl: true,
      isBenchmarkSource: false,
      sourcePosition: candidates.length
    });
  }

  return candidates;
}
