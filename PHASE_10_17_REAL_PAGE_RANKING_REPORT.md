# SmartSlice Phase 10.17 — Real-Page Aggregate Ranking Validation

## Executive result

The exact Phase 10.15 Ukraine page replay could not be reconstructed: the saved reports contain the query and two ranked-slice measurements, but not the source URL or the original 33 extracted slices. No replacement fetch was treated as the same page. The recorded baseline is preserved below; candidate results for that exact page are **NOT RUN**.

An expanded, deterministic synthetic corpus was evaluated instead. It includes a Ukraine-like page proxy and adversarial entity/category slices. The aggregate-gated heading candidate and combined candidate each produced one query win and one query loss, leaving aggregate P@1 and MRR unchanged. The loss is a correct entity-specific category slice displaced by a generic summary heading. **Do not promote either candidate.**

## 1. Baseline and exact-page reproducibility

- Current HEAD: `bd7be93b4e56e6288ff3423eb34a9e89840c3cde`.
- The worktree was already dirty from Phases 10.12–10.16. No staged changes were present. This phase did not alter tracked production files or Git refs.
- The original query, recorded in [the Phase 10.15 report](./PHASE_10_15_AUTHENTICATED_BENCHMARK_REPORT.md), was `Ukraine total medals Sydney 2000 Olympics`.
- Source description: a task-specific Grokipedia result, `/find` position 3. **Exact source URL: NOT RECORDED.**
- `/inspect` returned 33 slices. The original HTML and per-slice trace are not stored locally; the Phase 10.7 report also records that the A1-21 original HTML/slice trace was unavailable.
- The only recorded ranked entries are:

| Recorded rank | Slice | Score | Tokens | Evidence |
| ---: | --- | ---: | ---: | --- |
| 1 | Weightlifting | 2.298777 | 558 | Did not contain the expected total |
| 5 | Bronze | 1.937033 | 547 | Contained the expected total, 23 |
| Other 31 slices | IDs, ranks, scores, tokens | NOT RECORDED | NOT RECORDED | NOT RECORDED |

The top-minus-expected score margin was `2.298777 - 1.937033 = 0.361744`; expected-evidence reciprocal rank was `1/5 = 0.2`. The original selected/top slice was Weightlifting (558 tokens); Bronze required a lower-ranked open (547 tokens).

The available production ranking configuration is `k1=1.5`, `b=0.75`; field weights are title 1, heading 3, heading path 2, body 1, table caption/header 2, and code metadata 1.5. The query had no quoted phrase; both recorded slices matched the numeric term `2000` and received the same numeric bonus. The Phase 10.15 term-frequency analysis found `total` 7 vs. 2 and `medals` 1 vs. 2 for Weightlifting vs. Bronze, respectively; the year contribution was equal.

Because the URL and original slice objects are missing, this phase cannot recompute the baseline score list, inspect the original heading/caption fields, or verify all 33 ranks. A new fetch would not establish that it is the same page version or slice set. **No new fetch was used as a substitute.**

## 2. Exact-page candidate replay

| Variant | Expected Bronze rank / RR | Score margin | Top slice / tokens | Ordering signal |
| --- | --- | ---: | --- | --- |
| Recorded baseline | 5 / 0.2 | 0.361744 | Weightlifting / 558 | Recorded BM25 term-frequency difference; numeric bonus equal |
| Heading-only candidate | NOT RUN | NOT RUN | NOT RUN | Original slices and heading/caption data unavailable |
| Combined candidate | NOT RUN | NOT RUN | NOT RUN | Original slices and heading/caption data unavailable |

The synthetic proxy results later in this report must not be read as a replay or a fix for the actual A1-21 trace.

## 3. Expanded deterministic corpus and ablations

The offline corpus in `backend/tests/fixtures/aggregate-intent-corpus.js` now has **23 queries**: 10 aggregate-intent and 13 non-aggregate. It retains the prior competing cases for sales/categories, national and regional population, financial totals/line items, annual/monthly rainfall, and historical summaries/events. It adds:

- A same-fixture-page Ukraine-like set of overall, Bronze, Gold, Silver, sport, athlete, year, and country slices, including the total located in a category slice rather than the generic summary.
- Athlete `Mira Volkov` and associated facts are explicitly synthetic test data, not claims about the historical page.
- Northstar division revenue versus a generic 2024 overall summary, including cases where the exact-entity category answer is correct and where the generic aggregate answer is correct.
- Wrong year/country and line-item/event hard negatives.

The expanded evaluator in `backend/scripts/evaluate-aggregate-intent.js` uses unchanged production `rankSlices` as its baseline. It compares:

- **Baseline:** production BM25 unchanged.
- **Heading (`heading`):** +1.3 for a summary cue in heading/path/caption, gated on aggregate-intent query terms. This is the Phase 10.16 heading-only candidate.
- **Ungated heading:** the same heading bonus for all queries, isolating the effect of the intent gate.
- **Aggregate intent only:** up to +0.6 for query terms near aggregate cues in slice text, gated on aggregate-intent queries, with no heading bonus.
- **Exact heading:** +0.4 for a quoted phrase in heading/path/caption on aggregate-intent queries.
- **Combined:** gated heading + aggregate-intent proximity + exact-heading signals.

