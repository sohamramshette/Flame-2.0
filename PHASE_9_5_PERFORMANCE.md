# SmartSlice Phase 9.5 — Performance & Load Evaluation

**Date:** 2026-12-26  
**Machine:** `darwin` `arm64` | `10` CPUs | `16 GB` RAM | Node.js `v24.24.0` (LTS)  
**Benchmark Script:** [eval-performance.js](file:///Users/nishant/Desktop/Flame-2.0/backend/scripts/eval-performance.js)  
**Raw Results:** [performance-results.json](file:///Users/nishant/Desktop/Flame-2.0/backend/scripts/performance-results.json)  
**Summary:** [performance-summary.json](file:///Users/nishant/Desktop/Flame-2.0/backend/scripts/performance-summary.json)  
**Production Code Changes:** None (baseline evaluation only)

---

## 1. Endpoint Latency (`12`-Page Dataset)

| Endpoint | Count | Min (ms) | Avg (ms) | p50 (ms) | p95 (ms) | Max (ms) | Errors |
|---|---:|---:|---:|---:|---:|---:|---:|
| `POST /find` (direct URL) | 12 | 22.32 | 302.00 | 27.42 | 3,094.51 | 3,094.51 | 0 |
| `POST /inspect` (cold cache) | 12 | 202.45 | 1,103.00 | 908.87 | 2,354.06 | 2,354.06 | 0 |
| `POST /inspect` (warm cache) | 12 | 0.60 | **9.95** | **3.38** | 42.78 | 42.78 | 0 |
| `POST /open` (cold cache) | 12 | 196.41 | 1,083.26 | 892.02 | 2,347.32 | 2,347.32 | 0 |
| `POST /open` (warm cache) | 12 | 0.06 | **0.85** | **0.21** | 6.68 | 6.68 | 0 |

- **Cold → Warm speedup:** **`111×`** average on `/inspect` (`1,103.0 ms` → `9.95 ms`), **`1,274×`** average on `/open` (`1,083.3 ms` → `0.85 ms`).

---

## 2. Cache & In-Flight Deduplication Verification

| Check | Result |
|---|---|
| `10` simultaneous cold requests to same URL | **PASS** — `1` actual fetch executed (`deduplicationPassed: true`) |
| Failed fetch caching | **PASS** — not cached (`failedFetchNotCached: true`) |
| Warm concurrency cache hit rate | **`100%`** |
| Cache isolation & TTL expiry | Covered and passing in `tests/page-cache.test.js` |

---

## 3. Concurrency Results (Warm Cached `/inspect`)

| Concurrency | Total Requests | Errors | Error Rate | Elapsed (ms) | Req/sec | Avg (ms) | p95 (ms) | RSS (MB) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `1` | 5 | 0 | `0%` | 88 | 57.1 | 17.49 | 43.54 | 1,186.7 |
| `5` | 25 | 0 | `0%` | 233 | **107.2** | 46.33 | 85.26 | 1,187.3 |
| `10` | 50 | 0 | `0%` | 480 | 104.1 | 95.57 | 111.01 | 1,187.3 |
| `20` | 100 | 0 | `0%` | 980 | 102.0 | 195.29 | 219.41 | 1,187.3 |

- Zero errors across all concurrency levels (`1` → `20`).
- RSS remained completely flat (`+0.6 MB` from `c=1` to `c=20`), confirming zero memory leak under repeated warm requests.

---

## 4. Pipeline Stage Breakdown (`12` Pages Combined)

| Stage | Total (ms) | Share |
|---|---:|---:|
| **HTTP Fetch** (`fetchMs`) | `10,925.3` | **`80.6%`** |
| **Extraction / Readability** (`extractMs`) | `2,174.0` | **`16.0%`** |
| HTML Parsing (`parseMs`) | `301.1` | `2.2%` |
| Tokenization (`tokenizeMs`) | `121.1` | `0.9%` |
| BM25 Ranking (`rankMs`) | `21.1` | `0.2%` |
| Segmentation (`segmentMs`) | `7.6` | `0.1%` |
| JSON Serialization (`serializeMs`) | `0.3` | `0.0%` |

---

## 5. Bottlenecks & Data-Backed Recommendations

1. **External HTTP fetch (`80.6%`):** Dominates cold-cache latency. Warm cache + in-flight deduplication already eliminate repeat fetches.
2. **JSDOM + Readability extraction (`16.0%`):** Largest CPU cost on cold requests (and drives peak RSS after parsing large documents like RFC 9110).
3. **Re-tokenizing cached slices on warm `/inspect`:** Warm `/inspect` plateaus at `~105 req/s` (`9.95 ms` avg vs. `0.85 ms` on `/open`) because `inspectController` re-runs `countTokens()` per slice on every request. Precomputing and caching slice token counts inside `processPage` would raise warm `/inspect` throughput substantially if needed later.

---

## 6. Regression & Contract Verification (`node v24.24.0`)

- **`npm test`:** Verified passing (**86/86**).
- **`npm run build --workspace=frontend`:** Verified passing (Vite `v6.4.6`).
- **Official `run-benchmark.sh` `MODE=check`:** Verified passing (`Engine smoke check passed.`).
- Official `agent-search/1` contract, SSRF protections, byte limits, exact `cl100k_base` counts, and slice openability remain unchanged.

---

## 7. Verdict

**PASS — BASELINE ESTABLISHED**

SmartSlice handles cold fetches in `~1.1 s` avg, warm `/inspect` in **`9.95 ms`** avg (`3.38 ms` p50), warm `/open` in **`0.85 ms`** avg (`0.21 ms` p50), and sustains **`~102–107 req/s`** with **`0%` errors** and flat memory under `20` concurrent warm requests.
