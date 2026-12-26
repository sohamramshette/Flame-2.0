# SmartSlice Phase 11.7 — Official Result Recovery, Trace Accounting & 30-Case Evaluation Report

**Date:** 2026-12-27  
**Baseline Commit:** `c26153d`  
**Production Code Changes:** None (retained existing production code per Step 6; skipped official benchmark per Step 7)

---

## 1. Official Per-Task Result Recovery Attempts (Step 2)

- **Documented Endpoints Checked:**
  - `GET https://bench.hack.produck.dev/v1/runs/daeca50d-669e-4700-b117-52eebc286d62` (without `runKey`) -> HTTP `401` (`Authorization: Bearer <runKey>` required).
  - `GET https://bench.hack.produck.dev/v1/leaderboard/flame` -> HTTP `200` (public aggregate leaderboard only; no per-task breakdown).
- **Limitation:** Both Phase 11.4 (`6f919fe0-0c11-4041-9c30-103d5c921b86`) and Phase 11.5 (`daeca50d-669e-4700-b117-52eebc286d62`) had their private `runKey` redacted before local storage. Without `runKey`, per-task solved/unsolved IDs and grader failure labels cannot be recovered from the remote API.

---

## 2. Exact Reconciliation of All `250` Phase 11.5 `/inspect` Calls (Step 3)

From `backend/logs/phase11-5-practice.jsonl` (`86` `/find`, `250` `/inspect`, `219` `/open`), partitioned into **mutually exclusive** categories summing to **`250`**:

| Mutually Exclusive Category | Count | HTTP Status / Cache | Notes |
| --- | ---: | --- | --- |
| `success_cache_miss_with_match` | `190` | `200` / miss | Extraction + BM25 `score > 0` |
| `success_cache_hit_with_match` | `19` | `null` / hit | Cached + BM25 `score > 0` |
| `success_cache_miss_zero_match` | `4` | `200` / miss | Extraction succeeded, BM25 `score === 0` (overlaps `213` successful `/inspect`s) |
| `success_cache_hit_zero_match` | `0` | `null` / hit | — |
| `error_upstream_403` | `19` | `403` | Upstream access denied |
| `error_upstream_404` | `1` | `404` | Upstream not found |
| `error_upstream_406` | `1` | `406` | Upstream not acceptable |
| `error_unsupported_content_type` | `7` | `200` | Non-HTML/PDF rejected |
| `error_response_too_large` | `2` | `200` | Exceeded `4 MiB` |
| `error_no_readable_content` | `2` | `200` | Extraction yielded 0 blocks |
| `error_upstream_timeout` | `1` | `null` | Exceeded `10s` |
| `error_network_error` | `3` | `null` | Connection failure |
| `error_dns_resolution_failed` | `1` | `null` | DNS lookup failed |
| **Total** | **`250`** | — | Exact sum = `250` |

**Process Exit Codes:** `node backend/src/server.js` runs cleanly (`GET /api/health` `200`); `run-benchmark.sh` completed `grading: 55 of 55 tasks played` and printed `solved 7 of 55`. PowerShell's `2>&1 | ForEach-Object` reported exit code `1` due to `stderr` warnings (`The webpage server returned HTTP 403.`) treated as `NativeCommandError`.

---

## 3. Real Negative-Control `/inspect` Behavior (Step 4)

Verified in [backend/tests/negative-control-api.test.js](file:///c:/Users/lenovo/OneDrive/Desktop/Projects/Flame%202.0/Flame-2.0/backend/tests/negative-control-api.test.js):
- When all slices are irrelevant, `rankSlices` scores every slice `0`, and `/inspect` **still returns all slices** in `outline` (preserving `agent-search/1` page-outline semantics).
- Title-only matches receive `score === 0` in `rankSlices`.
- Matching entity + year outranks wrong entity or wrong year.

---

## 4. Expanded 30-Case Independent Evaluation (`eval-independent-30.js`, Step 5)

Evaluated `26` positive cases (`6` numerical, `6` table, `6` paraphrase, `4` multi-evidence, `4` adversarial) + `4` negative controls:

| Variant | R@1 (Pos) | R@3 (Pos) | R@5 (Pos) | MRR | Paraphrase R@1 | Irrelevant Tokens | Neg-Control Rejection |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **A: Phase 11.4 baseline** | **`0.7308`** | `1.0` | `1.0` | **`0.8654`** | **`0.5000`** | **`312`** | `0.0` |
| **B: Own-content gating only** | `0.6923` | `1.0` | `1.0` | `0.8462` | `0.3333` | `416` | `1.0` |
| **C: Entity/year boost only** | **`0.7308`** | `1.0` | `1.0` | **`0.8654`** | **`0.5000`** | **`312`** | `0.0` |
| **D: Combined Phase 11.5** | `0.6923` | `1.0` | `1.0` | `0.8462` | `0.3333` | `416` | `1.0` |

**Key Finding:** Hard own-content gating (`score = 0` when `ownMatchedCount === 0`) **regressed** `paraphraseR1` (`0.50` -> `0.3333`) and `recall1` (`0.7308` -> `0.6923`) because it suppressed BM25 length-normalization tie-breaking when `pageTitle` matched. Replacing hard gating with a softer title-only penalty (`* 0.1` instead of `0`) is recommended for Phase 11.8.

---

### 5. Verification Results

- **`npm test`:** **136 / 136 passed** (`0` failed, `0` skipped, `6616.63ms`).
- **`npm run build --workspace=frontend`:** Passed (`101` modules, `1.14s`).
- **`eval-bm25.js`, `eval-source-usability.js`, `eval-evidence-coverage.js`, `ablate-ranker.js`, `eval-independent-30.js`:** All passed cleanly.
