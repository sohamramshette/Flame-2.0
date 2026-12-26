# SmartSlice Phase 12.0 — Agent Workflow & Task Completion Audit Report

**Date:** 2026-12-27  
**Baseline Commit:** `39b3b86` (Phase 11.9, `7/55` solved)  
**Official Practice Run ID:** `4fdc49b9-c50e-4a6c-b4ba-7271dd306e10` *(private resume key redacted)*  
**Duration:** `3m 1s` | **Runner Terminal Status:** `grading: 55 of 55 tasks played`, **`solved 10 of 55`** (`0` contract errors/crashes; PowerShell `stderr` wrapper exited `1`)

---

## 1. Benchmark Agent Audit (`run-benchmark.sh` & Phase 11.9 Trace)

- **Who generates `/find` queries?** The remote benchmark agent on `https://bench.hack.produck.dev` (`run-benchmark.sh` only forwards `/find`, `/inspect`, `/open` calls to `127.0.0.1:8787`).
- **Who decides which URLs to inspect?** The remote agent. In Phase 11.9 (`250` `/inspect` calls), **236 / 250 (94.4%)** targeted **`/find` ranks 1–3** (`rank 1: 80`, `rank 2: 77`, `rank 3: 79`).
- **Who selects slices to open?** The remote agent. In Phase 11.9 (`227` `/open` calls), **219 / 227 (96.5%)** opened **`/inspect` rank 1 (`outline[0]`)**.
- **Who generates the final answer?** The remote agent.
- **Can we modify that workflow?** **No.** We only control the SmartSlice HTTP API (`/find`, `/inspect`, `/open`).
- **Root-cause insight:** Because the agent almost exclusively inspects `/find` ranks 1–3, any social/video site, PDF, or 403 URL in ranks 1–3 wastes one of its 3 inspect slots. In Phase 11.9, **22 / 86 `/find` calls (25.6%)** had social/video (`14` slots), `.pdf` (`10` slots), or `sec.gov` (`7` slots) in ranks 1–3.

---

## 2. Local 22-Task Completion Benchmark & Production Change

Created `backend/tests/fixtures/phase12-0/taskCompletionCorpus.js` (22 deterministic tasks across 9 categories) and `backend/scripts/eval-task-completion.js` simulating the observed agent policy (`/inspect` top 3 `/find` URLs, `/open` rank-1 slice).

- **Baseline (`39b3b86`):** `17 / 22` solved (`0.7727`), `5` failures (`incomplete_evidence_or_multi_slice` / unusable source in top 3).
- **Selected Improvement (`backend/src/utils/rankSources.js`):**
  1. Added **usability-tier sorting** (`ACCESSIBLE_HTML` tier 2 > `UNKNOWN` tier 1 > known-unusable tier 0) so `.pdf`/`403`/timeout candidates no longer outrank accessible HTML via snippet BM25, while remaining preserved as fallbacks.
  2. Expanded primary-source host recognition (`peps.python.org`, `docs.python.org`, `aclanthology.org`, `nasa.gov`, `nobelprize.org`, `developer.mozilla.org`, `developers.cloudflare.com`, `wikipedia.org`, `ir.*`/`investors.*`) and demoted social/video/UGC domains (`youtube.com`, `threads.com`, `facebook.com`, `instagram.com`, `reddit.com`, etc.) unless explicitly requested in the query.
- **Post-change (`eval-task-completion.js`):** **`18 / 22` solved (`0.8182`)**, `avgTokensOpened: 30`.

---

## 3. Offline Verification

- `npm test`: **137 / 137 passed** (`0` failed, `0` skipped, `7249.97ms`).
- `npm run build --workspace=frontend`: Passed (`987ms`).
- `eval-bm25.js`: `P@1=1`, `R@5=1`, `MRR=1`, `NDCG@5=1`.
- `eval-evidence-coverage.js`: `overallRecall1: 0.75`, `overallRecall3: 1`, `overallRecall5: 1`, `mrr: 0.875`.
- `eval-source-usability.js`: `top1Accessible: 3/3` (where accessible exists), `top1Unsupported: 0`.
- `eval-source-recovery.js`: `accessibleRelevantR1: 21/21 (1.0000)`, `top1InspectSuccessRate: 19/20 (0.9500)`.

---

## 4. Official `MODE=practice` Comparison (Phase 11.9 vs. Phase 12.0)

| Metric | Phase 11.9 (`bad4c106...`) | Phase 12.0 (`4fdc49b9...`) | Delta |
| --- | ---: | ---: | ---: |
| **Solved Tasks** | `7 / 55` | **`10 / 55`** | **`+3` (+42.9%)** |
| **`/find` / `/inspect` / `/open` Calls** | `86` / `250` / `227` | `86` / `250` / **`239`** | `+12` opens |
| **Application-Level Successful `/inspect`s** | `221 / 250` (`88.4%`) | **`233 / 250` (`93.2%`)** | **`+12` (+4.8 pp)** |
| **Total `/inspect` Errors** | `29 / 250` | **`17 / 250`** | **`-12` (-41.4%)** |
| **`/find` Calls with Noise in Top 3** | `22 / 86` (`31` slots) | **`9 / 86` (`16` slots)** | **`-59.1%` calls** |
| **Per-Slice `/open` Tokens** | Median `248` / Avg `353.18` | Median `313` / Avg `388.42` | Within budget |
| **`/find` Avg Latency** | `4092.21 ms` | **`3338.31 ms`** | **`-753.90 ms`** |
| **Contract Errors / Crashes** | `0` | **`0`** | Clean |
