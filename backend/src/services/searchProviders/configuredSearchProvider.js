import https from "node:https";
import { emitDiagnostic } from "../../utils/diagnostics.js";
import { normalizeCacheUrl } from "../pageCache.js";
import { parseStrictDate } from "./benchmarkSearchProvider.js";

const SUPPORTED_PROVIDERS = new Set(["tavily"]);
const MAX_PROVIDER_RESPONSE_BYTES = 1024 * 1024;

/**
 * Returns the configuration status of the optional general web search provider
 * without exposing credential values.
 */
export function getSearchProviderStatus(deps = {}) {
  const provider = (deps.provider ?? process.env.SEARCH_PROVIDER ?? "").trim().toLowerCase();
  const hasApiKey = Boolean(getConfiguredApiKey(deps));

  if (!provider && !hasApiKey) {
    return { configured: false, provider: null, reason: "unconfigured" };
  }
  if (!provider) {
    return { configured: false, provider: null, reason: "missing_provider" };
  }
  if (!SUPPORTED_PROVIDERS.has(provider)) {
    return { configured: false, provider, reason: "unsupported_provider" };
  }
  if (!hasApiKey) {
    return { configured: false, provider, reason: "missing_api_key" };
  }
  return { configured: true, provider, reason: "ready" };
}

/**
 * Optional general web search provider adapter configured via environment variables:
 * SEARCH_PROVIDER=tavily and TAVILY_API_KEY=... (SEARCH_API_KEY is a legacy fallback).
 * Returns [] cleanly when unconfigured.
 */
export async function searchConfiguredProvider(query, deps = {}) {
  const startedAt = performance.now();
  const status = getSearchProviderStatus(deps);
  if (!status.configured) {
    emitProviderDiagnostic(deps, {
      provider: status.provider || "unconfigured",
      httpStatusCategory: "not_attempted",
      errorCategory: status.reason,
      resultCount: 0,
      elapsedMs: Math.round(performance.now() - startedAt),
      sourceRejectionReasons: {}
    });
    return [];
  }

  const apiKey = getConfiguredApiKey(deps);

  if (status.provider === "tavily") {
    const postFn = deps.postJson || postTavilySearch;
    let response;
    try {
      const searchDepth = (deps.searchDepth ?? process.env.TAVILY_SEARCH_DEPTH ?? "advanced").trim() || "advanced";
      const maxResults = Number(deps.maxResults ?? process.env.TAVILY_MAX_RESULTS ?? 10) || 10;
      response = await postFn({ api_key: apiKey, query, search_depth: searchDepth, max_results: maxResults });
    } catch (error) {
      const errorCategory = classifyTransportError(error);
      emitProviderDiagnostic(deps, {
        provider: status.provider,
        httpStatusCategory: "unknown",
        errorCategory,
        resultCount: 0,
        elapsedMs: Math.round(performance.now() - startedAt),
        sourceRejectionReasons: {}
      });
      throw error;
    }

    const statusCode = response?.statusCode;
    const httpStatusCategory = getHttpStatusCategory(statusCode);
    if (!Number.isInteger(statusCode)) {
      emitProviderDiagnostic(deps, {
        provider: status.provider,
        httpStatusCategory: "unknown",
        errorCategory: "malformed_response",
        resultCount: 0,
        elapsedMs: Math.round(performance.now() - startedAt),
        sourceRejectionReasons: {}
      });
      return [];
    }

    if (response.malformedJson) {
      emitProviderDiagnostic(deps, {
        provider: status.provider,
        httpStatusCategory,
        errorCategory: "malformed_json",
        resultCount: 0,
        elapsedMs: Math.round(performance.now() - startedAt),
        sourceRejectionReasons: {}
      });
      return [];
    }

    if (statusCode < 200 || statusCode >= 300) {
      const errorCategory = classifyHttpError(statusCode);
      emitProviderDiagnostic(deps, {
        provider: status.provider,
        httpStatusCategory,
        errorCategory,
        resultCount: 0,
        elapsedMs: Math.round(performance.now() - startedAt),
        sourceRejectionReasons: {}
      });
      return [];
    }

    const data = response.data;
    if (!Array.isArray(data?.results)) {
      emitProviderDiagnostic(deps, {
        provider: status.provider,
        httpStatusCategory,
        errorCategory: "malformed_response",
        resultCount: 0,
        elapsedMs: Math.round(performance.now() - startedAt),
        sourceRejectionReasons: {}
      });
      return [];
    }

    const candidates = [];
    const seen = new Set();
    const sourceRejectionReasons = {
      invalid_url: 0,
      unsupported_scheme: 0,
      credentialed_url: 0,
      duplicate_url: 0
    };

    for (const [index, item] of data.results.entries()) {
      const parsedCandidate = parseCandidateUrl(item?.url);
      if (!parsedCandidate.url) {
        sourceRejectionReasons[parsedCandidate.reason] += 1;
        continue;
      }
      if (seen.has(parsedCandidate.url)) {
        sourceRejectionReasons.duplicate_url += 1;
        continue;
      }
      seen.add(parsedCandidate.url);

      candidates.push({
        url: parsedCandidate.url,
        title: String(item.title || parsedCandidate.url).trim(),
        snippet: String(item.content || "").trim(),
        date: parseStrictDate(item.published_date),
        isBenchmarkSource: false,
        sourcePosition: index
      });
    }

    const errorCategory = candidates.length === 0
      ? (data.results.length === 0 ? "empty_results" : "no_usable_results")
      : "none";
    emitProviderDiagnostic(deps, {
      provider: status.provider,
      httpStatusCategory,
      errorCategory,
      resultCount: candidates.length,
      elapsedMs: Math.round(performance.now() - startedAt),
      sourceRejectionReasons
    });
    return candidates;
  }

  return [];
}

