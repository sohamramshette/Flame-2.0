import { searchBenchmarkSource } from "./searchProviders/benchmarkSearchProvider.js";
import { extractDirectUrlCandidates } from "./searchProviders/directUrlProvider.js";
import { searchConfiguredProvider } from "./searchProviders/configuredSearchProvider.js";
import { rankSources } from "../utils/rankSources.js";

const MAX_FIND_RESULTS = 10;
const MAX_FIND_RESPONSE_BYTES = 65536;

function fitResultsWithinByteLimit(results) {
  const fitted = results.map((r) => ({ ...r }));

  if (Buffer.byteLength(JSON.stringify({ results: fitted }), "utf8") <= MAX_FIND_RESPONSE_BYTES) {
    return fitted;
  }

  // Step 1: shorten why fields
  for (const r of fitted) {
    if (r.why.length > 80) {
      r.why = `${r.why.slice(0, 77)}...`;
    }
  }

  // Step 2: remove lowest-ranked results until under 64 KiB
  while (
    fitted.length > 0 &&
    Buffer.byteLength(JSON.stringify({ results: fitted }), "utf8") > MAX_FIND_RESPONSE_BYTES
  ) {
    fitted.pop();
  }

  return fitted;
}

/**
 * Orchestrates source discovery in priority order:
 * A) Benchmark-supplied source.search_url (no silent fallback on failure)
 * B) Direct public HTTP(S) URLs in query
 * C) Optional configured general search provider
 */
export async function discoverSources(request, deps = {}) {
  const { query, role = null, freshness = null, source = null } = request;
  let candidates = [];

  if (source?.search_url) {
    const benchmarkFn = deps.searchBenchmarkSource || searchBenchmarkSource;
    candidates = await benchmarkFn(source.search_url, query, deps);
  } else {
    const directFn = deps.extractDirectUrlCandidates || extractDirectUrlCandidates;
    const directCandidates = await directFn(query, deps);
    if (directCandidates.length > 0) {
      candidates = directCandidates;
    } else {
      const providerFn = deps.searchConfiguredProvider || searchConfiguredProvider;
      candidates = await providerFn(query, deps);
    }
  }

  if (!Array.isArray(candidates) || candidates.length === 0) {
    return [];
  }

  const ranked = rankSources(candidates, {
    query,
    role,
    freshness,
    now: deps.now
  });

  const topResults = ranked.slice(0, MAX_FIND_RESULTS).map((entry) => entry.result);
  return fitResultsWithinByteLimit(topResults);
}