These are experimental evaluator-only scores; no production ranker code or parameters changed. `Score margin` below means top score minus expected-evidence score (zero when the expected evidence is top-ranked).

### Paired metrics

| Variant | Split | n | P@1 | MRR | Recall@5 | Mean evidence rank | Mean selected tokens |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline | All | 23 | 0.8696 | 0.9193 | 0.9565 | 1.3478 | 27.04 |
| Heading | All | 23 | 0.8696 | 0.9193 | 0.9565 | 1.3478 | 26.52 |
| Ungated heading | All | 23 | 0.8696 | 0.9275 | 1.0000 | 1.1739 | 26.48 |
| Aggregate intent only | All | 23 | 0.8696 | 0.9193 | 0.9565 | 1.3478 | 27.04 |
| Exact heading | All | 23 | 0.8696 | 0.9193 | 0.9565 | 1.3478 | 27.04 |
| Combined | All | 23 | 0.8696 | 0.9193 | 0.9565 | 1.3478 | 26.52 |
| Baseline | Aggregate | 10 | 0.9000 | 0.9500 | 1.0000 | 1.1000 | 25.40 |
| Heading | Aggregate | 10 | 0.9000 | 0.9500 | 1.0000 | 1.1000 | 24.20 |
| Ungated heading | Aggregate | 10 | 0.9000 | 0.9500 | 1.0000 | 1.1000 | 24.20 |
| Aggregate intent only | Aggregate | 10 | 0.9000 | 0.9500 | 1.0000 | 1.1000 | 25.40 |
| Exact heading | Aggregate | 10 | 0.9000 | 0.9500 | 1.0000 | 1.1000 | 25.40 |
| Combined | Aggregate | 10 | 0.9000 | 0.9500 | 1.0000 | 1.1000 | 24.20 |
| Baseline | Non-aggregate | 13 | 0.8462 | 0.8956 | 0.9231 | 1.5385 | 28.31 |
| Heading | Non-aggregate | 13 | 0.8462 | 0.8956 | 0.9231 | 1.5385 | 28.31 |
| Ungated heading | Non-aggregate | 13 | 0.8462 | 0.9103 | 1.0000 | 1.2308 | 28.23 |
| Aggregate intent only | Non-aggregate | 13 | 0.8462 | 0.8956 | 0.9231 | 1.5385 | 28.31 |
| Exact heading | Non-aggregate | 13 | 0.8462 | 0.8956 | 0.9231 | 1.5385 | 28.31 |
| Combined | Non-aggregate | 13 | 0.8462 | 0.8956 | 0.9231 | 1.5385 | 28.31 |

### Per-query wins, losses, and ties

Comparison is by reciprocal rank against baseline. IDs not listed as wins/losses are ties.

| Variant | All queries | Aggregate queries | Non-aggregate queries |
| --- | --- | --- | --- |
| Heading | 1 win (`medal-total`), 1 loss (`northstar-total-category-evidence`), 21 ties | 1 win, 1 loss, 8 ties | 0 wins, 0 losses, 13 ties |
| Combined | 1 win (`medal-total`), 1 loss (`northstar-total-category-evidence`), 21 ties | 1 win, 1 loss, 8 ties | 0 wins, 0 losses, 13 ties |
| Aggregate intent only | 0 wins, 0 losses, 23 ties | 0 wins, 0 losses, 10 ties | 0 wins, 0 losses, 13 ties |
| Exact heading | 0 wins, 0 losses, 23 ties | 0 wins, 0 losses, 10 ties | 0 wins, 0 losses, 13 ties |
| Ungated heading | 3 wins (`medal-total`, `page-ukraine-country-table`, `page-ukraine-medals-no-total`), 2 losses (`northstar-total-category-evidence`, `northstar-division-no-total`), 18 ties | 1 win, 1 loss, 8 ties | 2 wins, 1 loss, 10 ties |

### Ukraine-like synthetic page query categories

These rows use the synthetic fixture page, not the unavailable historical extraction.

