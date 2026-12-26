import { normalizeCacheUrl } from "../pageCache.js";

const WIKI_API_URL = "https://en.wikipedia.org/w/api.php";
const DEFAULT_TIMEOUT_MS = 2500;
const USER_AGENT =
  process.env.FETCH_USER_AGENT ||
  "SmartSlice/1.0 (+https://github.com/sohamramshette/Flame-2.0; research-extraction-agent)";

const SKIP_WIKI_QUERY_RE =
  /\b(?:10-k|10-q|form 10|annual report|balance sheets?|income statements?|cash flow|release log|rfc\s*\d+|pep\s*\d+|iana\b|postgresql\s+\d+|official\s+\w+\s+blog|release notes?|production review|launch review|paid plan|pricing)\b/i;

const MULTIHOP_BIO_RE =
  /\b(?:birth|born|biography|founder|designed|architect|discovered|laureate|nobel|namesake|named for|who|explorer|co-laureate)\b/i;

const FILLER_TERMS = new Set([
  "biography", "birth", "year", "date", "born", "origin", "history", "overview",
  "summary", "explain", "explained", "explanation", "meaning", "definition",
  "final", "standings", "all", "rounds", "overall", "country", "row", "total",
  "medals", "goals", "against", "for", "table", "column", "number", "give",
  "what", "which", "who", "whom", "where", "when", "how", "the", "a", "an",
  "of", "in", "on", "at", "to", "from", "by", "with", "and", "or", "is", "was",
  "are", "were", "as", "its", "their", "his", "her", "that", "this", "name",
  "named", "namesake", "official", "majority", "opinion", "section", "value",
  "report", "announcement", "newest", "previous", "most", "recent", "edition",
  "before", "after", "first", "co-laureate", "laureate", "prize", "award",
  "entirely", "within", "located", "original"
]);

function stripHtmlTags(raw) {
  return String(raw || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function getContentTerms(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2 && !FILLER_TERMS.has(t));
}

export function buildWikipediaQuery(rawQuery) {
  const cleaned = String(rawQuery || "")
    .replace(/["'()[\],:;!?]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "";
  const tokens = cleaned.split(" ").filter(Boolean);
  const focused = tokens.filter((t) => !FILLER_TERMS.has(t.toLowerCase()));
  const chosen = focused.length >= 2 ? focused : tokens;
  return chosen.slice(0, 7).join(" ");
}

function isRelevantWikiHit(rawQuery, title, snippet) {
  const queryTerms = Array.from(new Set(getContentTerms(rawQuery)));
  if (queryTerms.length === 0) return false;

  const titleTerms = Array.from(new Set(getContentTerms(title)));
  const snippetTerms = new Set(getContentTerms(snippet));
  const querySet = new Set(queryTerms);

  const titleOverlap = titleTerms.filter((t) => querySet.has(t)).length;
  const titleRatio = titleTerms.length > 0 ? titleOverlap / titleTerms.length : 0;
  const queryInTitleRatio = titleOverlap / queryTerms.length;

  // Direct entity match: title aligns strongly with the query
  if (titleRatio >= 0.5 && titleOverlap >= 1) return true;
  if (queryInTitleRatio >= 0.4) return true;

  // Multi-hop biographical/descriptive match: snippet must contain >= 2 distinct query terms
  if (MULTIHOP_BIO_RE.test(rawQuery)) {
    const snippetHits = queryTerms.filter((t) => snippetTerms.has(t)).length;
    if (snippetHits >= 2) return true;
  }

  return false;
}

/**
 * Queries Wikipedia's official public MediaWiki Search API (no API key required).
 * Skips filing/RFC/PEP/release-log queries and filters out low-overlap hits.
 */
export async function searchWikipedia(query, deps = {}) {
  if (process.env.SMARTSLICE_ENABLE_WIKIPEDIA === "false") {
    return [];
  }
  const rawQuery = String(query || "").trim();
  if (!rawQuery || SKIP_WIKI_QUERY_RE.test(rawQuery)) {
    return [];
  }

  const searchQuery = buildWikipediaQuery(rawQuery);
  if (!searchQuery) return [];

  const fetchImpl = deps.fetchImpl || fetch;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const url = `${WIKI_API_URL}?action=query&list=search&srsearch=${encodeURIComponent(searchQuery)}&srlimit=4&format=json`;

  try {
    const res = await fetchImpl(url, {
      method: "GET",
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!res.ok) return [];
    const data = await res.json();
    const hits = Array.isArray(data?.query?.search) ? data.query.search : [];

    const results = [];
    for (let i = 0; i < hits.length; i += 1) {
      if (results.length >= 2) break;
      const hit = hits[i];
      const title = String(hit?.title || "").trim();
      const snippet = stripHtmlTags(hit?.snippet || "");
      if (!title) continue;
      if (/^list of\b/i.test(title) && !/\blist\b/i.test(rawQuery)) continue;
      if (!isRelevantWikiHit(rawQuery, title, snippet)) continue;
      const articleUrl = normalizeCacheUrl(
        `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`
      );
      if (!articleUrl) continue;
      results.push({
        url: articleUrl,
        title: `${title} - Wikipedia`,
        snippet,
        date: null,
        isBenchmarkSource: false,
        isDirectUrl: false,
        sourcePosition: 100 + i
      });
    }
    return results;
  } catch {
    return [];
  }
}
