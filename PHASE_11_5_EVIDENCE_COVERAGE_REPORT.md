# SmartSlice Phase 11.5 — Evidence Coverage & Answer Precision Report

**Date:** 2026-12-27  
**Official Practice Run ID:** `daeca50d-669e-4700-b117-52eebc286d62` *(private resume key redacted)*  
**Duration:** `2m 23s`  
**Contract Errors / Crashes:** `0`

---

## 1. Phase 11.4 Metric Reconciliation (`250` `/inspect` Calls)

Reconciled every `/inspect` trace record from `backend/logs/phase11-4-practice.jsonl`:
- `197` (`miss | 200 | ok`) + `18` (`hit | null | ok`) = **`215` successful `/inspect` responses**.
- The `207` `fetchStatus === 200` count comprised `197` successful misses + `2` `response_too_large` (`> 4 MiB`) + `8` `unsupported_content_type` (non-HTML).
- The `35` errors comprised: `16` HTTP `403`, `1` HTTP `404`, `1` HTTP `406`, `8` `unsupported_content_type`, `2` `response_too_large`, `2` `no_readable_content`, `2` `upstream_timeout`, `3` `network_error` (`197 + 18 + 35 = 250`).
- Remote per-task solved/unsolved IDs from `run-benchmark.sh` were not locally printed (only `solved 7 of 55`), so task-level identity overlap between Phase 11.3 (`5/55`) and Phase 11.4 (`7/55`) is **unknown**.

---

## 2. Offline Evidence-Coverage Findings & Selected Optimization

- **Confirmed / Reproduced Locally:**
  - `pageTitleWeight: 1` caused slices with `0` own-content query matches (`heading + headingPath + content`) to receive positive BM25 scores on negative-control pages.
  - Phase 11.4 traces showed `18` near-tie `/inspect` rankings (`score[0] - score[1] < 0.2`) and `6` zero-score `/inspect` calls.
- **Selected Production Optimization (Single Focused Change in `backend/src/services/ranker.js`):**
  - **Exact Entity & Year Alignment:** Zeroes out `score` when a slice has `0` own-content matches (`ownMatchedCount === 0`, preventing `pageTitle`-only false positives), and adds `+0.6 * (ownMatchedCount / queryTerms.length)` when a slice co-locates a query's 4-digit year (`19xx`/`20xx`) with `>= 2` entity/metric terms.
- **Offline Evaluation Results (`npm test`: 130/130 passed, `vite build`: passed):**
  - `eval-bm25.js`: `P@1=1`, `R@5=1`, `MRR=1`, `NDCG@5=1` (unchanged).
  - `eval-source-usability.js`: `top1Accessible: 3/4` (unchanged).
  - `eval-evidence-coverage.js` (`6` categories): `overallRecall1: 0.8333` (up from `0.6667`), `overallRecall3: 1.0`, `overallRecall5: 1.0`, `totalIrrelevantTokens: 0`, `negative_control` `recall1: 1.0` (up from `0`).

---

## 3. Official `MODE=practice` Benchmark Comparison (Phase 11.4 vs. Phase 11.5)

| Metric | Phase 11.4 (`6f919fe0...`) | Phase 11.5 (`daeca50d...`) | Delta |
| --- | ---: | ---: | --- |
| **Solved Tasks** | `7 / 55` | **`7 / 55`** | `0` (zero regressions) |
| **Run Duration** | `4m 37s` | **`2m 23s`** | **`-2m 14s`** |
| **Per-Slice `/open` Tokens** | Median `300` / Avg `369.75` | **Median `279`** / Avg `374.01` | **`-21` median (-7.0%)** |
| **`/find` Avg Latency** | `1932.60 ms` | **`1867.86 ms`** | **`-64.74 ms`** |
| **`/inspect` HTTP 200** | `207 / 250` | `203 / 250` | `-4` |
| **`/inspect` Total Errors** | `35 / 250` | `37 / 250` | `+2` |
| **Contract Errors / Crashes** | `0` | **`0`** | Clean |

---

## 4. Remaining Blockers & Unconfirmed Hypotheses

- **Unconfirmed Hypotheses:** Without per-task grader traces from the remote run view, we cannot tell which specific tasks among the `48` unsolved failed due to Tavily returning off-target pages vs. table-row windowing vs. multi-hop evidence gaps.
- **Remaining Blockers:** `19` HTTP `403`s and `7` `unsupported_content_type`s still account for `26/37` (`70.3%`) of remaining `/inspect` errors.
