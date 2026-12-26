# SmartSlice Phase 11.8 — Restored BM25 Baseline & Soft Title-Only Penalty Ablation

**Date:** 2026-12-27  
**Baseline Commit:** `e01019c`  
**Restored Ranker Source:** `git checkout 5c9ce65 -- backend/src/services/ranker.js` (exact Phase 11.4 BM25)  
**Official Benchmark:** **Skipped** (per Step 8: restoring Phase 11.4 BM25 recovers the baseline rather than introducing a new candidate exceeding it)

---

## 1. Verified Baseline & Git Comparison

- Confirmed `HEAD` at `e01019c` and restored `backend/src/services/ranker.js` to the exact `5c9ce65` Phase 11.4 implementation, removing Phase 11.5 hard own-content gating (`ownMatchedCount === 0 -> score = 0`) and entity/year boost (`+0.6 * ...`).
- BM25 parameters (`k1 = 1.5`, `b = 0.75`), field weights (`pageTitle: 1`, `heading: 3`, `headingPath: 2`, `body: 1`, `tableHeader: 2`, `codeId: 1.5`), length normalization, quoted-phrase bonus (`+1.5`), numeric bonus (`+0.35`), review-heading penalty (`-0.4`), and `originalPosition` tie-breaking are identical to Phase 11.4.

---

## 2. Corrected Negative-Control Metric Definitions (Step 4)

Because `/inspect` returns all slices in `outline` per `agent-search/1`:
- `zeroScoreRate`: fraction of negative-control slices receiving `score === 0` internally.
- `outlineRejectionRate`: `0/0 (0.0000)` — `/inspect` retains all slices in `outline`.
- `irrelevantTop1Rate`: fraction of negative controls where an irrelevant slice has `score > 0` at rank 1.
- `irrelevantTokens`: total tokens in irrelevant slices encountered before all expected phrases are covered on positive cases.
- `positiveRecall@K`: Recall@K computed strictly over positive cases (`26` in `independent_30`, `8` in `phase11_5_corpus`).

---

## 3. Full Penalty-Factor Ablation (`backend/scripts/eval-soft-penalty.js`)

Evaluated across `original18` (`18` queries), `phase11_5_corpus` (`8` pos + `1` neg), and `independent_30` (`26` pos + `4` neg):

| Variant | Original 18 Top-1 | Phase 11.5 R@1 | Indep 30 R@1 | Indep 30 MRR | Indep 30 Paraphrase R@1 | Indep 30 Irrel. Tokens | Zero-Score Rate (Neg) |
| --- | --- | --- | --- | --- | --- | ---: | --- |
| **`1.0` (Phase 11.4 BM25)** | `18/18 (1.0)` | `6/8 (0.75)` | **`19/26 (0.7308)`** | **`0.8654`** | **`3/6 (0.5000)`** | **`312`** | `0/4 (0.0)` |
| **`0.9` (mild soft)** | `18/18 (1.0)` | `6/8 (0.75)` | `19/26 (0.7308)` | `0.8654` | `3/6 (0.5000)` | `312` | `0/4 (0.0)` |
| **`0.75` (moderate soft)** | `18/18 (1.0)` | `6/8 (0.75)` | `19/26 (0.7308)` | `0.8654` | `3/6 (0.5000)` | `312` | `0/4 (0.0)` |
| **`0.5` (strong soft)** | `18/18 (1.0)` | `6/8 (0.75)` | `19/26 (0.7308)` | `0.8654` | `3/6 (0.5000)` | `312` | `0/4 (0.0)` |
| **`0.0` (hard gating)** | `18/18 (1.0)` | `6/8 (0.75)` | `18/26 (0.6923)` | `0.8462` | `2/6 (0.3333)` | `416` | `4/4 (1.0)` |
| **`phase11_5_combined`** | `18/18 (1.0)` | `6/8 (0.75)` | `18/26 (0.6923)` | `0.8462` | `2/6 (0.3333)` | `416` | `4/4 (1.0)` |

All variants achieved `Recall@3 = 1.0`, `Recall@5 = 1.0`, `exactValueR1 = 10/10 (1.0000)`, and `tableR1 = 5/6 (0.8333)` on `independent_30`.

---

## 4. Production Candidate Selection Rationale (Step 6)

- Soft penalties (`0.9`, `0.75`, `0.5`) eliminated the Phase 11.5 `paraphraseR1` (`0.3333` -> `0.5000`) and `R@1` (`0.6923` -> `0.7308`) regressions, tying original BM25 (`1.0`).
- However, because no soft penalty strictly **reduced** `irrelevantTokens` below `312` on `independent_30`, **original Phase 11.4 BM25 (`factor = 1.0`) was restored as the production candidate**.

---

## 5. Verification & Remaining Limitations

- **`npm test`:** **135 / 135 passed** (`0` failed, `0` skipped, `7401.60ms`).
- **`npm run build --workspace=frontend`:** Passed.
- **Evaluations:** `eval-bm25.js`, `eval-source-usability.js`, `eval-evidence-coverage.js`, `eval-soft-penalty.js` all passed.
- **Remaining Limitation:** Lexical BM25 still misses pure synonym paraphrases (`paraphraseR1: 3/6`) and `independent_30` `tableR1` is `5/6`; improving official `7/55` requires either inspecting remote per-task grader labels or addressing upstream `403`/non-HTML sources.
