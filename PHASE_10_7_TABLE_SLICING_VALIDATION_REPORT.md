# SmartSlice Phase 10.7 — Real-World Table Slicing Validation

**Date:** 2026-12-26  
**Base Commit:** `f1cf14e` (`checkpoint: SmartSlice Phase 10.3 retrieval optimization`)  
**Runtime:** Node.js `v24.24.0` (LTS)  
**Production Code Changes:** None (validation + robustness tests only)

---

## 1. Real-World Table-Heavy Webpage Validation

Tested current Phase 10.6 table slicing live against 3 real table-heavy pages from our Phase 9.2 dataset:

| Page | Tables | Table Slices | Max Table Slice Tokens | Headers Preserved | Top-1 Tokens | Top-1 Answer Found | Top-1 Heading |
|---|---:|---:|---:|---|---:|---|---|
| `cloudflare-workers-limits` | 19 | 3 | `139` | **100%** (`true`) | `102` | **Yes** (`128 MB`) | `Memory` |
| `wiki-http-status-codes` | 1 | 0 | `0` | **100%** (`true`) | `114` | **Yes** (`429`) | `Shopify` |
| `w3c-html-table` | 3 | 0 | `0` | **100%** (`true`) | `41` | **Yes** (`scope`) | `Tables with One Header` |

All `3/3` pages answered at **rank #1** with `41–114` tokens (`100%` header preservation). Note that none of the tables on these 3 pages individually exceeded `2,500` chars (so small tables remained intact as designed).

---

## 2. Official Benchmark Task Findings (`A1-18`, `A1-20`, `A1-21`)

- Original benchmark HTML and per-slice traces for `A1-18` (Saskatchewan 2016 census), `A1-20` (France Barcelona 1992 bronze), and `A1-21` (Ukraine Sydney 2000 total medals) are **not stored locally** — only task titles, `reason: "too_much_text"`, and token counts (`1,871`, `2,311`, `2,763`) are returned by the grading API.
- **Honest status:** We do **not** claim these 3 benchmark failures are fixed without a live `MODE=practice` retest. However, Phase 10.6's lowered `2,500`-char table-split threshold (`1,800`-char header-preserving windows) directly targets the table-granularity pattern behind `too_much_text`.

---

## 3. Additional Robustness Tests Added

Added [phase10-7.test.js](file:///Users/nishant/Desktop/Flame-2.0/backend/tests/phase10-7.test.js) (`3` tests) wired into [backend/package.json](file:///Users/nishant/Desktop/Flame-2.0/backend/package.json):
1. Multi-row headers / merged cells (`rowspan`/`colspan`), financial units (`$ millions`), negative numbers (`-$142.5M`), percentages (`-3.4%`), reporting period date (`2023-12-31`), and footnote preservation.
2. Long row descriptions across split windows preserving caption, column headers, heading context, and exact row retrieval (`Metric 17`).
3. Small tables (`< 2,500` chars) remaining completely intact in a single slice.

---

## 4. Remaining Limitations

- Footnotes appearing *outside* a `<table>` element (in a subsequent `<p>`) stay in the same section only when the table is not split across multiple slices.
- Multi-row HTML `<thead>` rows: `extractBlocks.js` promotes the first header row (`normalizedGrid[0]`) as column headers; secondary sub-header rows remain as data rows with spans recorded in `table.spans`.

---

## 5. Verification (`node v24.24.0`)

- **`npm test`:** **96/96 passed** (`0` failed, `0` skipped).
- **`npm run build --workspace=frontend`:** **PASS** (Vite `v6.4.6`).
- **Official `run-benchmark.sh` `MODE=check`:** **`Engine smoke check passed.`**
- **Contract / Security:** `agent-search/1`, SSRF, DNS pinning, fetch deadlines, response/gzip limits, and cache behavior unchanged; `.env` remains gitignored.
- **`MODE=final` / remote practice:** Not executed.

## 6. Recommended Next Engineering Step

Commit the Phase 10.6–10.7 checkpoint, then run one controlled **`MODE=practice`** benchmark retest to verify directly whether `A1-18`, `A1-20`, and `A1-21` convert from `too_much_text` to solved.
