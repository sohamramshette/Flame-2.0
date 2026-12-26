# SmartSlice Phase 10.6 — Hard-Negative Retrieval & Intelligent Table Slicing

**Date:** 2026-12-26  
**Baseline Commit:** `f1cf14e` (`checkpoint: SmartSlice Phase 10.3 retrieval optimization`)  
**Runtime:** Node.js `v24.24.0` (LTS)  
**Corpus:** [hard-negative-corpus.json](file:///Users/nishant/Desktop/Flame-2.0/backend/scripts/hard-negative-corpus.json)  
**Experiment Script:** [eval-phase10-6.js](file:///Users/nishant/Desktop/Flame-2.0/backend/scripts/eval-phase10-6.js)  
**Raw Results:** [phase10-6-results.json](file:///Users/nishant/Desktop/Flame-2.0/backend/scripts/phase10-6-results.json)

---

## 1. Controlled Experiment Results (`k1=1.5`, `b=0.75`, Field Weights Fixed)

| Experiment | `morphP@1` | `morphMRR` | `tblP@1` | Avg Table Slice Tokens | Slices | Reduction vs. Full Table |
|---|---:|---:|---:|---:|---:|---:|
| `A_baseline` (no morph, full table) | `1.000` | `1.000` | `1.000` | `275` | `1` | `0%` |
| `B_morph_only` (morph, full table) | `1.000` | `1.000` | `1.000` | `275` | `1` | `0%` |
| `C1_table_1row` (no morph, 1-row) | `1.000` | `1.000` | `1.000` | **`54`** | `12` | **`-80.4%`** |
| `C2_table_2row` (no morph, 2-row) | `1.000` | `1.000` | `1.000` | **`74`** | `6` | **`-73.1%`** |
| `C3_table_3row` (no morph, 3-row) | `1.000` | `1.000` | `1.000` | `94` | `4` | `-65.8%` |
| `D_combined` (morph, 2-row) | `1.000` | `1.000` | `1.000` | `74` | `6` | `-73.1%` |

---

## 2. Production Implementation Decision (Evidence-Driven)

1. **Morphological normalization — NOT promoted yet:** Baseline already achieved `1.000` P@1 / MRR on the morphological subset, so replacing the production tokenizer is not justified by current delta measurements. Kept experimentally inside `eval-phase10-6.js`.
2. **Table-row window slicing — PROMOTED ([segmenter.js](file:///Users/nishant/Desktop/Flame-2.0/backend/src/services/segmenter.js)):** Lowered the multi-row table split threshold from `8,000` chars → **`2,500` chars** with a target window of **`1,800` chars** (`Math.min(targetSliceChars, 1800)`), preserving caption, column headers, and heading context on every slice. Small tables remain completely intact; medium/large financial, census, and medal tables (addressing `too_much_text` on `A1-18`, `A1-20`, `A1-21`) now slice cleanly with **~`66–80%` fewer tokens per retrieved table slice** while maintaining `1.000` retrieval precision.

---

## 3. New Regression Tests

Added [phase10-6.test.js](file:///Users/nishant/Desktop/Flame-2.0/backend/tests/phase10-6.test.js) (`2` tests) wired into [backend/package.json](file:///Users/nishant/Desktop/Flame-2.0/backend/package.json):
1. Medium-large multi-row table (`>2,500` chars, `<8,000` chars) splits into header-preserving windows with intact caption, column headers, heading context, and reduced token count.
2. Negation (`NOT`) and exact numeric/unit (`128 MB`) retrieval preserved.

---

## 4. Verification (`node v24.24.0`)

- **`npm test`:** **93/93 passed** (`0` failed, `0` skipped).
- **`npm run build --workspace=frontend`:** **PASS** (Vite `v6.4.6`).
- **Official `run-benchmark.sh` `MODE=check`:** **`Engine smoke check passed.`**
- **Contract / Security:** `agent-search/1`, SSRF protection, DNS pinning, fetch deadlines, response limits, gzip limits, and cache behavior unchanged.
- **`MODE=final` / remote practice:** Not executed.
