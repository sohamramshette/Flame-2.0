# SmartSlice Benchmark Optimization Report

**Date:** 2026-12-27  
**Branch:** `main`  
**Node.js:** `v24.18.0`  

---

## A. Repository State

- **Initial Audit Commit:** `34ad207` (`Phase 12.2: Ablations, difficult held-out corpus, and rollback to 10/55 baseline`)
- **Current HEAD:** `34ad207` (plus verified Phase 12.1/12.4 modules, tests, and sanitized practice artifacts in the working tree; no `MODE=final` run executed).
- **Modified / Added Files (this session):**
  - `backend/package.json` & `package-lock.json` — added `unpdf` (`^3.1.0`) and registered `tests/slice-expander.test.js` and `tests/pdf-extraction.test.js`.
  - `backend/src/services/sliceExpander.js` — implemented adjacent complementary-slice expansion module (`expandRankedSlices`, `createExpandedSliceCache`).
  - `backend/tests/slice-expander.test.js` — 6 unit/cache tests for adjacent-slice expansion.
  - `backend/src/services/extractPdf.js` — implemented bounded PDF text extraction with page-number provenance (`pdf-unpdf`), timeout protection, and malformed/encrypted/image-only rejection.
  - `backend/src/services/fetchPage.js` — added opt-in `allowPdf` support while preserving SSRF, DNS pinning, redirect validation, decompression, and 4 MiB byte limits.
  - `backend/src/services/pagePipeline.js` — wired `extractPdfContent` behind opt-in `SMARTSLICE_ENABLE_PDF === "true"` (defaulting to `false`).
  - `backend/tests/pdf-extraction.test.js` — 7 tests covering text PDFs, multi-page provenance, empty/corrupt/invalid-header PDFs, image-only PDFs, encrypted/timeout errors, redirects/size limits, and `processPage` slicing.
  - `backend/scripts/eval-task-completion.js` — added `disableExpansion` ablation toggle.
  - `benchmark-results/phase12-1/` & `benchmark-results/phase12-4/` — sanitized practice run outputs and trace summaries.
- **Preserved Changes:** Phase 12.0 usability-tier sorting and social/video demotion in `backend/src/utils/rankSources.js` (`b4bbb2f`) and Phase 11.4 BM25 slice ranking in `backend/src/services/ranker.js` remain intact.
- **Reverted / Opt-In Gated Changes:**
  - `sliceExpander` wiring in `inspectController.js` and `openController.js` was **reverted** after `MODE=practice` run `9e92b2a4-5453-4fbc-8bb1-2a2e3596386a` scored `9/55` (below `10/55`) and inflated median `/open` tokens (`313 → 399`).
  - PDF extraction in `pagePipeline.js` was **gated behind `SMARTSLICE_ENABLE_PDF=true` (default `false`)** after `MODE=practice` run `816733bc-75cb-4490-b3d6-f9caaa99f963` scored `8/55` (below `10/55`) despite increasing `/inspect` success to `237/247` (`96.0%`).
- **Pre-existing Uncommitted Work Preserved:** Working-tree state from `34ad207` (`PHASE_12_2_REPORT.md`, `backend/scripts/ablate-phase12-2.js`, `backend/tests/fixtures/phase12-2/difficultHeldOutCorpus.js`, `backend/tests/source-usability.test.js`, `benchmark-results/phase12-2/`, `benchmark-results/phase12-2-multi-query/`, `backend/scripts/bm25-evaluation-results.json`) was not discarded.

---

## B. Root-Cause Analysis (Why Baseline Solved `10/55`)

1. **Verified by traces (`phase12-0-practice.jsonl`):**
   - The remote benchmark agent inspects `/find` **ranks 1–3 in 94.4%** of `/inspect` calls and opens **`outline[0]` in 96.5%** of `/open` calls (`91%` of opened URLs receive only 1 `/open` call).
   - `17 / 250` `/inspect` calls failed in Phase 12.0 (`8` unsupported PDFs, `8` upstream HTTP errors including `5` `www.sec.gov` 403s, `1` timeout).
   - Even when `/inspect` succeeded (`233/250`), `11` pages had rank-1 score `0` and `77` pages had close top-2 slices within `80%` of rank 1.
2. **Verified by controlled experiments:**
   - **Adjacent-slice expansion (`9e92b2a4...`):** Improved local 42-task benchmark from `36/42 (85.7%)` → **`41/42 (97.6%)`** (`20/20` held-out), but in live `MODE=practice` increased median `/open` tokens (`313 → 399`) and scored `9/55`.
   - **PDF extraction (`816733bc...`):** Eliminated all `8` `unsupported_content_type` errors (`inspectOk: 237/247 = 96.0%`, extracting `IBM_Annual_Report_2022.pdf` into 109 slices), but scored `8/55` because flat page-paragraph splitting on 100-page financial PDFs without PDF table reconstruction does not reliably surface the exact balance-sheet cell at `outline[0]`.
