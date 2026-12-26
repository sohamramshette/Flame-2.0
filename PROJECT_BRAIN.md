# SmartSlice — Project Brain & Handoff Summary (Phases 1–10.17)

> **Purpose of this file:** Complete, self-contained technical context for an AI assistant (e.g., ChatGPT) or developer onboarding onto **SmartSlice — Smart Webpage Extraction for AI Agents** (Hack the Flame 2.0).

---

## 1. Project Overview

SmartSlice enables AI agents to retrieve only relevant, verifiable sections from public webpages instead of consuming entire pages, following a three-step **`/find` -> `/inspect` -> `/open`** workflow under the **`agent-search/1`** HTTP JSON contract.

- **Repository Root:** `Flame-2.0/` (npm workspaces monorepo: `backend`, `frontend`)
- **Language & Runtime:** JavaScript (ES Modules), **Node.js 24 LTS** (pinned in `.nvmrc`, `>=24.15.0` required for `jsdom@31.3.0`), Express `5.1.0`, React `19.0.0`, Vite `6.4.6`
- **No-Go Constraints:** No Python, no TypeScript, no database, no Redis, no browser automation, no external LLM/embedding APIs.
- **Default Server Binding:** `http://127.0.0.1:8787` (`HOST=127.0.0.1`, `PORT=8787`)
- **Frontend Dev Server:** `http://localhost:5173` (Vite proxies `/api`, `/find`, `/inspect`, `/open` to `http://127.0.0.1:8787`)

---

## 2. Complete Phase Timeline (Phases 1–10.17)

### Phases 1–7: Core Engine & `agent-search/1` Contract
- **Phase 1:** Monorepo workspaces, Express skeleton, `GET /api/health`, Vite proxy, minimal React landing page.
- **Phase 2:** SSRF-safe URL validation (`ipaddr.js` unicast-only, ports `80`/`443`), DNS pinning (`node:http`/`https`), max 3 redirects, 10s timeout, streaming/decompressed byte limits.
- **Phase 3:** `parsePage`, conservative `cleanHtml`, script-disabled JSDOM + Mozilla Readability with deterministic DOM fallback (`extractContent`), structured block extraction (`extractBlocks`), heading-aware segmentation (`segmenter.js`), and `pagePipeline.js`.
- **Phase 4:** Official `agent-search/1` root endpoints (`POST /find`, `/inspect`, `/open`), Zod contract validation, URL-scoped SHA-256 `slice_id`s, unified `{ error: { code, message } }` handler.
- **Phase 5:** Weighted BM25 slice ranking (`ranker.js`, `buildSearchDocument.js`) + exact `js-tiktoken` (`cl100k_base`) token counting (`tokenizer.js`).
- **Phase 6:** Shared in-memory LRU (`100` entries) + TTL (`5 min`) page cache (`pageCache.js`) with concurrent in-flight deduplication and `structuredClone` isolation; table-row splitting preserving headers; UTF-8-safe truncation (`truncateUtf8.js`); exact token-count parity between `/inspect` and `/open`.
- **Phase 7:** Source discovery (`discoveryService.js`) with priority: (1) `source.search_url` (`benchmarkSearchProvider.js`), (2) direct HTTP(S) URLs in query (`directUrlProvider.js`), (3) optional general search (`configuredSearchProvider.js`), plus `rankSources.js` (BM25 + role + freshness + trust `0.1–0.95` + `why` `<= 300` chars).

### Phase 8: Full Interactive Frontend Dashboard (`frontend/src/`)
- Built the React 19 + Vite 6 SaaS dashboard (`App.jsx`, `pages/Home.jsx`, `index.css`, `services/api.js`, `utils/tokenStats.js`) with components:
  - `Header.jsx`, `SearchForm.jsx`, `SourceCard.jsx`, `SliceCard.jsx`, `ContentPreview.jsx`, `TokenStats.jsx`, `LoadingState.jsx`, `ErrorMessage.jsx`.
- Supports live `Find -> Inspect -> Open` workflow, accessible `:focus-visible` outlines, error normalization, and honest **outline-relative** token reduction metrics.

### Phase 9 (9.1–9.7): Quality, Token Reduction, Performance, Security & Memory Audits
- **9.1–9.2:** Validated `agent-search/1` compliance and real-webpage extraction (`12/12` sites = `100%`).
- **9.3:** Fixed heading permalink glyph stripping (`¶`, `#`, preserving `C#`/`F#`), Readability heading-loss fallback, exact duplicate slice dedup (`>= 40` chars), and oversized code/list splitting. Achieved `95.0%` Top-3 answer coverage and `0.875` MRR@3 (`0` oversized slices).
- **9.4:** Measured **`75.9%` avg / `83.6%` median** token reduction (`Top 3` actual `/open` vs full-page `cl100k_base` tokens).
- **9.5 & 9.6.1:** Warm cache latency: `/inspect` `9.95 ms` avg (`3.38 ms` p50), `/open` `0.85 ms` avg (`0.21 ms` p50); `~102–107 req/s` with `0%` errors; post-GC `heapUsed` flat at `38.8–41.6 MB` across 660 pages (no memory leak).
- **9.6 & 9.7:** Passed `21/21` SSRF/fetch checks, `8/8` API validation checks, `9/9` E2E journeys, and official `run-benchmark.sh` `MODE=check`.

