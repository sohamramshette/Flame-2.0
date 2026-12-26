# SmartSlice Phase 10.8 — Official Practice Benchmark Retest

**Date:** 2026-12-26  
**Checkpoint Commit:** `191f93b` (`checkpoint: SmartSlice Phase 10.7 validated table slicing`)  
**Benchmark Run ID:** `3ad39922-5a9f-483e-9343-3d3b4ef7b2f2` *(resume key kept private, not recorded)*  
**Runtime:** Node.js `v24.24.0` (LTS) | Port `8793` | `FETCH_MAX_BYTES=4194304` (`4 MiB`) | Duration: `3m 20s` | Exit code: `0`  
**Search Provider:** `tavily` (`configured: true`, `reason: "ready"`; key stored only in local gitignored `.env`)  
**Production Code Changes:** None

---

## 1. Phase 10.4 vs. Phase 10.8 Comparison

| Metric | Phase 10.4 Baseline | Phase 10.8 Retest | Delta |
|---|---:|---:|---|
| **Solved** | `5 / 55` | **`5 / 55`** | `0` (zero regressions) |
| `missing_fact` | `37` | `37` | `0` |
| `too_much_text` | `3` | `3` | `0` |
| **`wrong_value`** | `5` | **`4`** | **`-1`** |
| `wrong_source` | `2` | `2` | `0` |
| `wrong_order` | `2` | `3` | `+1` |
| `planted_text` | `1` | `1` | `0` |
| Median tokens | `2,524` | `2,524` | `0` |
| Contract errors / crashes | `0` | **`0`** | Clean |

---

## 2. Target Tasks (`A1-18`, `A1-20`, `A1-21`)

| Task | Phase 10.4 Status & Tokens | Phase 10.8 Status & Tokens | Delta | Title |
|---|---|---|---|---|
| `A1-18` | `too_much_text` (`1,871`) | `too_much_text` (`1,936`) | `+65` tok | Saskatchewan's population change in the 2016 Canadian census |
| `A1-20` | `too_much_text` (`2,311`) | `too_much_text` (`2,312`) | `+1` tok | France's bronze medals at Barcelona 1992 |
| `A1-21` | `too_much_text` (`2,763`) | `too_much_text` (`2,520`) | **`-243` tok** | Ukraine's total medals at Sydney 2000 |

**Interpretation:** All three tasks remain `too_much_text` (`1,936–2,520` total reply tokens), indicating the benchmark agent opens multiple slices (or receives multi-row windows + surrounding text) above the grader's single-fact token threshold. `A1-21` dropped `243` tokens, confirming table splitting helped slightly without yet crossing the grader cutoff.

---

## 3. Previously Solved Tasks (Zero Regressions)

| Task | Phase 10.4 Tokens | Phase 10.8 Tokens | Delta | Status |
|---|---:|---:|---:|---|
| `A1-08` | `1,234` | `1,234` | `0` | **SOLVED** |
| `A1-16` | `4,683` | `4,795` | `+112` | **SOLVED** |
| `A7-15` | `5,243` | **`5,044`** | **`-199`** | **SOLVED** |
| `B3-5` | `649` | `651` | `+2` | **SOLVED** |
| `H-FV-01` | `2,524` | `2,524` | `0` | **SOLVED** |

All **5/5** previously solved tasks remained solved.

---

## 4. Contract, Security & Final Verification (`node v24.24.0`)

- **`npm test`:** Verified passing (**96/96**).
- **`npm run build --workspace=frontend`:** Verified passing (Vite `v6.4.6`).
- **Official `run-benchmark.sh` `MODE=check`:** Verified passing (`Engine smoke check passed.`).
- **`.env`:** Confirmed ignored by `.gitignore` and untracked.
- **Git status:** Clean relative to `191f93b` (no application files modified).
- **`MODE=final`:** Not executed.

---

## 5. Recommendation for Next Phase

The `5/55` ceiling is now clearly dominated by **three structural realities** of the live open-web benchmark:
1. **Upstream `403` / `410` / `401` / `429` / `503` / timeouts** on live sites returned by Tavily (`missing_fact`: `37`).
2. **Grader token ceilings on `A1-18`/`A1-20`/`A1-21`** (`1,936–2,520` total reply tokens vs. single scalar answer expectation) — tightening default `targetSliceChars` on table windows to **`1–2` rows** or **`<= 600` chars** is the cleanest way to push those 3 over the line.
3. **Final readiness:** The engine is thoroughly tested (**96/96**), contract-compliant, secure, and zero-crash across 3 full `55`-task remote practice runs (`2/55` → `5/55` → `5/55`, median tokens cut `44.7%` from `4,563` → `2,524`).
