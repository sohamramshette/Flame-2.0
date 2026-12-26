import https from "node:https";
import { normalizeCacheUrl } from "../pageCache.js";
import { parseStrictDate } from "./benchmarkSearchProvider.js";

const SUPPORTED_PROVIDERS = new Set(["tavily"]);

/**
 * Returns the configuration status of the optional general web search provider
 * without exposing credential values.
 */
export function getSearchProviderStatus(deps = {}) {
  const provider = (deps.provider ?? process.env.SEARCH_PROVIDER ?? "").trim().toLowerCase();
  const hasApiKey = Boolean((deps.apiKey ?? process.env.SEARCH_API_KEY ?? "").trim());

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
 * SEARCH_PROVIDER=tavily and SEARCH_API_KEY=...
 * Returns [] cleanly when unconfigured.
 */
export async function searchConfiguredProvider(query, deps = {}) {
  const status = getSearchProviderStatus(deps);
  if (!status.configured) {
    return [];
  }

  const apiKey = (deps.apiKey ?? process.env.SEARCH_API_KEY ?? "").trim();

  if (status.provider === "tavily") {
    const postFn = deps.postJson || postTavilySearch;
    const data = await postFn({ api_key: apiKey, query, max_results: 10 });
    const items = Array.isArray(data?.results) ? data.results : [];
    return items
      .filter((item) => typeof item?.url === "string" && /^https?:\/\//i.test(item.url))
      .map((item, idx) => ({
        url: normalizeCacheUrl(item.url),
        title: String(item.title || item.url).trim(),
        snippet: String(item.content || "").trim(),
        date: parseStrictDate(item.published_date),
        isBenchmarkSource: false,
        sourcePosition: idx
      }));
  }

  return [];
}

function postTavilySearch(payload) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(payload);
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
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
          } catch {
            resolve({ results: [] });
          }
        });
      }
    );
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("Configured search provider timed out."));
    });
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}
