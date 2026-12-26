# SmartSlice — Smart Webpage Extraction for AI Agents

SmartSlice allows AI agents to retrieve only relevant, verifiable information from webpages instead of consuming entire webpages, using a three-step **Find → Inspect → Open** workflow.

## Technology Stack

- **Frontend:** React, Vite, JavaScript, Plain CSS, Axios
- **Backend:** Node.js, Express.js, dotenv, `ipaddr.js`, Cheerio, JSDOM, `@mozilla/readability`, Zod (for upcoming request validation)
- **Monorepo:** npm workspaces (`backend`, `frontend`)

No Python service, database, browser automation, or external AI API is used.

## Prerequisites

- **Node.js 24 LTS** (pinned in `.nvmrc`; `>=24.15.0` declared in `engines` to satisfy `jsdom@31.3.0` and its `undici@8.14.1` dependency, and `>=22` required by the official Flame `run-benchmark.sh` script). **Node.js 20 is not supported** (`jsdom@31.3.0` crashes at load due to missing `zlib.createZstdDecompress`).
- npm 10+

## Installation

```bash
npm install
```

Optionally copy `backend/.env.example` to `backend/.env` to customize environment variables:

```env
HOST=127.0.0.1
PORT=8787
NODE_ENV=development
FETCH_TIMEOUT_MS=10000
FETCH_MAX_BYTES=2097152
FETCH_MAX_REDIRECTS=3

# Optional general web search provider for POST /find
# Supported value: tavily
# When unset, general discovery is unconfigured and returns {"results": []}.
SEARCH_PROVIDER=
TAVILY_API_KEY=
# Legacy fallback; TAVILY_API_KEY takes precedence when both are set.
SEARCH_API_KEY=

# Optional, credential-safe JSON logs for search and fetch diagnostics
SMARTSLICE_DIAGNOSTICS=false
```

Set `SMARTSLICE_DIAGNOSTICS=true` to emit structured diagnostics containing request IDs, query lengths, provider/result metadata, status/error categories, elapsed time, and source rejection counts. Queries, URLs, credentials, and response bodies are not logged.

## Development Commands

Run from the repository root:

```bash
npm run dev           # Start both backend (127.0.0.1:8787) and frontend (5173)
npm run dev:backend   # Start Express backend only
npm run dev:frontend  # Start Vite frontend only
npm run build         # Build the frontend for production
npm test              # Run all Phase 1–4 offline tests
npm start             # Start the production Express backend on 127.0.0.1:8787
```

Vite proxies `/api/*` requests from `http://localhost:5173` to `http://127.0.0.1:8787`.

## Available API Endpoints

### Official Benchmark Contract (`agent-search/1`)

| Method | Path | Status | Behavior |
| --- | --- | --- | --- |
| `POST` | `/find` | Implemented | Discovers & ranks up to 10 sources (`source.search_url`, direct URLs in query, or optional `SEARCH_PROVIDER`) within `<= 64 KiB` |
| `POST` | `/inspect` | Implemented | Fetches, extracts, and segments URL into `{ "outline": [...], "warnings": [...] }` (`<= 64 KiB`) |
| `POST` | `/open` | Implemented | Returns `{ "slice_id", "kind", "content", "date", "warnings" }` (`<= 256 KiB`) for the requested slice |

### Frontend Health & Legacy Placeholders

| Method | Path | Status | Behavior |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Implemented | Returns `{ "success": true, "message": "SmartSlice API is running" }` (`200`) |
| `POST` | `/api/find`, `/api/inspect`, `/api/open` | Phase 1 Placeholders | Return `501 Not Implemented` |

## Current Implementation Status