| Query case | Expected slice | Baseline rank / RR / margin / top / tokens | Heading rank / RR / margin / top / tokens | Intent-only rank / RR / margin / top / tokens | Combined rank / RR / margin / top / tokens |
| --- | --- | --- | --- | --- | --- |
| Overall medal total | Bronze category | 1 / 1 / 0 / Bronze / 23 | 1 / 1 / 0 / Bronze / 23 | 1 / 1 / 0 / Bronze / 23 | 1 / 1 / 0 / Bronze / 23 |
| Individual sport results | Weightlifting | 1 / 1 / 0 / Weightlifting / 33 | 1 / 1 / 0 / Weightlifting / 33 | 1 / 1 / 0 / Weightlifting / 33 | 1 / 1 / 0 / Weightlifting / 33 |
| Athlete-specific result | Mira Volkov | 1 / 1 / 0 / Mira Volkov / 30 | 1 / 1 / 0 / Mira Volkov / 30 | 1 / 1 / 0 / Mira Volkov / 30 | 1 / 1 / 0 / Mira Volkov / 30 |
| Year-specific bronze result | Bronze category | 1 / 1 / 0 / Bronze / 23 | 1 / 1 / 0 / Bronze / 23 | 1 / 1 / 0 / Bronze / 23 | 1 / 1 / 0 / Bronze / 23 |
| Country medal table | Overall summary | 2 / 0.5 / 0.2123 / Weightlifting / 33 | 2 / 0.5 / 0.2123 / Weightlifting / 33 | 2 / 0.5 / 0.2123 / Weightlifting / 33 | 2 / 0.5 / 0.2123 / Weightlifting / 33 |
| Medals, no total requested | Overall summary | 7 / 0.1429 / 1.2416 / Bronze / 23 | 7 / 0.1429 / 1.2416 / Bronze / 23 | 7 / 0.1429 / 1.2416 / Bronze / 23 | 7 / 0.1429 / 1.2416 / Bronze / 23 |

Ungated heading moved the country-table case from rank 2 to 1 and the no-total case from rank 7 to 3, but the latter still had Bronze—not the expected summary—as top slice.

The retained Phase 10.16 synthetic `medal-total` case also accounts for the heading/combined win; it is an idealized case where the expected evidence is in the summary slice, not the Bronze category:

| Variant | Expected rank / RR | Score margin | Top slice / tokens |
| --- | --- | ---: | --- |
| Baseline | 2 / 0.5 | 1.2067 | Weightlifting / 45 |
| Heading | 1 / 1 | 0 | Medal Summary / 30 |
| Aggregate intent only | 2 / 0.5 | 0.9667 | Weightlifting / 45 |
| Combined | 1 / 1 | 0 | Medal Summary / 30 |

The heading-only +1.3 summary-heading bonus changes this ranking. The aggregate-intent proximity-only ablation does not overcome the original margin.

### Adversarial exact-entity case and failure analysis

| Query case | Variant | Expected rank / RR | Score margin | Top slice / tokens |
| --- | --- | --- | ---: | --- |
| `northstar-total-category-evidence` | Baseline | 1 / 1 | 0 | Northstar Division / 22 |
|  | Heading | 2 / 0.5 | 0.5417 | Overall Revenue Summary / 25 |
|  | Aggregate intent only | 1 / 1 | 0 | Northstar Division / 22 |
|  | Combined | 2 / 0.5 | 0.5417 | Overall Revenue Summary / 25 |
| `northstar-division-no-total` | Baseline | 1 / 1 | 0 | Northstar Division / 22 |
|  | Ungated heading | 2 / 0.5 | 0.5281 | Overall Revenue Summary / 25 |

The heading-only and combined candidates promote a generic heading over an exact-entity category answer on an aggregate query. The aggregate-intent proximity-only ablation preserves the correct category, but did not change any expected rank in the corpus. This is a concrete synthetic counterexample to promoting a generic summary-heading bonus.

## 4. Promotion criteria and recommendation

| Criterion | Result |
| --- | --- |
| Improve actual Ukraine Bronze evidence rank | **Not demonstrated**; exact replay unavailable; synthetic overall-total proxy stayed rank 1 before and after |
| Improve aggregate ranking across multiple independent queries | **Fail**; gated heading/combined each have one win and one loss, with unchanged aggregate P@1 and MRR |
| Preserve non-aggregate results | Heading/combined preserve fixture non-aggregate metrics; ungated heading has one non-aggregate loss |
| Avoid material token increase | Mean selected tokens do not increase, but heading/combined increase selected context from 22 to 25 tokens on the Northstar failure |
| Backend tests and frontend build | Pass |
| Both official `MODE=check` paths | Pass on unchanged production ranking |

**Recommendation: reject promotion for now; keep candidates in the offline evaluator only.** The exact real-page improvement criterion is unverified, aggregate changes do not improve aggregate P@1/MRR overall, and a generic summary heading demonstrably harms an exact-entity category query. Next, obtain a sanitized, reproducible capture of the original public page URL and all 33 slices (including headings, paths, captions, text, and token counts), then replay baseline and candidate on that capture plus independent real-page hard negatives. Do not tune or promote from the synthetic proxy alone.

## 5. Verification and change scope

- Expanded offline evaluator: **passed**.
- `npm test`: **111/111 passed**.
- `npm run build --workspace=frontend`: **passed**.
- Official direct-URL `MODE=check` (`https://example.com/`): **passed**.
- Official natural-language `MODE=check` (`W3C WAI tables tutorial header cells`): **passed**.
- `MODE=practice` and `MODE=final`: **not run**.
- Production ranking, BM25 settings, token thresholds, and segmentation were not changed.
- No commit, reset, revert, cherry-pick, or ref update was made. Existing dirty Phase 10.12–10.16 state was preserved.
