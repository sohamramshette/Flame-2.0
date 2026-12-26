# SmartSlice — Smart Webpage Extraction for AI Agents

SmartSlice accepts a public webpage URL and a natural-language question, finds relevant heading-aware sections, and returns one selected section with useful context and a source reference. The goal is to reduce tokens by at least 70% without hiding whether the answer is supported by the page. That target is measured in tests; it is not assumed for every page or query.

## Stack

- Frontend: React + Vite
- Backend: Node.js + Express
- HTTP: Axios
- HTML parsing and extraction: Cheerio, JSDOM, Mozilla Readability
- Ranking: BM25
- Token measurement: js-tiktoken (`cl100k_base`)
- Validation and configuration: Zod, dotenv

No Python service, database, browser automation, or external AI API is used.

## Run locally

Requirements: Node.js 22.22.2+ (or Node.js 24.15+) and npm.

```sh
npm install
```

Copy `backend/.env.example` to `backend/.env` if you need to change the defaults. Start the API and Vite development server together:

```sh
npm run dev
```

The frontend runs at `http://localhost:5173`; the API runs at `http://localhost:8000`. Vite proxies `/find`, `/inspect`, and `/open` to Express. To run either app separately, use `npm run dev --workspace backend` or `npm run dev --workspace frontend`.

Useful commands:

```sh
npm test
npm run build
npm start
```

`npm start` starts the Express API only. Configure it with:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8000` | Express listening port |
| `FRONTEND_URL` | `http://localhost:5173` | Allowed browser origin |
| `REQUEST_TIMEOUT_MS` | `10000` | Per-request page-fetch timeout |
| `MAX_RESPONSE_BYTES` | `2000000` | Maximum downloaded HTML size |
| `VITE_API_BASE_URL` | empty | Optional API base URL for the frontend |

## API

All endpoints accept and return JSON. Validation and application failures use an HTTP error status and an object shaped like `{ "error": { "code": "...", "message": "..." } }`.

### `POST /find`

Ranks user-supplied candidate URLs, or a small predefined set of MDN pages if none are supplied. It is not a general web search endpoint.

```json
{
  "query": "minimum RAM requirement",
  "role": "technical",
  "freshness": "latest",
  "candidateUrls": ["https://example.com/docs"]
}
```

`role` is an optional ranking hint; `freshness` accepts `any`, `recent`, or `latest`. The MVP does not verify publication dates or trust scores. A non-`any` freshness preference is returned as a warning rather than an invented date or score.

```json
{
  "results": [
    {
      "url": "https://example.com/docs",
      "title": "Example documentation",
      "relevance_score": 1.23,
      "reason": "Matched query terms: requirement, ram."
    }
  ],
  "warnings": []
}
```

### `POST /inspect`

Fetches the HTML, removes common clutter, extracts readable content, splits it by headings, and ranks sections against the query. The response contains only section metadata, not the complete page.

```json
{ "url": "https://example.com/docs", "query": "minimum RAM requirement" }
```

Each returned slice includes `slice_id`, `heading`, optional `parent_headings`, `content_type`, `relevance_score`, and a lexical-match `reason`. The complete extracted text and slices are kept in a bounded, in-memory cache for ten minutes so `/open` can retrieve them.

### `POST /open`

Open a `slice_id` returned by a prior inspection. The cache is process-local and volatile; inspect the URL again after a restart or cache expiry.

```json
{ "url": "https://example.com/docs", "slice_id": "slice_001" }
```

The response contains `heading`, extracted `content`, `surrounding_context`, and `source_reference` (`url` and section). Tables are rendered with their header row. `original_tokens` counts the full extracted Readability text. `returned_tokens` counts the JSON-serialized content payload (URL, slice ID, heading, content, context, source reference, and warnings); the three measurement fields are excluded to avoid a self-referential count. Both use `cl100k_base`. `reduction_percent` uses:

```
((original_tokens - returned_tokens) / original_tokens) * 100
```

The actual reduction is reported per slice. It can be below 70%; such responses include a warning rather than claiming the target was met.

## Extraction and safety

The fetcher allows only HTTP(S), rejects credentials and local/private/reserved IP addresses, resolves DNS before connecting, and pins the socket to the validated public address. Every redirect is independently checked and pinned. Requests have time and response-size limits, do not use environment proxies, and accept only HTML/XHTML content types. Login-protected pages and access-control bypasses are out of scope.

Readability extracts the main article from a Cheerio-cleaned document. The segmenter preserves heading hierarchy and table headers. BM25 is lexical and may miss paraphrases or pages rendered entirely by client-side JavaScript; this MVP does not run a browser. Webpage text is treated as untrusted content and is never executed or treated as instructions.

## Project layout

```text
backend/
  src/
    app.js
    server.js
    routes/                 # find, inspect, open
    services/               # fetcher, parser, segmenter, ranker, tokenizer, cache
    utils/                  # URL validation and API errors
  tests/
frontend/
  src/
  index.html
  vite.config.js
```

## Evaluation

Run `npm test` to verify URL restrictions, API input validation, extraction and table structure, BM25 ranking, and token reduction on a controlled HTML fixture. That fixture asserts at least 70% savings while checking that the selected section contains the expected answer. It is a repeatable pipeline check, not a claim that every public page meets the target. For a hackathon evaluation, also measure answer correctness and reduction on several independently verified real pages and report failed extractions.

The in-memory cache and predefined URL list are intentionally simple. A real search provider, verified freshness, semantic ranking, persistent storage, and JavaScript-rendered pages are future work.