- **Phase 1 (Complete):** Monorepo workspace setup, Express API skeleton, `/api/health`, `501` placeholders for `/api/find`, `/api/inspect`, `/api/open`, centralized error handling, Vite `/api` proxy, and minimal React landing page.
- **Phase 2 (Complete):** Secure webpage fetching (`backend/src/services/fetchPage.js`) and URL/SSRF validation (`backend/src/utils/validateUrl.js`) with DNS pinning, redirect validation, and streaming byte limits.
- **Phase 3 (Complete):** HTML parsing (`parser.js`), conservative boilerplate cleaning (`cleanHtml.js`), Readability + structured DOM fallback (`extractContent.js`), semantic block extraction (`extractBlocks.js`), heading-aware segmentation (`segmenter.js`), and internal pipeline (`pagePipeline.js`).
- **Phase 4 (Complete):** Official `agent-search/1` root endpoints (`POST /find` provisional empty, `POST /inspect`, `POST /open`) bound to `127.0.0.1:8787`.
- **Phase 5 (Complete):** Weighted BM25 slice ranking (`ranker.js`, `buildSearchDocument.js`) and exact `js-tiktoken` (`cl100k_base`) token counting (`tokenizer.js`) integrated into `/inspect`.
- **Phase 6 (Complete):** In-memory LRU + TTL page cache (`pageCache.js`) shared between `/inspect` and `/open`, table-row splitting for oversized tables, URL-normalized slice IDs, and guaranteed `cl100k_base` token-count consistency.
- **Phase 7 (Complete):** Source discovery & `/find` (`discoveryService.js`, `benchmarkSearchProvider.js`, `directUrlProvider.js`, `configuredSearchProvider.js`, `rankSources.js`) with role-aware, freshness-aware, and trust-scored ranking.
- **Not yet implemented:** Interactive SmartSlice frontend dashboard.

## Phase 7 Source Discovery & `/find`

- **Discovery Priority:** (1) Benchmark-supplied `source.search_url` (fetched via SSRF-safe `fetchPage` with no fallback to other sites on failure), (2) direct public HTTP(S) URLs embedded in `query`, (3) optional configured search provider (`SEARCH_PROVIDER=tavily` + `TAVILY_API_KEY`; legacy `SEARCH_API_KEY` remains a fallback).
- **Unconfigured Provider Behavior:** When `SEARCH_PROVIDER` / both API-key variables are unset, `getSearchProviderStatus()` reports `{ configured: false, provider: null, reason: "unconfigured" }` (also supports `"missing_provider"`, `"unsupported_provider"`, `"missing_api_key"`, and `"ready"`). `POST /find` never fabricates results and returns HTTP `200` with `{"results": []}` while preserving `agent-search/1` contract compliance. Benchmark `source.search_url` and direct URL queries continue to work without any search API key.
- **Source Ranking (`backend/src/utils/rankSources.js`):** Deduplicates by normalized URL, ranks using source-level BM25 (`title: 4`, `snippet: 3`, `urlPath: 1.5`) + query-term overlap, role-aware signals (`engineering`, `finance`, `security`, `legal`, with general fallback for arbitrary roles), freshness (`max_age_days` boosts recent dated results, penalizes stale dated results, and retains undated sources neutrally), conservative `trust` (`0.1`–`0.95`), and deterministic `why` (`<= 300` chars).
- **Official Local Benchmark Smoke Check:** Download the official starter from `https://hack.produck.dev/flame/run-benchmark.sh` (requires Bash and Node.js 22+; not committed in this repository) and run in local `MODE=check` only (do **not** submit practice/final runs during local verification):
  ```bash
  export MODE=check
  export ENGINE_CMD="node backend/src/server.js"
  export PORT=8787
  export QUERY="https://example.com/"
  bash run-benchmark.sh
  ```

## Phase 6 Caching & Slice Optimization

- **In-Memory Page Cache (`backend/src/services/pageCache.js`):** Caches processed page results (slices, metadata, warnings) keyed by normalized URL (stripping `#fragment` and default `:80`/`:443` ports). Uses `5 minute` TTL, `100` max entries with LRU eviction, concurrent in-flight deduplication, and defensive `structuredClone` isolation. Failed fetches are never cached.
- **Oversized Slice Strategy (`backend/src/services/segmenter.js`):** Splits oversized sections by: (1) subsection headings, (2) table row boundaries while preserving table captions and column headers, (3) paragraph boundaries, (4) sentence boundaries, and (5) UTF-8-safe character boundaries (`truncateUtf8Safe`) as a last resort.
- **Slice ID & Token Consistency:** Slice IDs hash `normalizedUrl | headingPath | position | content` with SHA-256, remaining stable across cached requests and ranking order changes. `/inspect` computes `tokens` with `cl100k_base` on the exact bounded content string returned by `/open`.
- **Limitations:** Cache is process-local and volatile (clears on restart); no verified publication date extraction yet (`date: null`).

