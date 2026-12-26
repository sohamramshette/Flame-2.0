import * as cheerio from "cheerio";
import net from "node:net";
import { fetchPage } from "../fetchPage.js";
import { isPublicAddress, validateUrl } from "../../utils/validateUrl.js";
import { normalizeWhitespace, resolveSafeLink } from "../parser.js";
import { normalizeCacheUrl } from "../pageCache.js";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata"
]);

const RESULT_CONTAINER_SELECTORS = [
  "article",
  '[role="listitem"]',
  ".search-result",
  ".result-item",
  ".result",
  "main li",
  ".results li",
  ".card"
];

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isSafeCandidateUrlSync(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (!["http:", "https:"].includes(parsed.protocol)) return false;
    if (parsed.username || parsed.password) return false;
    const expectedPort = parsed.protocol === "http:" ? "80" : "443";
    if (parsed.port && parsed.port !== expectedPort) return false;

    const host = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase().replace(/\.$/, "");
    if (
      !host ||
      BLOCKED_HOSTNAMES.has(host) ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host.endsWith(".internal")
    ) {
      return false;
    }
    if (net.isIP(host) && !isPublicAddress(host)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function parseStrictDate(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})(?:[T\s].*)?$/);
  if (!match) return null;
  const iso = match[1];
  if (!ISO_DATE_RE.test(iso)) return null;
  const ms = Date.parse(`${iso}T00:00:00Z`);
  if (Number.isNaN(ms)) return null;
  const check = new Date(ms).toISOString().slice(0, 10);
  return check === iso ? iso : null;
}

function extractCandidateDate($, $container) {
  const timeEl = $container.find("time[datetime]").first();
  if (timeEl.length) {
    const parsed = parseStrictDate(timeEl.attr("datetime"));
    if (parsed) return parsed;
  }
  const dateEl = $container.find(".date, .published, [data-published]").first();
  if (dateEl.length) {
    const parsed = parseStrictDate(dateEl.attr("data-published") || dateEl.text());
    if (parsed) return parsed;
  }
  return null;
}

/**
 * Extracts deduplicated search-result candidates from an HTML search page.
 */
export function extractSearchCandidates(html, baseUrl, options = {}) {
  if (typeof html !== "string" || !html.trim()) {
    return [];
  }

  const $ = cheerio.load(html);
  $("script, style, noscript, svg, template, nav, footer, header, aside, .pagination").remove();

  const seen = new Set();
  const candidates = [];

  function addCandidate({ href, title, snippet, date }) {
    const resolved = resolveSafeLink(href, baseUrl);
    if (!resolved || !isSafeCandidateUrlSync(resolved)) return;
    const normalized = normalizeCacheUrl(resolved);
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);

    candidates.push({
      url: normalized,
      title: normalizeWhitespace(title) || normalized,
      snippet: normalizeWhitespace(snippet),
      date: date || null,
      isBenchmarkSource: Boolean(options.isBenchmarkSource),
      sourcePosition: candidates.length
    });
  }

  for (const selector of RESULT_CONTAINER_SELECTORS) {
    $(selector).each((_, el) => {
      const $el = $(el);
      const anchor = $el.find("h1 a[href], h2 a[href], h3 a[href], a.title[href], a[href]").first();
      if (!anchor.length) return;

      const href = anchor.attr("href");
      const title = anchor.text() || $el.find("h1, h2, h3").first().text();
      const snippetEl = $el.find("p, .snippet, .summary, .description").first();
      const snippet = snippetEl.length ? snippetEl.text() : $el.text().replace(title, "");
      const date = extractCandidateDate($, $el);

      addCandidate({ href, title, snippet, date });
    });

    if (candidates.length > 0) {
      break;
    }
  }

  // Fallback: main content links if no structured result cards were matched
  if (candidates.length === 0) {
    const root = $("main").length ? $("main").first() : $("body");
    root.find("a[href]").each((_, anchor) => {
      const $a = $(anchor);
      addCandidate({
        href: $a.attr("href"),
        title: $a.text(),
        snippet: $a.parent().text(),
        date: null
      });
    });
  }

  return candidates;
}

export function buildSearchTargetUrl(searchUrl, query) {
  const parsed = new URL(searchUrl);
  if (!parsed.searchParams.has("q") && !parsed.searchParams.has("query")) {
    parsed.searchParams.set("q", query);
  }
  return parsed.href;
}

/**
 * Fetches and extracts candidates from a benchmark-supplied source.search_url.
 * Never falls back to another domain if the benchmark source fails.
 */
export async function searchBenchmarkSource(searchUrl, query, deps = {}) {
  const validateFn = deps.validateUrl || validateUrl;
  const fetchFn = deps.fetchPage || fetchPage;

  await validateFn(searchUrl, deps.resolveHost);
  const targetUrl = buildSearchTargetUrl(searchUrl, query);
  const fetchDeps = {
    ...(deps.fetchDeps || {}),
    diagnostics: deps.diagnostics ?? deps.fetchDeps?.diagnostics
  };
  const fetched = await fetchFn(targetUrl, deps.fetchConfig, fetchDeps);

  return extractSearchCandidates(fetched.html, fetched.finalUrl, {
    isBenchmarkSource: true
  });
}
