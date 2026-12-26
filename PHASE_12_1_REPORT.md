# SmartSlice Phase 12.1 — First-Slice Accuracy & Source Ranking Audit

**Date:** 2026-12-27  
**Checkpoint:** `b4bbb2f` (Phase 12.0 preserved; `10/55` official `MODE=practice` run `4fdc49b9-c50e-4a6c-b4ba-7271dd306e10`)

---

## 1. Phase 12.0 Trace Audit (`4fdc49b9-c50e-4a6c-b4ba-7271dd306e10`)

- **17 Inspection Failures Breakdown:**
  - `upstream_http_error` (`8`): `www.sec.gov` (`5` × 403), `encyclopedia.thefreedictionary.com` (`1` × 403), `caselaw.findlaw.com` (`1` × 403), plus `1` other upstream HTTP error.
  - `unsupported_content_type` (`8`): PDFs on `www.ibm.com` (`3`), `www2.census.gov` (`2`), `fortune.com` (`3`).
  - `upstream_timeout` (`1`): `www.olympics.com`.
- **Why unsupported sources remained in top 3:** On those exact `/find` queries, `7–8` of the `8` preflight-probed candidates also failed preflight (`unsupported_content`, `upstream_forbidden`, `timeout`), so no accessible HTML alternative existed in the top 8 and fallback retained the candidates.
- **Slice-ranking & `/open` behavior (`220` HTTP-200 `/inspect`s, `239` `/open`s):**
  - `multiSlice`: `179 / 220` (`81.4%`) pages had >1 slice.
  - `zeroScoreTop1`: `11 / 220` (`5.0%`) had rank-1 score `0`.
  - `top1TinyUnder30Tok`: `15 / 220` (`6.8%`) had `< 30` tokens at rank 1.
  - `closeTop2Within80Pct`: `77 / 220` (`35.0%`) had rank 2 within 80% of rank 1's score.
  - `multiOpenUrls`: `19 / 212` (`9.0%`) unique opened URLs had >1 slice opened (`91%` single-slice opens).

---

## 2. Expanded 42-Task Deterministic Evaluation & Controlled Ablations

Expanded `backend/scripts/eval-task-completion.js` to **42 tasks** (`22` dev + `20` held-out in `backend/tests/fixtures/phase12-1/heldOutTaskCorpus.js`) covering all 10 required scenario types.

Ran `backend/scripts/ablate-phase12-1.js` across 5 variants:

| Variant | Dev (22) | Held-Out (20) | Combined (42) | First-Slice Cov | Evidence R@1 | False Pos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **A. Phase 12.0 Baseline** | `18/22 (0.8182)` | `18/20 (0.9000)` | `36/42 (0.8571)` | `0.8509` | `0.7105` | `0` |
| **B. Query Coverage (1.5)** | `18/22 (0.8182)` | `18/20 (0.9000)` | `36/42 (0.8571)` | `0.8509` | `0.7105` | `0` |
| **C. Query Coverage (3.0)** | `18/22 (0.8182)` | `18/20 (0.9000)` | `36/42 (0.8571)` | `0.8509` | `0.7105` | `0` |
| **D. Multi-Facet (2.5)** | `18/22 (0.8182)` | `18/20 (0.9000)` | `36/42 (0.8571)` | `0.8509` | `0.7105` | `0` |
| **E. Combined (2.0 + 2.0)** | `18/22 (0.8182)` | `18/20 (0.9000)` | `36/42 (0.8571)` | `0.8509` | `0.7105` | `0` |

Also verified on `eval-evidence-coverage.js`: Baseline `R@1 = 0.75, MRR = 0.875` vs. Variant E `R@1 = 0.75, MRR = 0.875` (`0` gain).

**Decision:** Per Step 5, **preserved Phase 12.0 (`b4bbb2f`) production code unchanged** rather than introducing a speculative ranking change with zero measured gain.

---

## 3. Offline Verification & Practice Reference

- `npm test`: **137 / 137 passed** (`0` failed, `0` skipped, `6850.87ms`)
- `npm run build --workspace=frontend`: Passed
- `eval-bm25.js`: `P@1=1`, `R@5=1`, `MRR=1`, `NDCG@5=1`
- `eval-evidence-coverage.js`: `overallRecall1: 0.75`, `overallRecall3: 1`, `overallRecall5: 1`, `mrr: 0.875`
- `eval-source-usability.js`: `top1Accessible: 3/3`, `top1Unsupported: 0`
- `eval-source-recovery.js`: `accessibleRelevantR1: 21/21 (1.0000)`, `top1InspectSuccessRate: 19/20 (0.9500)`
- `eval-task-completion.js`: `36/42 (0.8571)` (`dev: 18/22`, `heldOut: 18/20`)
- **Official `MODE=practice` Reference (`b4bbb2f`, `4fdc49b9-c50e-4a6c-b4ba-7271dd306e10`):** `10/55` solved, `233/250` inspect success, `8` unsupported content, `313` median / `388.42` avg open tokens, `3338.31 ms` `/find` latency, `0` contract violations/crashes. (No duplicate practice run executed because production code was preserved unchanged.)
