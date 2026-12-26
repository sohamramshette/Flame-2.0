# SmartSlice Phase 11.4 — Source Usability & Authoritative Fallback Report

**Date:** 2026-12-27  
**Baseline Commit:** `5c9ce65` (`feat(observability): add Phase 11.1/11.2 structured tracing and failure audit`)  
**Official Practice Run ID:** `6f919fe0-0c11-4041-9c30-103d5c921b86` *(private resume key redacted)*  
**Duration:** `4m 37s`  
**Contract Errors / Crashes:** `0`

---

## 1. Files Created and Modified

- **Created:**
  - `backend/src/services/sourceUsability.js` — Bounded concurrent candidate preflight (`maxCandidates=5`, `concurrency=3`, `timeoutMs=1800`, `128 KiB` bounded `GET` via `fetchPage`), usability state classifier (`accessible_html`, `unsupported_content`, `upstream_forbidden`, `upstream_not_found`, `rate_limited`, `dns_failure`, `timeout`, `network_failure`, `unknown`), and `60s` LRU usability cache with in-flight deduplication.
  - `backend/tests/source-usability.test.js` — 6 offline tests covering `403`/PDF alternatives, misleading `.pdf` HTML pages, transient `429`/`503` recovery without domain blacklisting, fallback preservation, `source.search_url` preservation, and bounded concurrency + SSRF protection.
  - `backend/scripts/eval-source-usability.js` — Offline source-usability evaluation corpus.
  - `benchmark-results/phase11-4/` — Sanitized trace summary (`trace-summary.json`, `trace-summary.md`, `metadata.json`, `benchmark-output.txt`).
  - `PHASE_11_4_SOURCE_USABILITY_REPORT.md` — This report.
- **Modified:**
  - `backend/src/utils/rankSources.js` — Added deterministic usability score adjustments (`accessible_html: +2.5`, `rate_limited/timeout/network_failure: -2.0`, `upstream_forbidden/not_found/dns_failure: -4.0`, `unsupported_content: -5.0`).
  - `backend/src/services/discoveryService.js` — Replaced sequential shift-until-one-succeeds loop with bounded concurrent preflight + usability-aware re-ranking for configured general search (preserving `source.search_url` and `direct_url` untouched).
  - `backend/.env.example`, `backend/package.json`, `backend/tests/discovery.test.js`, `PROJECT_BRAIN.md`.

---

## 2. Security Considerations

- All preflight probes run through `fetchPage` (or injected `processPage`), preserving Phase 2 SSRF validation, DNS pinning, port `80`/`443` restriction, and redirect validation.
- No anti-bot evasion, CAPTCHA bypass, or browser identity spoofing was added; `FETCH_USER_AGENT` remains configurable via environment variables without hardcoding private participant details.
- Transient `429`/`503` failures expire after `60s` (`DEFAULT_CACHE_TTL_MS = 60000`) and never permanently blacklist domains.

---

## 3. Offline Verification & Evaluation Results

- **`npm test`:** **128 / 128 passed** (`0` failed, `0` skipped, `4939.30ms`).
- **`npm run build --workspace=frontend`:** Passed (`101` modules, `1.01s`).
- **`node backend/scripts/eval-bm25.js`:** `k1=1.5, b=0.75` `P@1=1`, `R@5=1`, `MRR=1`, `NDCG@5=1` (zero regressions).
- **`node backend/scripts/eval-source-usability.js`:**
  - Before: `top1Accessible: 0`, `top1Blocked: 3`, `top1Unsupported: 1`
  - After: `top1Accessible: 3`, `top1Blocked: 1` (all-blocked fallback case), `top1Unsupported: 0`
  - `avgLatencyMs: 0.59`, `medianLatencyMs: 0.31`, `avgProbesPerQuery: 2`

---

## 4. Official `MODE=practice` Benchmark Comparison (Phase 11.3 vs. Phase 11.4)

| Metric | Phase 11.3 (`a7ee6fe4...`) | Phase 11.4 (`6f919fe0...`) | Delta |
| --- | ---: | ---: | --- |
| **Solved Tasks** | `5 / 55` | **`7 / 55`** | **`+2` (+40%)** |
| **`/inspect` HTTP 200** | `128 / 250` (`51.2%`) | **`207 / 250` (`82.8%`)** | **`+79` (+31.6 pp)** |
| **`/inspect` Total Errors** | `56 / 250` (`22.4%`) | **`35 / 250` (`14.0%`)** | **`-21` (-37.5%)** |
| **`/inspect` HTTP 403** | `27` | **`16`** | **`-11` (-40.7%)** |
| **`unsupported_content_type`** | `13` | **`8`** | **`-5` (-38.5%)** |
| **`dns_resolution_failed`** | `4` | **`0`** | **`-4` (-100%)** |
| **`/find` Avg Latency** | `2137.74 ms` | **`1932.60 ms`** | **`-205.14 ms`** |
| **`/inspect` Avg Latency** | `776.83 ms` | `935.21 ms` | `+158.38 ms` (more pages fetched `200`) |
| **`/open` Calls** | `200` | **`221`** | **`+21` opens** |
| **`/open` Avg Latency** | `1.63 ms` | `1.74 ms` | `+0.11 ms` |
| **Per-Slice `/open` Tokens** | Median `275` / Avg `353.22` | Median `300` / Avg `369.75` | `+25` median |
| **Contract Errors / Crashes** | `0` | **`0`** | Clean |

---

## 5. Remaining Limitations & Recommended Phase 11.5

- **Remaining `/inspect` failures (`35/250`):** `16` HTTP `403`s (all-blocked queries where no accessible HTML alternative existed in Tavily's top 10), `8` `unsupported_content_type`, `3` `network_error`, `2` `response_too_large`, `2` `no_readable_content`, `2` `upstream_timeout`.
- **Recommended Phase 11.5:** Investigate why `207` `/inspect` HTTP `200` responses and `221` `/open` calls still yielded `7/55` solved — specifically examining whether **retrieval/ranking/table-slicing** or **Tavily query formulation / snippet relevance** is now the primary bottleneck now that source usability is `82.8%`.