## Phase 5 Ranking & Tokenization

- **BM25 Ranking (`backend/src/services/ranker.js`):** Ranks slices per query using BM25 (`k1 = 1.5`, `b = 0.75`) with deterministic tie-breaking by original document position. BM25 provides lexical relevance, not semantic understanding.
- **Weighted Search Documents (`backend/src/utils/buildSearchDocument.js`):** Normalizes Unicode (`NFKC`), preserves compound identifiers (`v2.4.1`, `CVE-2025-12345`, `model-X100`, `2025-02-14`), and weights fields (`pageTitleWeight: 1`, `headingWeight: 3`, `headingPathWeight: 2`, `bodyWeight: 1`, `tableHeaderWeight: 2`, `codeIdentifierWeight: 1.5`).
- **Exact Token Counting (`backend/src/services/tokenizer.js`):** Uses `js-tiktoken` (`cl100k_base`) initialized once at startup to count exact tokens of each slice's `/open` `content` string.
- **Exact `/open` Retrieval:** `/open` never re-ranks or rewrites content—it returns the exact slice matching `slice_id` with UTF-8-safe byte budgeting (`<= 256 KiB`).

## Phase 3 Extraction Architecture

```text
fetchPage(url) -> parsePage(html, finalUrl) -> extractContent(parsed) -> segmentContent(extracted)
```

1. **`parsePage` (`backend/src/services/parser.js`)**: Validates HTML/base URL, extracts title, canonical URL, description, language, and resolved safe links.
2. **`cleanHtml` (`backend/src/utils/cleanHtml.js`)**: Strips `<script>`, `<style>`, `<iframe>`, `<svg>`, `<template>`, inline event handlers, and obvious boilerplate conservatively.
3. **`extractContent` (`backend/src/services/extractContent.js`)**: Runs Mozilla Readability inside a script-disabled JSDOM instance (always closing `window`), falling back to a deterministic DOM root (`main`, `article`, `[role="main"]`, `#content`, `body`) when Readability returns `null` or drops structured tables/sections.
4. **`extractBlocks` (`backend/src/utils/extractBlocks.js`)**: Converts the selected DOM into ordered `heading`, `paragraph`, `list`, `table` (preserving captions, headers, rows, and `rowspan`/`colspan` metadata), `quote`, and `code` blocks.
5. **`segmentContent` (`backend/src/services/segmenter.js`)**: Produces heading-aware slices with `headingPath`, deterministic SHA-256 `sliceId`s, intact tables/quotes/code blocks, and sentence-boundary splitting with overlap for oversized sections.

### Example Pipeline Output

```json
{
  "requestedUrl": "https://example.com/docs",
  "finalUrl": "https://example.com/docs",
  "title": "SmartSlice SDK Docs",
  "fetchedAt": "2026-12-26T10:00:00.000Z",
  "extractionMethod": "readability",
  "slices": [
    {
      "sliceId": "slice-a1b2c3d4e5f6",
      "heading": "Configuration",
      "headingPath": ["Documentation", "Getting Started", "Configuration"],
      "type": "section",
      "content": "Set FETCH_TIMEOUT_MS to control request timeouts.",
      "links": [],
      "blockTypes": ["paragraph", "code"],
      "position": 3
    }
  ],
  "warnings": []
}
```

## Supported Types & Limitations

- **Supported:** Static public HTML (`text/html`, `application/xhtml+xml`) over HTTP (`80`) and HTTPS (`443`).
- **Limitations:** Static HTML extraction does not execute client-side JavaScript and may not support heavily dynamic SPAs or authenticated pages. Fetching does not guarantee permission to use or redistribute webpage content.
