# SmartSlice Phase 10.16 — Aggregate Ranking Evaluation

## Baseline audit

- HEAD remained `bd7be93b4e56e6288ff3423eb34a9e89840c3cde`.
- The worktree was already dirty from the preceding phases; no staged changes were present.
- Before Phase 10.16, 12 tracked files had modifications (`README.md`, `backend/.env.example`, `backend/package.json`, the find/inspect/open controllers, discovery/fetch/page-pipeline and two search-provider services, and `backend/tests/fetch-page.test.js`). Their tracked diff was 532 insertions and 72 deletions.
- Existing untracked Phase 10.9–10.15 reports and Phase 10.12–10.13 support files were left untouched.
- This phase added only the offline evaluator and synthetic fixture, plus this report. Production ranker, BM25, segmentation, table slicing, and token limits were not changed.
- No reset, revert, cherry-pick, or commit was performed. `.env` was not staged or included in the report.

## Evaluation method

The deterministic corpus in `backend/tests/fixtures/aggregate-intent-corpus.js` contains 14 paired queries: seven aggregate-intent queries and seven non-aggregate controls. It covers overall sales versus categories, medal totals versus sports, province population versus subdivisions, financial totals versus line items, annual rainfall versus months, and historical impact summaries versus event details. Competing slices include wrong years and entities, as well as line-item/category hard negatives.

`backend/scripts/evaluate-aggregate-intent.js` runs the unchanged production `rankSlices` first, then compares experimental post-BM25 variants:

- `heading`: +1.3 for a summary cue in heading/path/caption, for aggregate queries.
- `proximity`: up to +0.6 based on query-term proximity to summary cues.
- `exact_heading`: +0.4 when a quoted phrase occurs in the heading/path/caption, for aggregate queries.
- `combined`: all three signals.

These weights are exploratory, not calibrated production values. The exact-phrase non-aggregate control verifies that the aggregate-only candidate does not change ordinary exact-phrase ranking. Metrics are P@1, MRR, Recall@5, mean expected-evidence rank, and mean tokens in the selected slice. The expected labels and content are synthetic fixture data, not human relevance judgments over live results.

## Aggregate metrics

| Variant | Queries | P@1 | MRR | Recall@5 | Mean expected rank | Mean selected tokens |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline — all | 14 | 0.9286 | 0.9643 | 1.0000 | 1.0714 | 27.71 |
| Heading — all | 14 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 26.64 |
| Proximity — all | 14 | 0.9286 | 0.9643 | 1.0000 | 1.0714 | 27.71 |
| Exact heading — all | 14 | 0.9286 | 0.9643 | 1.0000 | 1.0714 | 27.71 |
| Combined — all | 14 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 26.64 |
| Baseline — aggregate | 7 | 0.8571 | 0.9286 | 1.0000 | 1.1429 | 26.29 |
| Heading — aggregate | 7 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 24.14 |
| Proximity — aggregate | 7 | 0.8571 | 0.9286 | 1.0000 | 1.1429 | 26.29 |
| Exact heading — aggregate | 7 | 0.8571 | 0.9286 | 1.0000 | 1.1429 | 26.29 |
| Combined — aggregate | 7 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 24.14 |
| Baseline — non-aggregate | 7 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 29.14 |
| All candidate variants — non-aggregate | 7 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 29.14 |

The aggregate heading and combined variants improved the fixture by one query, from 6/7 to 7/7 at rank 1. Mean selected tokens fell by 2.15 for aggregate queries (about 8.2%) and by 1.07 overall (about 3.9%); there was no token increase. Non-aggregate results were unchanged.

## Paired query results

Heading and combined selections are the same for every fixture query. Proximity and exact-heading ablations leave every selected rank and slice unchanged from baseline.

