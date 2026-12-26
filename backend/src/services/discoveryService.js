import { searchBenchmarkSource } from "./searchProviders/benchmarkSearchProvider.js";
import { extractDirectUrlCandidates } from "./searchProviders/directUrlProvider.js";
import { searchConfiguredProvider } from "./searchProviders/configuredSearchProvider.js";
import { searchWikipedia } from "./searchProviders/wikipediaSearchProvider.js";
import { searchPrimaryCitations } from "./searchProviders/primaryCitationProvider.js";
import { evaluateCandidateUsability, USABILITY_STATES } from "./sourceUsability.js";
import { rankSources } from "../utils/rankSources.js";
import { emitDiagnostic } from "../utils/diagnostics.js";
import { AppError } from "../utils/errors.js";

const MAX_FIND_RESULTS = 10;
const MAX_FIND_RESPONSE_BYTES = 65536;

const ROLE_SEARCH_HINTS = {
  finance: "pricing billing",
  engineering: "documentation limits",
  security: "security"
};

function enrichQueryForRole(query, role) {
  if (typeof role !== "string" || !role.trim()) return query;
  const r = role.trim().toLowerCase();
  const key = /fin|bill|pric/.test(r) ? "finance" : /eng|dev|tech/.test(r) ? "engineering" : /sec|auth|priv/.test(r) ? "security" : null;
  if (!key) return query;
  const hint = ROLE_SEARCH_HINTS[key];
  const qLower = query.toLowerCase();
  if (hint.split(" ").some((w) => qLower.includes(w))) return query;
  return `${query} ${hint}`;
}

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
  const startedAt = performance.now();
  const requestDiagnostics = { ...(deps.diagnostics || {}) };
  let providerOutcome = null;
  let provider = "unconfigured";
  let candidates = [];
  let shouldPreflightConfiguredResults = false;

  requestDiagnostics.onProviderOutcome = (outcome) => {
    providerOutcome = outcome;
  };
  const providerDeps = { ...deps, diagnostics: requestDiagnostics };

  try {
    if (source?.search_url) {
      provider = "benchmark_search";
      const benchmarkFn = deps.searchBenchmarkSource || searchBenchmarkSource;
      candidates = await benchmarkFn(source.search_url, query, providerDeps);
    } else {
      const directFn = deps.extractDirectUrlCandidates || extractDirectUrlCandidates;
      const directCandidates = await directFn(query, providerDeps);
      if (directCandidates.length > 0) {
        provider = "direct_url";
        candidates = directCandidates;
      } else {
        provider = (process.env.SEARCH_PROVIDER || "").trim().toLowerCase() || "unconfigured";
        const providerFn = deps.searchConfiguredProvider || searchConfiguredProvider;
        const shouldAugment =
          provider === "tavily" &&
          (!deps.searchConfiguredProvider || typeof deps.searchWikipedia === "function");
        if (shouldAugment) {
          const wikiFn = deps.searchWikipedia || searchWikipedia;
          const citeFn = deps.searchPrimaryCitations || searchPrimaryCitations;
          const tavilyQuery = enrichQueryForRole(query, role);
          const [primarySettled, wikiSettled, citeSettled] = await Promise.allSettled([
            providerFn(tavilyQuery, providerDeps),
            wikiFn(query, { timeoutMs: 2500 }),
            citeFn(query, { timeoutMs: 2800 })
          ]);
          if (primarySettled.status === "rejected") {
            throw primarySettled.reason;
          }
          const primaryList = Array.isArray(primarySettled.value) ? primarySettled.value : [];
          const wikiList =
            wikiSettled.status === "fulfilled" && Array.isArray(wikiSettled.value)
              ? wikiSettled.value
              : [];
          const citeList =
            citeSettled.status === "fulfilled" && Array.isArray(citeSettled.value)
              ? citeSettled.value
              : [];
          candidates = [...citeList, ...primaryList, ...wikiList];
        } else {
          candidates = await providerFn(query, providerDeps);
        }
        shouldPreflightConfiguredResults = true;
      }
    }

    if (!Array.isArray(candidates)) {
      candidates = [];
      providerOutcome = {
        ...(providerOutcome || {}),
        errorCategory: "malformed_response",
        sourceRejectionReasons: {}
      };
    }

    const initialRanked = rankSources(candidates, {
      query,
      role,
      freshness,
      now: deps.now
    });
    let ranked = initialRanked;
    const preflightRejections = {};

    if (shouldPreflightConfiguredResults && initialRanked.length > 0) {
      const topCandidates = initialRanked.slice(0, MAX_FIND_RESULTS).map((entry) => entry.result);
      const usabilityByUrl = await evaluateCandidateUsability(
        topCandidates,
        {
          ...(deps.preflightOptions || {}),
          diagnostics: { requestId: requestDiagnostics.requestId }
        },
        deps
      );

      let accessibleCount = 0;
      for (const outcome of usabilityByUrl.values()) {
        if (outcome.state === USABILITY_STATES.ACCESSIBLE_HTML) {
          accessibleCount += 1;
        } else {
          preflightRejections[outcome.state] = (preflightRejections[outcome.state] || 0) + 1;
        }
      }

      emitDiagnostic("search.source_preflight", {
        requestId: requestDiagnostics.requestId,
        provider,
        resultCount: accessibleCount,
        httpStatusCategory: accessibleCount > 0 ? "2xx" : "unknown",
        errorCategory: accessibleCount > 0 ? "none" : "source_unavailable",
        elapsedMs: Math.round(performance.now() - startedAt),
        sourceRejectionReasons: preflightRejections
      });

      ranked = rankSources(candidates, {
        query,
        role,
        freshness,
        now: deps.now,
        usabilityByUrl
      });
    }

    const topResults = ranked.slice(0, MAX_FIND_RESULTS).map((entry) => entry.result);
    const results = fitResultsWithinByteLimit(topResults);
    const sourceRejectionReasons = {
      ...(providerOutcome?.sourceRejectionReasons || {}),
      ...preflightRejections
    };
    const deduplicated = Math.max(0, candidates.length - ranked.length);
    if (deduplicated > 0) {
      sourceRejectionReasons.duplicate_url =
        (sourceRejectionReasons.duplicate_url || 0) + deduplicated;
    }

    emitDiagnostic("search.discovery", {
      requestId: requestDiagnostics.requestId,
      queryLength: query.length,
      provider,
      resultCount: results.length,
      httpStatusCategory: providerOutcome?.httpStatusCategory || "not_applicable",
      errorCategory: providerOutcome?.errorCategory || "none",
      elapsedMs: Math.round(performance.now() - startedAt),
      sourceRejectionReasons
    });
    if (typeof deps.diagnostics?.onTrace === "function") {
      deps.diagnostics.onTrace({
        provider,
        candidateCount: candidates.length,
        selectedUrls: results.map((r) => r.url),
        rankingPositions: results.map((r, index) => ({ url: r.url, position: index + 1 })),
        rejectionReasons: sourceRejectionReasons,
        errorCategory: providerOutcome?.errorCategory && providerOutcome.errorCategory !== "none"
          ? providerOutcome.errorCategory
          : null
      });
    }
    return results;
  } catch (error) {
    const errorCategory =
      providerOutcome?.errorCategory ||
      error?.diagnosticCategory ||
      (typeof error?.code === "string" ? error.code.toLowerCase() : "discovery_error");
    emitDiagnostic("search.discovery", {
      requestId: requestDiagnostics.requestId,
      queryLength: query.length,
      provider,
      resultCount: 0,
      httpStatusCategory: providerOutcome?.httpStatusCategory || "unknown",
      errorCategory,
      elapsedMs: Math.round(performance.now() - startedAt),
      sourceRejectionReasons: providerOutcome?.sourceRejectionReasons || {}
    });
    if (typeof deps.diagnostics?.onTrace === "function") {
      deps.diagnostics.onTrace({
        provider,
        candidateCount: candidates.length,
        selectedUrls: [],
        rankingPositions: [],
        rejectionReasons: providerOutcome?.sourceRejectionReasons || {},
        errorCategory
      });
    }
    throw error;
  }
}
