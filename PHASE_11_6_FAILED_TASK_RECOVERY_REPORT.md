# SmartSlice Phase 11.6 — Failed Task Audit, Evaluation Correction & Ranker Ablation Report

**Date:** 2026-12-27  
**Baseline Commit:** `5c9ce65` (`feat(observability): add Phase 11.1/11.2 structured tracing and failure audit`)  
**Phase 11.5 Reference Run ID:** `daeca50d-669e-4700-b117-52eebc286d62` (`7 / 55` solved, `2m 23s`, `0` contract errors/crashes)  
**Phase 11.6 Official Benchmark:** **Skipped** (per Step 7: no speculative production retrieval change was justified without remote per-task failure labels)

---

## 1. Baseline & Runner Exit-Code Verification

- **Verified Baseline:** `5c9ce65` with uncommitted Phase 11.4–11.5 changes.
- **Phase 11.5 Terminal Status:** `grading: 55 of 55 tasks played`, `solved 7 of 55`.
- **Why PowerShell Reported Exit Code 1:** `run-benchmark.sh` completed all 55 tasks cleanly, but `node backend/src/server.js` logs upstream fetch warnings (e.g., `The webpage server returned HTTP 403.`) to `stderr`, and the `EXIT` trap (`kill -- "-$engine_pid"`) under Windows Git Bash + PowerShell `2>&1 | ForEach-Object` surfaces `NativeCommandError` / exit code 1 after grading finishes.

---

## 2. Task-Level Failure Audit (All 55 Tasks)

Because `run-benchmark.sh` dispatches concurrent calls without task IDs and prints only aggregate `solved 7 of 55` locally, individual `Task ID`s and per-task solved/unsolved outcomes cannot be reconstructed from local traces alone (`Task ID: unknown`). However, the `555` trace records in `backend/logs/phase11-5-practice.jsonl` (`86` `/find`, `250` `/inspect`, `219` `/open`) establish the exact operational breakdown:

| Audit Group / Category | Count | `/find` / `/inspect` / `/open` Evidence | Confidence |
| --- | ---: | --- | --- |
| **Source inaccessible (Category 2)** | `24` `/inspect` calls | `19` HTTP `403`, `1` `404`, `1` `406`, `1` `upstream_timeout`, `1` `dns_resolution_failed`, `1` `network_error` (`3` total `network_error`) | Confirmed (trace) |
| **Unsupported content / oversized (Category 2/3)** | `9` `/inspect` calls | `7` `unsupported_content_type` (non-HTML/PDF), `2` `response_too_large` (`> 4 MiB`) | Confirmed (trace) |
| **Extraction failure (Category 3)** | `2` `/inspect` calls | `2` `no_readable_content` | Confirmed (trace) |
| **Network errors (Category 2)** | `2` additional `/inspect` calls | `3` total `network_error` | Confirmed (trace) |
| **Zero-match `/inspect` (Category 1/5)** | `4` `/inspect` calls | `rankingScores[0] === 0` (accessible page had 0 query-term matches) | Confirmed (trace) |
| **Successful `/inspect` -> `/open` (Solved + Remaining Unsolved)** | `209` `/inspect` calls (`219` `/open`s) | `209` `/inspect`s with `score > 0`, `0` missing slice IDs, `0` truncated opens, `37` URLs had `> 1` `/open` | Confirmed (calls); **Unknown** per-task outcome |
| **Task-level solved vs. unsolved (`7` solved / `48` unsolved)** | `55` tasks | Aggregate `7/55` confirmed; per-task IDs & grader labels (`missing_fact`, `wrong_value`, `too_much_text`, `wrong_order`) require remote run view | **Unknown** (not exposed locally) |

---

## 3. Corrected Evidence Evaluation Semantics (`eval-evidence-coverage.js`)

- **Fixed Denominator Bug:** Separated `positiveCases` (`8` cases: numerical, table, quotation, entity, multi-evidence, plus `3` new paraphrase/synonym cases) from `negativeCases` (`1` negative control) so negative controls no longer dilute `Recall@1/3/5`.
- **New Metrics Added:** `MRR`, `paraphraseRecall1`, `negativeControlRejection` (fraction of negative controls with `topScore === 0`), and `negativeIrrelevantTokens`.
- **3 New Paraphrase/Synonym Fixtures:**
  1. `paraphrase-compensation` (`chief executive` / `annual salary` <-> `CEO` / `base pay`)
  2. `paraphrase-timeout` (`maximum request duration` / `aborting` <-> `timeout` / `terminated after 10 seconds`)
  3. `paraphrase-headcount` (`employees` / `year-end 2023` <-> `staff` / `personnel` / `December 31, 2023`)

---

## 4. Four-Way Ranker Ablation (`backend/scripts/ablate-ranker.js`)

| Variant | Recall@1 | Recall@3 | Recall@5 | MRR | Paraphrase R@1 | Irrelevant Tokens | Neg-Control Rejection |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **A: Phase 11.4 baseline** | `0.75` | `1.0` | `1.0` | `0.875` | `0.6667` | `100` | **`0.0`** |
| **B: Own-content gating only** | `0.75` | `1.0` | `1.0` | `0.875` | `0.6667` | `100` | **`1.0`** |
| **C: Entity/year boost only** | `0.75` | `1.0` | `1.0` | `0.875` | `0.6667` | `100` | **`0.0`** |
| **D: Combined Phase 11.5** | `0.75` | `1.0` | `1.0` | `0.875` | `0.6667` | `100` | **`1.0`** |

**Conclusion:** Own-content gating (`ownMatchedCount === 0 -> score = 0`) is genuinely beneficial (eliminating false-positive `pageTitle`-only matches on negative controls with zero positive-case regressions).

---

## 5. Production Decision & Verification Results

- **Production Change:** Kept the validated Phase 11.5 ranker unchanged (no speculative ranking tweak added; Step 7 official benchmark skipped to preserve practice quota until remote per-task labels are inspected).
- **`npm test`:** **131 / 131 passed** (`0` failed, `0` skipped, `5749.48ms`).
- **`npm run build --workspace=frontend`:** Passed (`vite build`).
- **`eval-bm25.js`:** `P@1=1`, `R@5=1`, `MRR=1`, `NDCG@5=1`.
- **`eval-source-usability.js`:** `top1Accessible: 3/4` (`1` all-blocked fallback).
- **`eval-evidence-coverage.js` & `ablate-ranker.js`:** `overallRecall1: 0.75`, `overallRecall3: 1.0`, `overallRecall5: 1.0`, `mrr: 0.875`, `negativeControlRejection: 1.0`.

---

## 6. Files Created and Modified in Phase 11.6

- **Created:** `backend/scripts/ablate-ranker.js`, `PHASE_11_6_FAILED_TASK_RECOVERY_REPORT.md`
- **Modified:** `backend/tests/fixtures/phase11-5/evidenceCorpus.js`, `backend/scripts/eval-evidence-coverage.js`, `backend/tests/phase11-5-evidence.test.js`, `PROJECT_BRAIN.md`