function getConfiguredApiKey(deps) {
  if (deps.apiKey !== undefined && deps.apiKey !== null) {
    return deps.apiKey.trim();
  }
  return (process.env.TAVILY_API_KEY || "").trim()
    || (process.env.SEARCH_API_KEY || "").trim();
}

function emitProviderDiagnostic(deps, fields) {
  const diagnostics = deps.diagnostics || {};
  emitDiagnostic("search.provider", {
    requestId: diagnostics.requestId,
    queryLength: diagnostics.queryLength,
    ...fields
  });
  diagnostics.onProviderOutcome?.(fields);
}

function classifyTransportError(error) {
  if (error?.diagnosticCategory) return error.diagnosticCategory;
  if (error?.code === "ETIMEDOUT" || error?.code === "ESOCKETTIMEDOUT") {
    return "provider_timeout";
  }
  if (error?.code === "ENOTFOUND" || error?.code === "EAI_AGAIN") {
    return "provider_dns_error";
  }
  return "provider_network_error";
}

function classifyHttpError(statusCode) {
  if (statusCode === 401) return "invalid_credentials";
  if (statusCode === 403) return "provider_forbidden";
  if (statusCode === 429) return "rate_limited";
  if (statusCode >= 500) return "provider_5xx";
  return "provider_http_error";
}

function getHttpStatusCategory(statusCode) {
  if (!Number.isInteger(statusCode) || statusCode < 100 || statusCode > 599) {
    return "unknown";
  }
  return `${Math.floor(statusCode / 100)}xx`;
}

function parseCandidateUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    return { url: null, reason: "invalid_url" };
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { url: null, reason: "invalid_url" };
  }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    return { url: null, reason: "unsupported_scheme" };
  }
  if (parsed.username || parsed.password) {
    return { url: null, reason: "credentialed_url" };
  }

  const normalized = normalizeCacheUrl(parsed.href);
  return normalized ? { url: normalized, reason: null } : { url: null, reason: "invalid_url" };
}

function postTavilySearch(payload) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(payload);
    let settled = false;
    let responseBytes = 0;
    const chunks = [];

    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      if (error) reject(error);
      else resolve(result);
    };

    const req = https.request(
      "https://api.tavily.com/search",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body)
        },
        timeout: 8000
      },
      (res) => {
        res.on("data", (chunk) => {
          responseBytes += chunk.length;
          if (responseBytes > MAX_PROVIDER_RESPONSE_BYTES) {
            const error = new Error("Configured search provider response exceeded the size limit.");
            error.diagnosticCategory = "provider_response_too_large";
            res.destroy();
            finish(error);
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () => {
          try {
            finish(null, {
              statusCode: res.statusCode,
              data: JSON.parse(Buffer.concat(chunks).toString("utf8"))
            });
          } catch {
            finish(null, {
              statusCode: res.statusCode,
              malformedJson: true
            });
          }
        });
        res.on("error", (error) => finish(error));
      }
    );
    req.on("timeout", () => {
      const error = new Error("Configured search provider timed out.");
      error.diagnosticCategory = "provider_timeout";
      req.destroy(error);
      finish(error);
    });
    req.on("error", (error) => finish(error));
    req.write(body);
    req.end();
  });
}
