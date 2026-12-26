# SmartSlice Phase 11.1 — Benchmark Observability & Reproducible Failure Analysis

**Date:** 2026-12-27  
**Baseline Commit:** `67035cd766cc3ce0174abc9fb912e224e32f9b78` (`feat: add phase 10 discovery reliability audit reports and search diagnostics backend services`)  
**Runtime:** Node.js `v24.18.0` | Express `5.1.0` | React `19.0.0` | Vite `6.4.6`  
**Production Behavior Changes:** None (BM25 ranking, extraction, segmentation, source ranking, caching, token budgets, and `agent-search/1` response schemas are completely unchanged).

---

## 1. Files Created and Modified

- **Created:**
  - `backend/src/utils/traceLogger.js` — Opt-in (`SMARTSLICE_TRACE=true`) structured JSONL request tracer with URL credential/query-param redaction, query URL redaction, and `5 MiB` file rotation (`SMARTSLICE_TRACE_MAX_BYTES`).
  - `backend/src/utils/classifyFailure.js` — Evidence-based failure classifier (`discovery_failure`, `source_access_failure`, `extraction_failure`, `ranking_failure`, `slice_selection_failure`, `table_integrity_failure`, `token_budget_failure`, `source_selection_failure`, `unknown`).
  - `backend/scripts/analyze-benchmark-traces.js` — CLI and programmatic trace analyzer producing JSON and Markdown summaries.
  - `backend/tests/fixtures/phase11-1/` — 8 deterministic offline regression fixtures (`accessible-evidence.html`, `irrelevant-sections.html`, `large-financial-table.html`, `exact-quotation.html`, `multiple-evidence-sections.html`, `inaccessible-upstream.json`, `missing-slice-id.json`, `truncated-content.html`).
  - `backend/tests/trace-observability.test.js` — Offline tests for default-off tracing, credential/URL redaction, rotation, controller instrumentation, analyzer, and failure classification.
  - `PHASE_11_1_BENCHMARK_OBSERVABILITY_REPORT.md` — This report.
- **Modified:**
  - `backend/src/controllers/findController.js`, `inspectController.js`, `openController.js` — Emits structured traces only when `SMARTSLICE_TRACE=true`.
  - `backend/src/services/discoveryService.js`, `pagePipeline.js` — Passes optional `onTrace` metadata when tracing is enabled.
  - `backend/package.json` — Added `tests/trace-observability.test.js` to `npm test`.
  - `PROJECT_BRAIN.md` — Updated with Phase 11.1 observability & analysis details.

---

## 2. Trace Coverage

When `SMARTSLICE_TRACE=true` (disabled by default):
- **`/find`:** `traceId`, `normalizedQuery` (with embedded URL secrets redacted), `role`, `freshness`, `provider`, `candidateCount`, `selectedUrls` (sanitized), `rankingPositions`, `rejectionReasons`, `durationMs`, `errorCategory`.
- **`/inspect`:** `traceId`, `query`, `sourceUrl` (sanitized), `fetchStatus`, `fetchDurationMs`, `extractionMethod`, `blockCount`, `sliceCount`, `cacheStatus` (`hit`/`miss`/`error`), `rankedSliceIds`, `sliceKinds`, `sliceTokenCounts`, `rankingScores`, `warnings`, `durationMs`, `errorCategory`.
- **`/open`:** `traceId`, `sourceUrl` (sanitized), `requestedSliceId`, `sliceFound`, `sliceKind`, `contentLength`, `tokenCount`, `truncated`, `warningCodes`, `durationMs`, `errorCategory`.

Authorization headers, cookies, `account` objects, API keys, full HTML, and full slice content are never logged.

---

## 3. Test & Evaluation Results

- **`npm test`:** **121 / 121 passed** (`0` failed, `0` skipped; up from 116 baseline tests with 5 new Phase 11.1 observability tests).
- **`npm run build --workspace=frontend`:** Passed cleanly.
- **Offline BM25 evaluation (`backend/scripts/eval-bm25.js`):** Default `k1=1.5, b=0.75` achieved `P@1=1`, `R@5=1`, `MRR=1`, `NDCG@5=1` (unchanged from baseline).
- **Offline aggregate-intent evaluation (`backend/scripts/evaluate-aggregate-intent.js`):** Baseline `All (n=23)` `P@1=0.8696`, `MRR=0.9193`, `Recall@5=0.9565` (unchanged from baseline).

---

## 4. Benchmark Execution Status

- **Official remote practice benchmark (`MODE=practice`):** **NOT RUN** in this environment because `.env` / `backend/.env` and participant authorization (`NAME`, `TEAM_NAME`, `EMAIL`, `TAVILY_API_KEY`) are not present locally.
- **How to run with tracing enabled (for an authorized team member):**
  ```bash
  export SMARTSLICE_TRACE=true
  export SMARTSLICE_TRACE_FILE=backend/logs/practice-traces.jsonl
  export MODE=practice
  export ENGINE_CMD="node backend/src/server.js"
  export PORT=8787
  export NAME="Your name"
  export TEAM_NAME="Your team"
  export EMAIL="you@example.com"
  export ENGINE_NAME="SmartSlice"
  bash run-benchmark.sh
  ```
  After the run, analyze the trace file:
  ```bash
  node backend/scripts/analyze-benchmark-traces.js backend/logs/practice-traces.jsonl
  ```

---

## 5. Failure Distribution, Confirmed Root Causes & Unconfirmed Hypotheses

- **Last recorded practice baseline (Phase 10.8, 5/55 solved):** 37 `missing_fact`, 4 `wrong_value`, 3 `too_much_text`, 3 `wrong_order`, 2 `wrong_source`, 1 `planted_text`.
- **Confirmed root causes (from Phases 10.14–10.15 traces):** Upstream `403` blocks (SEC.gov, Statistics Canada), `10s` request timeout (Olympics.com), DNS failure on preview hosts, and one confirmed slice-ranking miss on `Ukraine total medals Sydney 2000 Olympics` (Weightlifting ranked #1 vs. Bronze #5).
- **Unconfirmed hypotheses:** The remaining 30+ `missing_fact`, `wrong_value`, and `wrong_order` outcomes lack saved per-task traces and are classified as `unknown` (`insufficient_evidence`) until a traced `MODE=practice` run is executed.

---

## 6. Limitations & Recommended Phase 11.2 Work

- **Limitations:** Tracing is local JSONL with a single `.1` rotation backup; correlation across `/find -> /inspect -> /open` relies on timestamp/URL/query proximity because `agent-search/1` does not include a caller-supplied task ID header.
- **Recommended Phase 11.2:** Run one traced `MODE=practice` benchmark using the commands above, generate the trace analysis report, and prioritize fixes strictly by measured `failureCategory` counts.