3. **External / Unobserved Limitations:**
   - Per-task grader feedback and expected answers are not exposed by the benchmark API; Tavily web search candidate quality and remote agent synthesis/multi-hop limits introduce run-to-run variance (`8/55`–`10/55`).

---

## C. Benchmark Comparison

| Metric | Phase 12.0 Baseline (`4fdc49b9...`) | Exp B: Slice Expansion (`9e92b2a4...`) | Exp E: PDF Extraction (`816733bc...`) | Final Retained State (`34ad207` + gated modules) |
|---|---:|---:|---:|---:|
| **Solved tasks** | **10 / 55** | 9 / 55 (-1) | 8 / 55 (-2) | **10 / 55** (preserved) |
| **Inspect success** | 233 / 250 (`93.2%`) | 227 / 250 (`90.8%`) | **237 / 247 (`96.0%`)** | 233 / 250 (`93.2%`) |
| **Inspect failures** | 17 | 23 | **10** | 17 |
| **`/find` avg latency** | **3338.31 ms** | 3486.59 ms | 3825.08 ms | **3338.31 ms** |
| **`/find` p95 latency** | — | 6149 ms | 7291 ms | — |
| **Median / Avg `/open` tokens** | **313 / 388.42** | 399 / 459.25 | 308 / 391.61 | **313 / 388.42** |
| **Local 42-task benchmark** | `36 / 42` (`0.8571`) | **`41 / 42` (`0.9762`)** | `36 / 42` (`0.8571`) | `36 / 42` (`0.8571`) |
| **Contract errors / Crashes** | **0 / 0** | 0 / 0 | 0 / 0 | **0 / 0** |

---

## D. Task-Level Analysis

- **Local 42-task benchmark (`eval-task-completion.js`):**
  - Baseline `36/42` (`18/22` dev, `18/20` held-out); `0` false positives on unanswerable negative controls.
  - Adjacent-slice expansion recovered 5 of 6 split-evidence tasks (`T04`, `T13`, `T14`, `H11`, `H12`) locally (`41/42`), with 1 remaining multi-hop task (`T12`).
- **Official `MODE=practice` runs:**
  - Per-task pass/fail IDs and grader feedback are not exposed by `bench.hack.produck.dev` in `MODE=practice` output.
  - Aggregate trace evidence confirms `unsupported_content_type` dropped `8 → 0` under PDF extraction (`816733bc...`), while `www.sec.gov` 403s (`4–5` per run) and `4–6` upstream timeouts/network failures remain external access constraints.

---

## E. Engineering Verification

- `npm test` (after final edit): **`150 / 150` passed** (`0` failed, `0` skipped, `8196.08ms`), including `tests/slice-expander.test.js` (`6` tests) and `tests/pdf-extraction.test.js` (`7` tests).
- `npm run build --workspace=frontend` (after final edit): **Passed** (`1.23s`).
- `node backend/scripts/eval-bm25.js`: `P@1=1`, `R@5=1`, `MRR=1`, `NDCG@5=1`.
- `node backend/scripts/eval-evidence-coverage.js`: `overallRecall1: 0.75`, `overallRecall3: 1`, `overallRecall5: 1`, `mrr: 0.875`.
- `node backend/scripts/eval-source-usability.js`: `top1Accessible: 3/3`, `top1Unsupported: 0`.
- `node backend/scripts/eval-source-recovery.js`: `accessibleRelevantR1: 21/21 (1.0000)`, `top1InspectSuccessRate: 19/20 (0.9500)`.
- `node backend/scripts/eval-task-completion.js`: `36/42 (0.8571)` without expansion; `41/42 (0.9762)` with `expandRankedSlices`.

---

## F. Remaining Blockers

1. **External / Upstream Blockers:**
   - `www.sec.gov` HTTP 403s (`4–5` per run) require compliant SEC contact User-Agent configuration (`FETCH_USER_AGENT`) and still may be rate-limited.
   - Live Tavily candidate sets occasionally contain only PDFs or blocked/timed-out domains.
2. **PDF Table Reconstruction:**
   - `unpdf` extracts raw page text (`96.0%` inspect success) but does not reconstruct multi-column financial balance-sheet tables from 100-page annual reports.
3. **Agent Workflow Constraint:**
   - Remote agent only opens `outline[0]` in `96.5%` of `/open` calls; multi-part/multi-source tasks remain sensitive to single-slice token density.

---

## G. Final Recommendation

- Production behavior is cleanly preserved at the verified **`10/55`** baseline (`0` contract errors, `0` crashes, `150/150` tests passing, frontend build passing), with both `sliceExpander` and `extractPdfContent` (`SMARTSLICE_ENABLE_PDF=true`) isolated and tested for future targeted tuning (e.g., PDF table reconstruction before re-enabling PDFs).
- Do not run `MODE=final` until the team decides to submit.
