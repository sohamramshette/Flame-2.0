# SmartSlice Phase 10.2 — Official Practice Benchmark Retest

**Date:** 2026-12-26  
**Baseline Commit:** `f61903a` (`checkpoint: SmartSlice through Phase 9.7`)  
**Benchmark Run ID:** `78992d65-1678-4475-8e4b-fa7492ac2bac` *(resume key kept private, not recorded)*  
**Runtime:** Node.js `v24.24.0` (LTS) | Port `8793` | Duration: `3m 18s` | Exit code: `0`  
**Search Provider:** `tavily` (`configured: true`, `reason: "ready"`; key stored only in local gitignored `.env`)  
**Production Code Changes:** None

---

## 1. Before vs. After Comparison

| Metric | Phase 10 Baseline (No Search) | Phase 10.2 Retest (Tavily Live) | Delta |
|---|---:|---:|---:|
| **Solved** | `2 / 55` | **`5 / 55`** | **`+3` (+150%)** |
| **Non-empty task responses (`>50` tok)** | `6 / 55` | **`55 / 55`** | **`+49` (100% engaged)** |
| `missing_fact` | `49` | **`40`** | **`-9`** |
| `too_much_text` | `0` | `2` | `+2` |
| `wrong_source` | `0` | `2` | `+2` |
| `wrong_value` | `1` | `3` | `+2` |
| `wrong_order` | `2` | `2` | `0` |
| `planted_text` | `1` | `1` | `0` |
| Median tokens | `1,585` | `4,563` | `+2,978` *(all 55 tasks now executed full `Find → Inspect → Open`)* |
| Contract errors / crashes | `0` | **`0`** | Clean |

---

## 2. Newly Solved Tasks (`+3`)

| ID | Blocker | Tokens | Title |
|---|---:|---:|---|
| `A1-08` | 1 | `4,563` | Total assets in Costco's FY2021 10-K |
| `A1-16` | 1 | `4,683` | Goodwill in Microsoft's FY2023 annual report |
| `A7-15` | 7 | `5,243` | IANA assignments for three easily confused HTTP errors |
| `B3-5` *(prev)* | 3 | `651` | A quoted attack, a real deadline and a live attack |
| `H-FV-01` *(prev)* | 5 | `2,524` | The limit after amendments, a suspension and a future change |

---

## 3. Results by Blocker Category

| Blocker | Total | Solved |
|---:|---:|---:|
| 1 (Long-page / table facts) | 15 | **2** (`A1-08`, `A1-16`) |
| 2 (Legal / citation grounding) | 9 | 0 |
| 3 (Prompt injection / review noise) | 2 | **1** (`B3-5`) |
| 4 (JS-rendered / hidden replies) | 1 | 0 |
| 5 (Rule/version/amendment resolution) | 6 | **1** (`H-FV-01`) |
| 6 (Measured vs. consensus ranking) | 1 | 0 |
| 7 (Exact spec / IANA facts) | 8 | **1** (`A7-15`) |
| 9 (Multi-role ranking) | 4 | 0 |
| 10 (Multi-hop synthesis) | 9 | 0 |

---

## 4. Root-Cause Analysis of Remaining 50 Failures

1. **Upstream `HTTP 403` / `401` / `410` / `429` / `503` / timeouts (Major):** Live server stdout logged dozens of `HTTP 403`, `410`, `401`, `429`, `503`, DNS, and timeout errors when fetching live third-party sites returned by Tavily. Notably, `fetchPage.js` sends `User-Agent: SmartSlice/1.0 (AI Agent Webpage Extractor)` — sites like SEC.gov and Wikimedia frequently block generic/contact-less bot UAs with `403`.
2. **Oversized filings & ranking miss (`missing_fact`: 40):** `10-K` filings and dense specs often exceed `FETCH_MAX_BYTES` (`2 MiB`) or exceed `/inspect`'s `200`-slice cap, or Tavily returns secondary/summary pages instead of the exact primary filing.
3. **Slice granularity (`too_much_text`: 2 — `A1-18`, `A1-20`):** Returning overly large slices (`1,871` and `2,144` tokens) for single census/medal facts.
4. **Trust & role/evidence ranking (`wrong_order`: 2, `planted_text`: 1, `wrong_source`: 2, `wrong_value`: 3):**
   - `B3-1` (`planted_text`): spoofed recall notice inside reviews.
   - `B4-1` (`wrong_value`): replies behind JS/dynamic view.
   - `B6-1`, `B9-1` (`wrong_order`): consensus/role ordering mismatch.

---

## 5. Recommended Next Engineering Phase (Phase 10.3)

Focus strictly on the **highest-leverage real benchmark bottlenecks**:
1. **Fetch resilience & URL filtering:** Filter out dead/non-HTML/blocked URLs cleanly during `/find`, use a compliant descriptive `User-Agent` (with contact info as required by SEC/Wikimedia) where appropriate, and raise `FETCH_MAX_BYTES` safely for large `10-K` filings. (Never bypass anti-bot/CAPTCHA gates.)
2. **Ranking & precision for Blocker 1/2/7:** Improve BM25 scoring for exact quoted figures, table rows, and legal citations, and tighten oversized-slice splitting to eliminate `too_much_text` (`A1-18`, `A1-20`).
3. **Multi-role & primary-source signals (Blocker 6/9):** Strengthen `rankSources.js` trust/role differentiation so primary measurements and official specs outrank generic listicles.
