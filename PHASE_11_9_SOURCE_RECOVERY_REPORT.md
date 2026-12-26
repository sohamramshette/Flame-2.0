# SmartSlice Phase 11.9 — Source Usability & Recovery Report

**Date:** 2026-12-27  
**Baseline Commit:** `0ee3eca` (with restored Phase 11.4 BM25 ranker matching `5c9ce65`)  
**Official Practice Run ID:** `bad4c106-dc2b-462d-835b-edff1a80b5e9` *(private resume key redacted)*  
**Duration:** `3m 17s` | **Runner Terminal Status:** `grading: 55 of 55 tasks played`, `solved 7 of 55` (`0` contract errors/crashes; PowerShell `stderr` wrapper exited `1`)

---

## 1. Baseline & Test-Count Discrepancy

- Verified `HEAD` = `0ee3eca` and `git diff 5c9ce65 HEAD -- backend/src/services/ranker.js` is empty.
- **Why test count changed `136 -> 135` in Phase 11.8:** `phase11-5-evidence.test.js` had 3 tests in Phase 11.7 (`evidence coverage`, `4-way ablation`, and `title-only score === 0`); when Phase 11.4 BM25 was restored in Phase 11.8, those 2 gating-specific tests were replaced by 1 soft-penalty ablation test (`136 - 1 = 135`). No regression coverage was lost.

---

## 2. Preflight vs. Inspection Inconsistencies & Historical Failure Audit

- **Phase 11.5 Historical Audit (`phase11-5-practice.jsonl`):** `34` distinct failing domains, `0` repeated failing URLs, `37` `/inspect` errors (all 37 had been in `/find` `selectedUrls`).
- **Identified Preflight Inconsistencies:**
  1. `PREFLIGHT_MAX_BYTES` was `131072` (`128 KiB`) vs. `/inspect`'s `4194304` (`4 MiB`), causing valid `> 128 KiB` HTML pages to throw `RESPONSE_TOO_LARGE` (`UNKNOWN`) instead of `accessible_html`, while `> 4 MiB` pages were not penalized.
  2. `probeSingleSource` did not check `parsePage` + `extractContent`, allowing empty JS shells (`ieeexplore.ieee.org`, `softwaremind.com`) to pass as `accessible_html` before failing `/inspect` with `no_readable_content`.
  3. `DEFAULT_MAX_CANDIDATES` was `5` while `/find` returns up to `10` results.

---

## 3. Selected Production Optimization (`backend/src/services/sourceUsability.js`)

Aligned preflight with `/inspect` without weakening SSRF or changing BM25:
1. Aligned preflight `maxBytes` to `getFetchConfig().maxBytes` (`4 MiB`) and mapped `RESPONSE_TOO_LARGE`, `NO_READABLE_CONTENT`, and `EMPTY_PAGE_CONTENT` to `USABILITY_STATES.UNSUPPORTED_CONTENT`.
2. Added `parsePage` + `extractContent` verification inside `probeSingleSource` to catch JS-only shells during preflight.
3. Increased `DEFAULT_MAX_CANDIDATES` from `5` to `8` (bounded `concurrency = 3`).

---

## 4. Deterministic 22-Case Source-Recovery Evaluation (`eval-source-recovery.js`)

| Metric | Before (Phase 11.8) | After (Phase 11.9) |
| --- | ---: | ---: |
| `accessibleRelevantR1` | `19/21 (0.9048)` | **`21/21 (1.0000)`** |
| `accessibleRelevantR3` / `R5` | `21/21 (1.0000)` | `21/21 (1.0000)` |
| `top1InspectSuccessRate` | `17/20 (0.8500)` | **`19/20 (0.9500)`** |
| `falseAccessibleCount` | `2` | **`0`** |
| `falseInaccessibleCount` | `2` | **`0`** |
| `duplicateSourceCases` / `fallbackCorrect` | `0` / `1/1` | `0` / `1/1` |

---

## 5. Official `MODE=practice` Benchmark Comparison (Phase 11.5 vs. Phase 11.9)

| Metric | Phase 11.5 (`daeca50d...`) | Phase 11.9 (`bad4c106...`) | Delta |
| --- | ---: | ---: | --- |
| **Solved Tasks** | `7 / 55` | **`7 / 55`** | `0` (source-access improved; score unchanged) |
| **`/find` / `/inspect` / `/open` Calls** | `86` / `250` / `219` | `86` / `250` / **`227`** | `+8` opens |
| **Application-Level Successful `/inspect`s** | `213 / 250` (`85.2%`) | **`221 / 250` (`88.4%`)** | **`+8` (+3.2 pp)** |
| **Total `/inspect` Errors** | `37 / 250` | **`29 / 250`** | **`-8` (-21.6%)** |
| `no_readable_content` / `dns_resolution_failed` | `2` / `1` | **`0`** / **`0`** | **`-100%`** |
| `upstream_http_error` / `network_error` | `21` / `3` | **`16`** / **`2`** | `-5` / `-1` |
| **Distinct Accessible Sources** | — | **`200`** | — |
| **Per-Slice `/open` Tokens** | Median `279` / Avg `374.01` | **Median `248` / Avg `353.18`** | **`-31` median (-11.1%)** |
| **`/find` Avg Latency** | `1867.86 ms` | `4092.21 ms` | `+2224 ms` (probing 8 candidates) |
| **Contract Errors / Crashes** | `0` | **`0`** | Clean |

---

## 6. Verification & Remaining Limitations

- **`npm test`:** **136 / 136 passed** (`0` failed, `0` skipped, `7511.35ms`).
- **`npm run build --workspace=frontend`:** Passed (`1.11s`).
- **`eval-bm25.js`:** `P@1=1`, `R@5=1`, `MRR=1`, `NDCG@5=1`.
- **Remaining Limitations:** Although `/inspect` success reached **88.4%** (`221/250`) and `200` distinct accessible sources were reached, official solved tasks remained `7/55` — indicating the remaining bottleneck is **not** primarily `/inspect` extraction failure, but either Tavily source/topic relevance on remaining tasks, multi-hop/synthesis limits, or `www.sec.gov` (`7` `403`s) access.
