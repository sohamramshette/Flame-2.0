# SmartSlice Phase 9.3 — Extraction Quality Evaluation

**Date:** 2026-12-26  
**Runtime:** Node.js `v24.24.0` (LTS)  
**Dataset:** [extraction-quality-dataset.json](file:///Users/nishant/Desktop/Flame-2.0/backend/scripts/extraction-quality-dataset.json) (`20` natural-language questions across all `12` Phase 9.2 pages)  
**Baseline Results:** [extraction-quality-baseline.json](file:///Users/nishant/Desktop/Flame-2.0/backend/scripts/extraction-quality-baseline.json)  
**Final Results:** [extraction-quality-results.json](file:///Users/nishant/Desktop/Flame-2.0/backend/scripts/extraction-quality-results.json)  
**Official Contract Changes:** None (`agent-search/1` preserved)

---

## 1. Root-Cause Findings from Phase 9.2

1. **`cloudflare-workers-limits` (`0` headings):** Confirmed bug — cleaned HTML had **`31` real headings**, but Mozilla Readability stripped all `31`. `extractContent.js` only triggered `dom-fallback` when both headings *and* code blocks were dropped, missing pure heading loss.
2. **`sqlite-faq` (`0` headings):** Not an extraction bug — source HTML itself contains only **1** `<h1>` (`Frequently Asked Questions`) and formats Q&A items with `<blockquote>`/`<p>` instead of heading tags.
3. **Permalink glyphs (`¶`, `#`) in headings:** `extractBlocks.js` copied anchor link characters verbatim (e.g., `HTTP#`, `Coroutines¶`, `6.4 Bash Conditional Expressions ¶`).
4. **Oversized slices (`4,994` and `3,297` tokens):** `segmenter.js` only split oversized `table` and `paragraph` blocks; oversized `code`, `list`, and `quote` blocks were never split.
5. **Duplicate slices (`7` total):** `segmenter.js` emitted exact duplicate slice text when identical blocks appeared across sections.

---

## 2. Targeted Fixes Made

- **[extractBlocks.js](file:///Users/nishant/Desktop/Flame-2.0/backend/src/utils/extractBlocks.js):** Added `cleanHeadingPermalinks()` to strip trailing `¶` and `#` glyphs from headings while preserving `C#` and `F#`.
- **[extractContent.js](file:///Users/nishant/Desktop/Flame-2.0/backend/src/services/extractContent.js):** Added `readabilityDroppedHeadings = readabilityHeadings === 0 && fallbackHeadings >= 3` to trigger `dom-fallback` when Readability strips section headings.
- **[segmenter.js](file:///Users/nishant/Desktop/Flame-2.0/backend/src/services/segmenter.js):**
  - Added `splitLinesByLimit()` to split oversized `code` (preserving fenced language tags), `list`, and `quote` blocks when exceeding `maxSliceChars`.
  - Deduplicated exact duplicate slice contents (length `>= 40` chars) deterministically while keeping SHA-256 slice IDs stable.

Note: `/inspect` continues to rank slices *before* applying its `MAX_OUTLINE_SLICES = 200` cap, so the highest-ranked slices for any query are always preserved even on `300`-slice pages like RFC 9110.

---

## 3. Before vs. After Comparison (`topK = 3`, `20` Questions)

| Metric | Baseline (Before) | Final (After) | Delta |
|---|---:|---:|---|
| Dataset size | `20` | `20` | — |
| Answers found (`topK = 3`) | `19 / 20` (`95.0%`) | `19 / 20` (`95.0%`) | Maintained |
| Failed retrievals | `1` | `1` | Maintained |
| Relevant slice precision (`@3`) | `62.7%` | `62.7%` | Maintained |
| **MRR@3** | `0.850` | **`0.875`** | **`+0.025`** |
| **Oversized slices (`> 8,500` chars)** | `2` | **`0`** | **`-2` (100% eliminated)** |
| **Duplicate slices** | `7` | **`3`** | **`-4` (-57%)** |
| **Missing-heading pages** | `2` | **`1`** | **`-1` (Cloudflare restored)** |
| **Pages with permalink glyphs (`¶`, `#`)** | `4` | **`0`** | **`-4` (100% eliminated)** |
| Tiny slices (`< 40` chars) | `5` | `5` | Unchanged (stub sections retained) |

---

## 4. Retrieval Miss & Non-Rank-1 Analysis

- **Only miss in top-3 (`q04-node-agent`):** *"What is the purpose of http.Agent in Node.js?"* returned `new Agent([options])`, `agent.maxSockets`, and `agent.maxFreeSockets` — all Agent subsections, which discuss socket/connection pooling rather than the exact `Agent` + `connection` phrasing in the class intro.
- **Answered at rank 2:** `q02-mdn-content-type`, `q10-py-create-task`, `q19-owasp-dns` (3 questions; all others found at rank 1).
- **Remaining 3 duplicate slices:** Short `< 40`-char stub slices intentionally excluded from deduplication so tiny markers/notes aren't discarded blindly.

---

## 5. Verification & Compatibility (`node v24.24.0`)

- **New regression tests:** [phase9-3-quality.test.js](file:///Users/nishant/Desktop/Flame-2.0/backend/tests/phase9-3-quality.test.js) (`4` tests: permalink cleanup preserving `C#`/`F#`, Readability heading-loss fallback, duplicate slice dedup + deterministic IDs, oversized code/list splitting).
- **`npm test`:** **86 tests — 86 passed, 0 failed, 0 skipped** (`1340.6 ms`).
- **`npm run build --workspace=frontend`:** **PASS** (Vite `v6.4.6`, `365 ms`).
- **Contract / Security:** `agent-search/1` unchanged, `/inspect` capped at `200` slices (ranked first), exact `cl100k_base` token counts preserved, SSRF guards untouched.

---

## 6. Limitations

- `sqlite-faq` uses `<blockquote>`/`<p>` instead of `<h*>` tags in its source HTML, so no heading-level fallback can recover semantic headings there without heuristic styling inference.
- Evaluation used deterministic `answerTerms` matching across opened top-3 slice contents; subtle paraphrases could require human reading for nuance.
- The `5` tiny slices (`< 40` chars) were left untouched rather than merged across headings to avoid altering unrelated section boundaries.