### Phase 10 (10.1–10.17): Live Search Integration, Practice Benchmarks & Retrieval Tuning
- **10.1–10.4:** Integrated live Tavily search (`SEARCH_PROVIDER=tavily`) and ran initial official 55-task remote practice benchmarks (`2/55` -> `5/55` solved; median tokens cut `44.7%` from `4,563` -> `2,524`).
- **10.3:** Increased `FETCH_MAX_BYTES` default to `4 MiB` (`4194304`), added single retry on transient `503` in `fetchPage.js`, added exact quoted-phrase bonus & review-heading down-ranking in `ranker.js`, and primary/official source preference in `rankSources.js`.
- **10.5–10.7:** Built BM25 evaluation harness (`eval-bm25.js`, `eval-phase10-6.js`, `hard-negative-corpus.json`) and tuned multi-row table splitting (`> 2500` chars) preserving captions, headers, units, negatives, percentages, dates, and footnotes (`phase10-7.test.js`).
- **10.8:** Official practice benchmark retest (`5/55` solved, `0` regressions, `0` contract errors/crashes; `37` `missing_fact` dominated by upstream `403`/`410`/`429`/timeouts on third-party sites, plus `3` `too_much_text` on `A1-18`, `A1-20`, `A1-21`).
- **10.9–10.15:** Added credential-safe structured diagnostics (`backend/src/utils/diagnostics.js`, `SMARTSLICE_DIAGNOSTICS=true`), `TAVILY_API_KEY` precedence with `SEARCH_API_KEY` fallback, provider preflight skipping inaccessible sources in configured search (`discoveryService.js`), and accurate upstream HTTP status vs content-rejection classification in `fetchPage.js`.
- **10.16–10.17:** Evaluated aggregate-intent ranking signals on a 23-query corpus (`evaluate-aggregate-intent.js`, `aggregate-intent-corpus.js`) and real-page Ukraine medal ranking forensics; kept production BM25 unchanged after finding the experimental heading bonus caused a category-slice regression (`northstar-total-category-evidence`).

### Phase 11.1: Benchmark Observability & Failure Analysis
- **Opt-In Structured Tracing (`backend/src/utils/traceLogger.js`):** Disabled by default (`SMARTSLICE_TRACE=true` to enable). Writes redacted JSONL traces (`SMARTSLICE_TRACE_FILE`, `5 MiB` rotation) for `/find`, `/inspect`, and `/open` without modifying `agent-search/1` responses.
- **Trace Analyzer (`backend/scripts/analyze-benchmark-traces.js`):** Computes request counts, error/rejection counts, cache hit rate, endpoint latencies, empty responses, missing slice IDs, truncations, warning frequencies, and top failing domains (`--json` or Markdown).
- **Failure Classifier (`backend/src/utils/classifyFailure.js`):** Maps task outcomes + trace evidence to `discovery_failure`, `source_access_failure`, `extraction_failure`, `ranking_failure`, `slice_selection_failure`, `table_integrity_failure`, `token_budget_failure`, `source_selection_failure`, or `unknown` (never guessing from `missing_fact` alone).

---

## 3. Current Verified Health & Test Status

- **`npm test`:** **122 / 122 passed** (`0` failed, `0` skipped) across 24 test files (including `trace-observability.test.js`).
- **Phase 11.5 Evidence Coverage & Entity-Year Alignment (`daeca50d-669e-4700-b117-52eebc286d62`, `2m23s`):** Added `eval-evidence-coverage.js` and exact entity-year alignment in `ranker.js`. Practice benchmark held **`7/55` solved** (`0` regressions, `0` contract errors/crashes) while cutting per-slice `/open` median tokens by **7.0%** (`300` -> **`279`**).
- **Phase 11.7 Result Recovery, Trace Accounting & 30-Case Evaluation (`136/136` tests passing):** Reconciled all `250` Phase 11.5 `/inspect` calls into mutually exclusive categories (`190` miss+match, `19` hit+match, `4` miss+zero-match, `37` errors), confirmed `/v1/runs/{runId}` returns `401` without private `runKey`, validated real `/inspect` negative-control behavior (`negative-control-api.test.js`), and evaluated 30 independent cases (`eval-independent-30.js`), finding hard own-content gating regressed `paraphraseR1` (`0.50` -> `0.3333`). Production code retained unchanged; Phase 11.8 should replace hard own-content gating with a soft title-only penalty.
- **Environment variables (`backend/.env.example`):**
  - `HOST=127.0.0.1`, `PORT=8787`, `NODE_ENV=development`
  - `FETCH_TIMEOUT_MS=10000`, `FETCH_MAX_BYTES=4194304`, `FETCH_MAX_REDIRECTS=3`
  - `SEARCH_PROVIDER=`, `TAVILY_API_KEY=`, `SEARCH_API_KEY=`
  - `SMARTSLICE_DIAGNOSTICS=false`

---

## 4. Known Limitations & Remaining Bottlenecks

1. **Upstream third-party blocks (`403`/`429`/timeouts):** Many live web sources returned by Tavily block automated HTTP fetches (e.g., SEC.gov, Statistics Canada, Olympics.com), driving the `missing_fact` count in practice runs.
2. **Table token cutoffs (`too_much_text`):** Tasks like `A1-18`, `A1-20`, and `A1-21` exceed the grader's single-scalar token threshold (`1,936–2,520` tokens) when multiple slices or multi-row windows are opened.
3. **Static HTML only:** Client-side JS SPAs and login-protected pages are not supported.
4. **Volatile cache & `date: null`:** Page cache is process-local; `/open` returns `date: null`.
