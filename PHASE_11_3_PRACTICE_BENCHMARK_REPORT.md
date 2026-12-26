# SmartSlice Phase 11.3 — Authorized Practice Benchmark Execution Report

**Date:** 2026-12-27  
**Commit SHA:** `5c9ce65` (`feat(observability): add Phase 11.1/11.2 structured tracing and failure audit`)  
**Benchmark Actually Executed?** **Yes** (`MODE=practice`, `SMARTSLICE_TRACE=true`)  
**Official Run ID:** `a7ee6fe4-2587-4ffc-b2bc-bbb965541780` *(private resume key redacted)*  
**Duration:** `2m 48s`  
**Production Behavior Changes:** None

---

## 1. Official Score & Baseline Comparison

| Metric | Phase 10.4 Baseline | Phase 10.8 Documented Run | Phase 11.3 Traced Run |
| --- | --- | --- | --- |
| Official Run ID | — | `3ad39922-5a9f-483e-9343-3d3b4ef7b2f2` | `a7ee6fe4-2587-4ffc-b2bc-bbb965541780` |
| Solved Tasks | `2 / 55` | `5 / 55` | **`5 / 55`** |
| Task-level Median Tokens (Grader) | `4,563` | `2,524` | *Not printed by CLI runner* |
| Per-Slice `/open` Tokens (Trace) | — | — | **Median `275` / Avg `353.22`** (`200` opens) |
| Contract Errors / Engine Crashes | `0` | `0` | **`0`** |

- **Note on CLI output:** `run-benchmark.sh` prints `grading: 55 of 55 tasks played` and `solved 5 of 55` locally; per-task solved/unsolved IDs and grader failure labels reside on the remote benchmark run view.

---

## 2. Sanitized Trace Summary (`536` Total Requests)

Source: `benchmark-results/phase11-3/trace-summary.json` & `trace-summary.md` (raw trace retained locally in gitignored `backend/logs/phase11-3-practice.jsonl`).

- **Endpoint Counts:** `/find`: `86` | `/inspect`: `250` | `/open`: `200`
- **Cache Hit Rate:** **`41.2%`** (`80` hits / `114` misses)
- **Average Latency:** overall **`705.93 ms`** (`/find`: `2137.74 ms`, `/inspect`: `776.83 ms`, `/open`: **`1.63 ms`**)
- **Zero-Defect Contract Indicators:**
  - Empty `/find` responses: **`0`**
  - Empty `/inspect` outlines: **`0`**
  - Missing `slice_id`s on `/open`: **`0`**
  - Truncated `/open` responses: **`0`**
- **Source Rejections:** `credentialed_url`: `3`
- **Warnings:** `other`: `92`

### Error Counts by Category (`56` Total Errors Across `250` `/inspect` Calls)

| Error Category | Count | HTTP Status / Detail |
| --- | ---: | --- |
| `upstream_http_error` | `32` | `403`: `27`, `404`: `3`, `429`: `1`, `456`: `1` |
| `unsupported_content_type` | `13` | Non-HTML responses (e.g., PDFs) returned by Tavily |
| `network_error` | `5` | Connection failures |
| `dns_resolution_failed` | `4` | Unresolvable hostnames |
| `upstream_timeout` | `1` | Exceeded `10s` timeout |
| `response_too_large` | `1` | Exceeded `4 MiB` limit |

### Top Failing Domains

- `www.sec.gov`: `5`
- `baike.baidu.com`: `2`
- `rinconeducativo.org`: `2`
- `www.producthunt.com`: `2`
- `brainly.com`, `businessmodelcanvastemplate.com`, `ca.investing.com`, `data.fca.org.uk`, `face.meei.harvard.edu`, `fastcalc.us`: `1` each

---

## 3. Trace Limitations

- `run-benchmark.sh` dispatches concurrent calls without task IDs, so endpoint traces cannot be deterministically grouped into individual benchmark tasks or linked to per-task grader labels without the remote run breakdown.

---

## 4. Evidence-Supported Optimization Priorities

1. **Priority 1 — Filter / Deprioritize `403`-Blocking & Non-HTML (`PDF`) Sources in `/find` (`45` of `56` `/inspect` errors!):**
   - `27` HTTP `403`s + `13` `unsupported_content_type` (non-HTML/PDF) = **71.4% of all `/inspect` failures** (`40 / 56`).
   - Extending `/find` preflight (`MAX_SOURCE_PREFLIGHT_ATTEMPTS`) or filtering `.pdf` URLs in `configuredSearchProvider` / `rankSources` before returning top results will directly prevent the benchmark agent from wasting `/inspect` calls on `403`/PDF URLs.
2. **Priority 2 — `www.sec.gov` & Primary Filing Access (`5` failures):**
   - `www.sec.gov` requires a compliant `User-Agent` contact string per SEC EDGAR fair-access policy (or alternative public mirror/filing sources in Tavily).
3. **Priority 3 — Cache & Latency:**
   - Warm `/open` latency is **`1.63 ms`** with a **`41.2%`** `/inspect` cache hit rate and `0` missing slice IDs, confirming Phase 6 caching and Phase 4/5 slice ID stability are working reliably under live concurrent load.
