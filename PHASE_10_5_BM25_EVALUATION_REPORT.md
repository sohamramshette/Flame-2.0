# SmartSlice Phase 10.5 — BM25 Core Evaluation & Ranking Audit

**Date:** 2026-12-26  
**Checkpoint:** `f1cf14e` (`checkpoint: SmartSlice Phase 10.3 retrieval optimization`)  
**Runtime:** Node.js `v24.24.0` (LTS)  
**Evaluation Script:** [eval-bm25.js](file:///Users/nishant/Desktop/Flame-2.0/backend/scripts/eval-bm25.js)  
**Results JSON:** [bm25-evaluation-results.json](file:///Users/nishant/Desktop/Flame-2.0/backend/scripts/bm25-evaluation-results.json)  
**Production Code Changes:** None (data does not justify arbitrary BM25 weight tuning)

---

## 1. Existing BM25 Implementation

Documented from [ranker.js](file:///Users/nishant/Desktop/Flame-2.0/backend/src/services/ranker.js) and [buildSearchDocument.js](file:///Users/nishant/Desktop/Flame-2.0/backend/src/utils/buildSearchDocument.js):

- **Formula:**
  $$\text{score}(q, d) = \sum_{t \in q} \text{IDF}(t) \cdot \frac{tf(t,d)\cdot(k_1+1)}{tf(t,d) + k_1\cdot\left(1 - b + b \cdot \frac{|d|}{\text{avgdl}}\right)}$$
- **IDF:** `Math.log(1 + (N - df + 0.5) / (df + 0.5))`
- **Parameters:** `k1 = 1.5`, `b = 0.75`
- **Field Weights:** `pageTitle: 1`, `heading: 3`, `headingPath: 2`, `body: 1`, `tableHeader: 2`, `codeIdentifier: 1.5`
- **Tokenization:** Unicode `NFKC` + lowercase, preserving compound technical identifiers (`v2.4.1`, `CVE-2025-12345`, `2025-02-14`) plus sub-parts. Conservative stop-word list intentionally retains logical/legal modals (`not`, `no`, `shall`, `may`, `must`, `all`, `any`).
- **Post-BM25 Adjustments (Phase 10.3):** `+0.35` per matched numeric/section token, `+1.5` per verbatim `"quoted phrase"`, `-0.4` on review/comment/feedback headings when official sections also match and the query does not ask for reviews.
- **Tie-breaking:** Deterministic by `originalPosition` ascending.

---

## 2. Controlled Experiment Results (`21`-Query Deterministic Corpus)

Dataset: `18` existing queries from [rankingCorpus.js](file:///Users/nishant/Desktop/Flame-2.0/backend/tests/fixtures/rankingCorpus.js) + `3` new cases (exact numeric balance-sheet table row, `CVE-2025-12345` + `v2.4.1`, and planted review recall notice). Every candidate was judged strictly against fixture evidence.

| Experiment | P@1 | P@3 | R@5 | R@10 | MRR | NDCG@5 | Avg Time (ms/q) |
|---|---:|---:|---:|---:|---:|---:|---:|
| `1_current_default (k1=1.5, b=0.75)` | `1.000` | `0.357` | `1.000` | `1.000` | `1.000` | `1.000` | `0.133` |
| `2_flat_weights (all=1.0)` | `1.000` | `0.357` | `1.000` | `1.000` | `1.000` | `1.000` | `0.038` |
| `3_high_heading (heading=5, path=3)` | `1.000` | `0.357` | `1.000` | `1.000` | `1.000` | `1.000` | `0.033` |
| `4_high_table_header (tableHeader=4)` | `1.000` | `0.357` | `1.000` | `1.000` | `1.000` | `1.000` | `0.034` |
| `5_k1_1.2_b_0.75` | `1.000` | `0.357` | `1.000` | `1.000` | `1.000` | `1.000` | `0.035` |
| `6_k1_1.2_b_0.50` | `1.000` | `0.357` | `1.000` | `1.000` | `1.000` | `1.000` | `0.029` |
| `7_k1_2.0_b_0.75` | `1.000` | `0.357` | `1.000` | `1.000` | `1.000` | `1.000` | `0.031` |
| `8_k1_1.5_b_0.25` | `1.000` | `0.357` | `1.000` | `1.000` | `1.000` | `1.000` | `0.042` |

*(Note: `P@3 = 0.357` reflects single-relevant-slice labeling per query: `1/3` = `0.333` max on 1-label queries plus one 2-label case. All 8 configurations achieved ceiling performance.)*

---

## 3. Baseline Context on Real Webpages (Phases 9.3–9.4)

Across the `20`-question × `12`-real-webpage evaluation (`184–200` slices on large docs):
- **Top 1:** `P@1 = 0.800`, `avg reduction = 90.4%`
- **Top 3:** `R@3 = 0.950`, `MRR@3 = 0.875`, `avg reduction = 75.9%` (`83.6%` median)
- **Top 5:** `R@5 = 1.000`, `avg reduction = 65.5%`
- A live re-run of the 7-config BM25 sweep hit an upstream `UPSTREAM_TIMEOUT` (`504`) on one of the 12 external sites during this session, so live ablation results are not fabricated or substituted.

---

## 4. Ranking Weaknesses & Recommended Future Improvements

1. **Deterministic corpus saturation:** The 2–10 slice fixture corpus saturates at `1.000` across all configs; a larger **offline HTML-cached hard-negative corpus** (saved locally to eliminate network timeouts) is needed to meaningfully tune `k1`/`b`.
2. **Plural / morphological normalization:** `tokenizeText` preserves exact terms without light stemming (e.g., `limits` vs. `limit`, `retries` vs. `retry`).
3. **Sub-slice / table-row extraction for `too_much_text`:** On `A1-18`, `A1-20`, `A1-21`, the right slice was found, but returning smaller surrounding row-windows would cut tokens without sacrificing answer coverage.

**Decision:** Keep current BM25 parameters (`k1 = 1.5`, `b = 0.75`) and field weights unchanged until evaluated against a harder offline cached corpus.

---

## 5. Regression Verification (`node v24.24.0`)

- **`npm test`:** **91/91 passed** (`0` failed, `0` skipped).
- **`npm run build --workspace=frontend`:** **PASS** (Vite `v6.4.6`).
- **Official `run-benchmark.sh` `MODE=check`:** **`Engine smoke check passed.`**
- **Git commit:** `f1cf14e` (no production files modified; only evaluation script, JSON, and report added).
- **`MODE=final` / remote practice:** Not executed.