| Query | Type | Baseline expected rank / selected slice (tokens) | Heading + combined expected rank / selected slice (tokens) |
| --- | --- | --- | --- |
| `product-sales-total` | Aggregate | 1 / `sales-overall-2024` (22) | 1 / `sales-overall-2024` (22) |
| `product-sales-category` | Non-aggregate | 1 / `sales-electronics-2024` (37) | 1 / `sales-electronics-2024` (37) |
| `medal-total` | Aggregate | 2 / `medals-weightlifting` (45) | 1 / `medals-overall-sydney-2000` (30) |
| `medal-sport` | Non-aggregate | 1 / `medals-weightlifting` (45) | 1 / `medals-weightlifting` (45) |
| `province-population` | Aggregate | 1 / `population-saskatchewan-2016` (31) | 1 / `population-saskatchewan-2016` (31) |
| `regional-population` | Non-aggregate | 1 / `population-regina-2016` (30) | 1 / `population-regina-2016` (30) |
| `expense-total` | Aggregate | 1 / `expenses-total-2023` (21) | 1 / `expenses-total-2023` (21) |
| `expense-total-exact` | Aggregate | 1 / `expenses-total-2023` (21) | 1 / `expenses-total-2023` (21) |
| `expense-line-item` | Non-aggregate | 1 / `expenses-salaries-2023` (29) | 1 / `expenses-salaries-2023` (29) |
| `annual-rainfall` | Aggregate | 1 / `rainfall-annual-2025` (21) | 1 / `rainfall-annual-2025` (21) |
| `monthly-rainfall` | Non-aggregate | 1 / `rainfall-july-2025` (24) | 1 / `rainfall-july-2025` (24) |
| `earthquake-impact` | Aggregate | 1 / `earthquake-impact-1906` (23) | 1 / `earthquake-impact-1906` (23) |
| `earthquake-fire-detail` | Non-aggregate | 1 / `earthquake-fires-1906` (27) | 1 / `earthquake-fires-1906` (27) |
| `exact-phrase-hard-negative` | Non-aggregate | 1 / `exact-mars-phrase` (12) | 1 / `exact-mars-phrase` (12) |

### Ablations and score effects

- **Heading:** corrected only `medal-total`; the summary slice received a 1.3-point bonus and moved ahead of the sports slice. Other aggregate selections stayed correct, including wrong-year and wrong-country distractors.
- **Proximity:** changed some scores but not any selected slice or expected rank.
- **Exact heading:** did not change a rank. On `expense-total-exact`, the expected summary score increased by 0.4; the expected slice already ranked first. The non-aggregate exact-phrase control remained unchanged.
- **Combined:** matched the heading-only ranking outcome; proximity and exact-heading added no further ranking improvement on this corpus.

## Relation to observed benchmark evidence

Phase 10.15 measured the actual Ukraine query with Weightlifting at rank 1 (score 2.298777) and the Bronze evidence at rank 5 (score 1.937033), a 0.361744 score gap. Its term-frequency comparison showed `total` favored Weightlifting (7 versus 2), while `medals` favored Bronze (2 versus 1); year contribution was equal. This supports an aggregate-intent ranking hypothesis, but this phase did **not** replay the candidate against the original fetched page slices. The synthetic `medal-total` case has a different baseline score margin (1.2067), so its successful flip is not proof that the real Ukraine evidence would move or that any benchmark failure is fixed.

## Verification and decision

- Offline paired evaluator: passed; deterministic local corpus only.
- `npm test`: **111/111 passed**.
- `npm run build --workspace=frontend`: **passed**.
- Official direct-URL `MODE=check` (`https://example.com/`): **passed**.
- Official natural-language `MODE=check` (`W3C WAI tables tutorial header cells`): **passed**.
- `MODE=practice`: **not run**; participant information was not authorized for submission.
- `MODE=final`: **not run**.
- The official checks exercised the unchanged production implementation, not the experimental ranking variants.

**Recommendation: keep all candidate ranking signals experimental.** The fixture shows a promising, isolated heading-cue effect and no regression in its seven non-aggregate controls, but the corpus is small and synthetic. The next step is to build a deterministic replay from the actual Ukraine fetched slices (and other observed aggregate failures), then test heading presence, source-specific score margins, and non-aggregate hard negatives before considering any production change. No retrieval improvement or benchmark fix is claimed.
