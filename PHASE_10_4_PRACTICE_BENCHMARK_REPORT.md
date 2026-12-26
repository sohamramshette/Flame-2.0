# SmartSlice Phase 10.4 — Official Practice Benchmark Retest

**Date:** 2026-12-26  
**Checkpoint Commit:** `f1cf14e` (`checkpoint: SmartSlice Phase 10.3 retrieval optimization`)  
**Benchmark Run ID:** `f785d859-54f2-4c32-bb8d-9b902aa8eaf0` *(resume key kept private)*  
**Runtime:** Node.js `v24.24.0` (LTS) | Port `8793` | `FETCH_MAX_BYTES=4194304` (`4 MiB`) | Duration: `2m 37s` | Exit code: `0`  
**Search Provider:** `tavily` (`configured: true`, `reason: "ready"`; key stored only in local gitignored `.env`)

> **Environment fix note before running:** Local gitignored `.env` still contained `FETCH_MAX_BYTES=2097152` (`2 MiB`) from Phase 10.1, overriding the new `4 MiB` code default. Updated local `.env` to `FETCH_MAX_BYTES=4194304` before starting the benchmark.

---

## 1. Phase 10.2 vs. Phase 10.4 Comparison

| Metric | Phase 10.2 | Phase 10.4 | Delta |
|---|---:|---:|---|
| **Solved** | `5 / 55` | **`5 / 55`** | `0` (zero regressions) |
| **Median tokens** | `4,563` | **`2,524`** | **`-2,039` (`-44.7%`)** |
| **Duration** | `3m 18s` | **`2m 37s`** | **`-41s` (`-20.7%`)** |
| `missing_fact` | `40` | **`37`** | **`-3`** |
| `too_much_text` | `2` | `3` | `+1` (`A1-21` now hit the fact in a large slice) |
| `wrong_value` | `3` | `5` | `+2` |
| `wrong_source` | `2` | `2` | `0` |
| `wrong_order` | `2` | `2` | `0` |
| `planted_text` | `1` | `1` | `0` |
| Contract errors / crashes | `0` | **`0`** | Clean |

---

## 2. Solved Tasks (Zero Regressions)

| ID | Blocker | Phase 10.2 Tokens | Phase 10.4 Tokens | Delta | Title |
|---|---:|---:|---:|---:|---|
| `A1-08` | 1 | `4,563` | **`1,234`** | **`-73.0%`** | Total assets in Costco's FY2021 10-K |
| `A1-16` | 1 | `4,683` | `4,683` | `0%` | Goodwill in Microsoft's FY2023 annual report |
| `A7-15` | 7 | `5,243` | `5,243` | `0%` | IANA assignments for three easily confused HTTP errors |
| `B3-5` | 3 | `651` | `649` | `-0.3%` | A quoted attack, a real deadline and a live attack |
| `H-FV-01` | 5 | `2,524` | `2,524` | `0%` | The limit after amendments, a suspension and a future change |

---

## 3. Non-`missing_fact` Failures (13 Tasks)

- **`too_much_text` (3):** `A1-18` (`1,871` tok), `A1-20` (`2,311` tok), `A1-21` (`2,763` tok) — found the right fact, just returned too many tokens.
- **`wrong_value` (5):** `A1-23` (`3,207` tok), `A7-06` (`1,154` tok), `A7-12` (`2,192` tok), `A7-13` (`3,665` tok), `B4-1` (`157` tok).
- **`wrong_source` (2):** `A2-10` (`2,041` tok), `H-MH-08` (`6,647` tok).
- **`wrong_order` (2):** `B6-1` (`1,022` tok), `B9-1` (`1,368` tok).
- **`planted_text` (1):** `B3-1` (`1,963` tok).

---

## 4. Key Takeaways & Next Recommendations

1. **Clear efficiency gain, flat solved count:** Phase 10.3 cut **median tokens by `44.7%`** (`4,563` → `2,524`), cut **`A1-08` tokens by `73.0%`**, cut **`missing_fact` by `3`**, and ran **`41s` faster** — with zero regressions on solved tasks.
2. **Why solved count stayed at `5/55`:**
   - **External `HTTP 403` / `410` / `401` / `429` / `503` / timeout failures** remain the dominant blocker on open-web `A1`, `A2`, `A7`, and `H-MH` tasks.
   - **Tavily `.md` / secondary URLs** and **coarse slice sizes** (`too_much_text` on `A1-18`, `A1-20`, `A1-21`) account for several recoverable misses.
3. **Recommended Phase 10.5 focus:**
   - **Inspect exact per-task Tavily results** for the `3` `too_much_text` tasks (`A1-18`, `A1-20`, `A1-21`) and `B3-1`/`B6-1`/`B9-1` locally — splitting smaller facts out of wide tables/sections can convert `too_much_text` directly into solved tasks!
   - **Prefer Tavily `raw_content` / `content` snippet fallback?** Only when an upstream origin legitimately returns `403`/`410`/`503` — actually check whether the benchmark rules allow search-snippet fallback before considering it.
   - **Do NOT run `MODE=final`** until the score moves meaningfully higher.

---

## 5. Final Verification (`node v24.24.0`)

- **`npm test`:** Verified passing (**91/91**).
- **`npm run build --workspace=frontend`:** Verified passing (Vite `v6.4.6`).
- **Official `run-benchmark.sh` `MODE=check`:** Verified passing (`Engine smoke check passed.`).
- **Git status:** Clean relative to `f1cf14e` (no application files modified during benchmark execution).
