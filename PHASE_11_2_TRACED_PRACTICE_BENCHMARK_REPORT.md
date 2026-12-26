# SmartSlice Phase 11.2 — Traced Practice Benchmark & Evidence-Based Failure Audit

**Date:** 2026-12-27  
**Baseline / Current Commit:** `67035cd766cc3ce0174abc9fb912e224e32f9b78` (`feat: add phase 10 discovery reliability audit reports and search diagnostics backend services`, with uncommitted Phase 11.1 + 11.2 observability changes)  
**Benchmark Execution Status:** **NOT EXECUTED** (blocked on missing participant authorization and search credentials in this environment)

---

## 1. Benchmark Authorization & Blocker Check (Step 2)

Checked safely without printing any secret values:
- `.env` / `backend/.env`: Not present (`False`).
- `run-benchmark.sh`: Not present locally (`False`).
- `NAME`, `TEAM_NAME`, `EMAIL`: All unset (`False`).
- `TAVILY_API_KEY`, `SEARCH_API_KEY`: Both unset (`False`).

Per Phase 11.2 Step 2 rules, execution stopped before any remote `MODE=practice` call, and `MODE=final` was never used.

---

## 2. Trace Correlation Audit of `run-benchmark.sh` (Step 3)

Inspected the official `play()` loop in `https://hack.produck.dev/flame/run-benchmark.sh`:
- **Task IDs exposed to engine?** **No.** `callEngine(call)` sends only `POST http://127.0.0.1:${PORT}${call.path}` with `{ contract: "agent-search/1", ... }`. `callId` is never sent to the local engine.
- **Query / URL linkage:** `/find` and `/inspect` both receive `query`, whereas `/open` receives only `{ contract, url, slice_id }`. `/inspect` and `/open` share `url` and `slice_id`.
- **Concurrent execution:** `run-benchmark.sh` dispatches multiple `callEngine(call)` calls concurrently across active tasks, making timestamp-based grouping unreliable for isolating individual tasks.
- **Local runner output:** Prints only `solved N of M` and the private result URL (`https://bench.hack.produck.dev/run#<id>.<key>`); per-task outcomes reside on the remote run view.

---

## 3. Diagnostic Safety & Observability Hardening (Step 4)

- Hardened `writeTrace` in [backend/src/utils/traceLogger.js](file:///c:/Users/lenovo/OneDrive/Desktop/Projects/Flame%202.0/Flame-2.0/backend/src/utils/traceLogger.js) with `try/catch` around filesystem I/O so trace errors (e.g., disk full, permission errors) can never crash benchmark endpoints.
- Verified tracing remains disabled by default (`SMARTSLICE_TRACE` unset), credentials/tokens/API keys/full HTML/full slice content are never logged, URL query secrets are redacted (`[REDACTED]`), and `backend/logs/` is gitignored.

---

## 4. Benchmark Results & Failure Analysis (Steps 5–9)

| Metric | Value |
| --- | --- |
| Benchmark Executed | **No** (authorization & API key unavailable locally) |
| Benchmark Run ID | NOT RUN |
| Score vs. Phase 10.8 (`5/55`) | NOT RUN (baseline remains `5/55`, `37` `missing_fact`, `4` `wrong_value`, `3` `too_much_text`, `3` `wrong_order`, `2` `wrong_source`, `1` `planted_text`) |
| Contract Errors / Crashes | `0` observed in local offline suite (`122/122` passed) |

### Prioritized Optimization Candidates (Evidence-Based, Not Implemented)

1. **Confirmed Fix / High Priority — Upstream 403/timeout resilience (`source_access_failure`):** Phase 10.14–10.15 traces confirmed `403` blocks (SEC.gov, Statistics Canada) and `10s` timeout (Olympics.com) on `missing_fact` tasks. *Action:* When `SEARCH_PROVIDER` returns multiple candidates, consider expanding preflight or surfacing actionable source-access diagnostics without bypassing access controls.
2. **High-Confidence Investigation — Table window size vs. scalar grader limits (`token_budget_failure`):** Phase 10.8 recorded `too_much_text` on `A1-18` (`1,936` tok), `A1-20` (`2,312` tok), `A1-21` (`2,520` tok). Requires a traced `MODE=practice` run to confirm exact opened slice counts and per-slice tokens before tuning `targetSliceChars` further.
3. **Unconfirmed Hypothesis — Aggregate-intent / category-vs-summary ranking (`ranking_failure`):** Phase 10.15 recorded one confirmed miss (`Ukraine total medals Sydney 2000 Olympics`: Weightlifting #1 vs. Bronze #5), but Phase 10.17 showed global heading boosts regressed `northstar-total-category-evidence`. Keep production BM25 unchanged until traced `MODE=practice` data identifies additional ranking misses.

---

## 5. Regression Verification (Step 10)

- `npm test`: **122 / 122 passed** (`0` failed, `0` skipped, `5703.30ms`) — includes the new non-crashing `writeTrace` test in `tests/trace-observability.test.js`.
- `npm run build --workspace=frontend`: Passed (`vite build`).
- `node backend/scripts/eval-bm25.js`: `k1=1.5, b=0.75` `P@1=1`, `R@5=1`, `MRR=1`, `NDCG@5=1` (unchanged).
- `node backend/scripts/evaluate-aggregate-intent.js`: Baseline `P@1=0.8696`, `MRR=0.9193` (unchanged).

---

## 6. Recommended Phase 11.3 Scope & Exact Execution Command

An authorized team member with `.env` (`TAVILY_API_KEY`, `NAME`, `TEAM_NAME`, `EMAIL`) should run **one** traced practice benchmark:

```bash
export SMARTSLICE_TRACE=true
export SMARTSLICE_TRACE_FILE=backend/logs/phase11-2-practice.jsonl
export MODE=practice
export ENGINE_CMD="node backend/src/server.js"
export PORT=8787
export ENGINE_NAME="SmartSlice"
bash run-benchmark.sh
node backend/scripts/analyze-benchmark-traces.js backend/logs/phase11-2-practice.jsonl --json > benchmark-results/phase11-2/trace-summary.json
node backend/scripts/analyze-benchmark-traces.js backend/logs/phase11-2-practice.jsonl > benchmark-results/phase11-2/trace-summary.md
```
