# SmartSlice Phase 9.4 — Token Reduction Evaluation

**Date:** 2026-12-26  
**Runtime:** Node.js `v24.24.0` (LTS)  
**Evaluation Script:** [eval-token-reduction.js](file:///Users/nishant/Desktop/Flame-2.0/backend/scripts/eval-token-reduction.js)  
**Per-Question Results:** [token-reduction-results.json](file:///Users/nishant/Desktop/Flame-2.0/backend/scripts/token-reduction-results.json)  
**Aggregate Summary:** [token-reduction-summary.json](file:///Users/nishant/Desktop/Flame-2.0/backend/scripts/token-reduction-summary.json)  
**Production Code Changes:** None (empirical measurement only; no BM25 weight tuning)

---

## 1. Methodology

- Reused all **20 questions** across all **12 real public webpages** from Phase 9.2/9.3.
- Executed the actual `createInspectController` and `createOpenController` handlers so token counts reflect **real content returned by `/open`**, never theoretical slice estimates.
- Tokenizer: `js-tiktoken` (`cl100k_base`), deduplicated by `slice_id`.
- Formula: `Token Reduction (%) = ((Full Readable Page Tokens - Opened Slice Tokens) / Full Readable Page Tokens) * 100`.
- Verified `allInspectCappedAt200: true` and `allTokenCountsExact: true` across every question.

---

## 2. Configuration Comparison (`Top 1 / 3 / 5 / 10`)

| Configuration | Answers Found | Failed | Answer Coverage | Avg Reduction | Median Reduction | Avg Opened Tokens | Precision |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Top 1 slice** | `16 / 20` | `4` | `80.0%` | **`90.4%`** | **`96.2%`** | `464` | `80.0%` |
| **Top 3 slices** | `19 / 20` | `1` | **`95.0%`** | **`75.9%`** | **`83.6%`** | `1,289` | `62.7%` |
| **Top 5 slices** | **`20 / 20`** | `0` | **`100.0%`** | `65.5%` | `73.5%` | `2,002` | `47.9%` |
| **Top 10 slices** | `20 / 20` | `0` | `100.0%` | `49.6%` | `50.7%` | `3,536` | `33.5%` |

- **Recommended default (`Top 3`):** Exceeds the hackathon **`70%`** token-reduction target (`75.9%` average, `83.6%` median) while achieving **`95.0%` answer coverage**.

---

## 3. Per-Question Results (`Top 3` Slices)

| Question ID | Full Page Tokens | `/inspect` Slices | Opened (Top 3) Tokens | Reduction % | Answer Found | First Hit Rank |
|---|---:|---:|---:|---:|---|---:|
| `q01-mdn-json` | 5,247 | 19 | 926 | `82.4%` | Yes | 1 |
| `q02-mdn-content-type` | 5,247 | 19 | 1,315 | `74.9%` | Yes | 2 |
| `q03-node-timeout` | 29,044 | 184 | 315 | `98.9%` | Yes | 1 |
| `q04-node-agent` | 29,044 | 184 | 208 | `99.3%` | No (top-3) | 5 |
| `q05-rfc-413` | 100,568 | 200 | 2,098 | `97.9%` | Yes | 1 |
| `q06-rfc-429-or-404` | 100,568 | 200 | 488 | `99.5%` | Yes | 1 |
| `q07-wiki-429` | 9,595 | 29 | 570 | `94.1%` | Yes | 1 |
| `q08-wiki-418` | 9,595 | 29 | 2,029 | `78.9%` | Yes | 1 |
| `q09-py-gather` | 10,581 | 25 | 2,079 | `80.4%` | Yes | 1 |
| `q10-py-create-task` | 10,581 | 25 | 1,611 | `84.8%` | Yes | 2 |
| `q11-sqlite-fk` | 5,546 | 8 | 2,641 | `52.4%` | Yes | 1 |
| `q12-sqlite-thread` | 5,546 | 8 | 2,397 | `56.8%` | Yes | 1 |
| `q13-cf-memory` | 4,527 | 30 | 640 | `85.9%` | Yes | 1 |
| `q14-cf-cpu` | 4,527 | 30 | 637 | `85.9%` | Yes | 1 |
| `q15-go-errors` | 22,743 | 58 | 1,593 | `93.0%` | Yes | 1 |
| `q16-go-defer` | 22,743 | 58 | 1,971 | `91.3%` | Yes | 1 |
| `q17-express-router` | 3,220 | 18 | 1,036 | `67.8%` | Yes | 1 |
| `q18-bash-z` | 1,058 | 2 | 1,101 | `-4.1%` | Yes | 1 |
| `q19-owasp-dns` | 5,019 | 24 | 1,548 | `69.2%` | Yes | 2 |
| `q20-w3c-scope` | 808 | 4 | 580 | `28.2%` | Yes | 1 |

---

## 4. Inefficient Retrieval Observations

1. **Short pages with overlap (`q18-bash-z`, `-4.1%`):** On a `1,058`-token, `2`-slice page, opening both slices includes the `200`-char `[...overlap]` prefix (`1,101` tokens > `1,058`). Short pages with `<= 2` slices gain little from opening multiple overlapping chunks.
2. **Coarse source HTML (`sqlite-faq`, `52.4%`–`56.8%`):** With no `<h*>` tags per question in source HTML, each slice is ~`700–900` tokens.
3. **Below Top-3 miss (`q04-node-agent`, rank `5`):** Agent class intro ranked `5th` behind narrower Agent option subsections (`new Agent([options])`, `agent.maxSockets`, `agent.maxFreeSockets`).

No code changes were made because Top 3 already clears **`75.9%` average token reduction** and **`95.0%` answer coverage** (and Top 5 reaches **`100%` coverage**).

---

## 5. Regression & Contract Verification (`node v24.24.0`)

- **`npm test`:** **86/86 passed** (`0` failed, `0` skipped, `1354.5 ms`)
- **`npm run build --workspace=frontend`:** **PASS** (Vite `v6.4.6`, `364 ms`)
- **Official `run-benchmark.sh` `MODE=check`** (port `8790`, `QUERY="https://example.com/"`): **`Engine smoke check passed.`** (exit code `0`)
- **`agent-search/1` contract:** Unchanged. `/inspect` capped at `200` slices; every returned `slice_id` openable; `cl100k_base` token counts match exactly; SSRF guards and byte limits intact.

---

## 6. Limitations

- Full readable page token count measures extracted readable blocks (`extractContent`), **not** raw HTML markup (which would be substantially larger, meaning raw-HTML reduction would be even higher than the conservative readable-text figures above).
- Dataset contains `20` questions across `12` technical/documentation sites; results on JS-heavy SPAs or non-technical prose may differ.

---

## 7. Verdict

**PASS — TARGET MET**

With **Top 3** slices returned via `/open`, SmartSlice achieves **`75.9%` average (`83.6%` median) exact `cl100k_base` token reduction** against full readable page text while maintaining **`95.0%` answer coverage** (`100.0%` at Top 5), with zero contract regressions.
