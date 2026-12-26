import { searchBenchmarkSource } from "./searchProviders/benchmarkSearchProvider.js";
import { extractDirectUrlCandidates } from "./searchProviders/directUrlProvider.js";
import { searchConfiguredProvider } from "./searchProviders/configuredSearchProvider.js";
import { processPage } from "./pagePipeline.js";
import { rankSources } from "../utils/rankSources.js";
import { emitDiagnostic } from "../utils/diagnostics.js";
import { AppError } from "../utils/errors.js";

const MAX_FIND_RESULTS = 10;
const MAX_FIND_RESPONSE_BYTES = 65536;
const MAX_SOURCE_PREFLIGHT_ATTEMPTS = 4;
const SOURCE_PREFLIGHT_TIMEOUT_MS = 1500;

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
        candidates = await providerFn(query, providerDeps);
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

    const ranked = rankSources(candidates, {
      query,
      role,
      freshness,
      now: deps.now
    });
    let topResults = ranked.slice(0, MAX_FIND_RESULTS).map((entry) => entry.result);
    if (shouldPreflightConfiguredResults) {
      const processPageFn = deps.processPage || processPage;
      let attempts = 0;
      while (topResults.length > 0 && attempts < MAX_SOURCE_PREFLIGHT_ATTEMPTS) {
        const candidate = topResults[0];
        const preflightStartedAt = performance.now();
        try {
          await processPageFn(candidate.url, {
            fetchConfig: { timeoutMs: SOURCE_PREFLIGHT_TIMEOUT_MS },
            diagnostics: { requestId: requestDiagnostics.requestId }
          });
          emitDiagnostic("search.source_preflight", {
            requestId: requestDiagnostics.requestId,
            provider,
            resultCount: 1,
            httpStatusCategory: "2xx",
            errorCategory: "none",
            elapsedMs: Math.round(performance.now() - preflightStartedAt)
          });
          break;
        } catch (error) {
          if (!(error instanceof AppError) || error.code === "PIPELINE_ERROR") {
            throw error;
          }
          const errorCategory = Number.isInteger(error.upstreamStatus)
            ? `upstream_http_${error.upstreamStatus}`
            : (typeof error.code === "string" ? error.code.toLowerCase() : "source_unavailable");
          emitDiagnostic("search.source_preflight", {
            requestId: requestDiagnostics.requestId,
            provider,
            resultCount: 0,
            httpStatusCategory: Number.isInteger(error.upstreamStatus)
              ? `${Math.floor(error.upstreamStatus / 100)}xx`
              : "unknown",
            errorCategory,
            elapsedMs: Math.round(performance.now() - preflightStartedAt),
            sourceRejectionReasons: { fetch_failed: 1 }
          });
          topResults.shift();
          attempts += 1;
        }
      }
    }
    const results = fitResultsWithinByteLimit(topResults);
    const sourceRejectionReasons = {
      ...(providerOutcome?.sourceRejectionReasons || {})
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
