# SmartSlice Phase 10.15 — Authenticated Benchmark Report

## 1. Baseline and worktree audit

- HEAD: `bd7be93b4e56e6288ff3423eb34a9e89840c3cde`.
- The worktree is not clean. It contains 12 modified tracked files and untracked Phase 10.9–10.14 reports, `backend/src/utils/diagnostics.js`, and `backend/tests/configured-search-provider.test.js`. No changes were staged or committed.
- `f85613e58368f690def19eb38ca62a6a86d2e23a` exists as a commit object and appears in the HEAD and `main` reflogs; no branch currently contains it.
- Comparing against `bd7be93` shows the Phase 10.10+ tracked edits as modifications. Comparing against `f85613e` shows seven paths as deleted because those paths are now untracked after the checkpoint was undone. Their worktree hashes match the blobs in `f85613e`; no content from that checkpoint was discarded. `PHASE_10_14_RETRIEVAL_RECOVERY_REPORT.md` is an additional untracked file not in `f85613e`.
- Phase 10.12 alias changes are present: `TAVILY_API_KEY` takes precedence, with `SEARCH_API_KEY` fallback; the sample configuration, README, test, and Phase 10.12 report are present.
- Phase 10.13 fetch-diagnostic classification correction and regression test are present, as is its report. No Phase 10.12/10.13 code change was found reverted.
- Root `.env` remains ignored and untracked. No credential values were inspected for this audit or included in this report.
- No reset, cherry-pick, revert, or commit was performed.

## 2. Regression verification

- `npm test`: **111/111 passed**.
- `npm run build --workspace=frontend`: **passed**.
- Official direct-URL `MODE=check` (`https://example.com/`): **passed**.
- Official natural-language `MODE=check` (`W3C WAI tables tutorial header cells`): **passed**.
- `MODE=final`: **not run**.

Phase 10.14's single authentication request returned HTTP 200 with one result using the legacy `SEARCH_API_KEY` fallback. No redundant authentication probe was sent in Phase 10.15.

## 3. Official practice benchmark

**Not run.** The official runner would transmit participant contact information to the remote benchmark service. The participant details previously provided in chat were not transmitted. No private resume handle was available locally.

| Requested measure | Phase 10.15 |
|---|---|
| Run ID | NOT RUN |
| Score / 55 | NOT RUN |
| Failure-category distribution | NOT RUN |
| Median returned tokens | NOT RUN |
| Runtime / transport failures | NOT RUN |
| Solved / unsolved task IDs | NOT RUN |

The comparison baseline remains Phase 10.8: **5/55**, 37 `missing_fact`, 3 `too_much_text`, 4 `wrong_value`, 2 `wrong_source`, 3 `wrong_order`, 1 `planted_text`, median 2,524 tokens. There is no Phase 10.15 score; no performance change is attributed to authentication or any code change.

## 4. Phase 10.14 selected-source fetch failures

Diagnostics from the six representative `/find → /inspect → /open` attempts provide the following classification:

| Case and selected source | Observed failure | Redirect | Content type / size | Access restriction | Extraction |
|---|---|---|---|---|---|
| A1-18 — Statistics Canada Saskatchewan page | Upstream HTTP 403; `/inspect` returned 502 | NOT RECORDED | Not reached; no content-type or size rejection recorded | Access denial is observed; anti-bot cause is unconfirmed | Not reached |
| A1-20 — Olympics.com Barcelona medal table | Request timeout after about 10 s; `/inspect` returned 504; no upstream status | NOT RECORDED | Not reached | NOT RECORDED | Not reached |
| Microsoft 2023 10-K — SEC.gov filing | Upstream HTTP 403; `/inspect` returned 502 | NOT RECORDED | Not reached; no content-type or size rejection recorded | Access denial is observed; anti-bot cause is unconfirmed | Not reached |
| Cloudflare Workers limits — preview host | DNS resolution failure; `/inspect` returned 502 | NOT RECORDED | Not reached | No evidence of an access restriction | Not reached |

No redirect rejection, unsupported content type, response-size rejection, or extraction failure was recorded for these four attempts. These distinctions are evidence-limited: the diagnostics did not record redirect hops or provider-side reasons for the 403s. No access restriction was bypassed.

## 5. Ukraine medal slice-ranking evidence

The query was `Ukraine total medals Sydney 2000 Olympics`. On the Phase 10.14 fetched page, `/inspect` returned 33 slices:

| Rank | Slice | Opened tokens | Score | Matched query terms |
|---:|---|---:|---:|---|
| 1 | Weightlifting | 558 | 2.298777 | `ukraine`, `total`, `medals`, `sydney`, `2000`, `olympics` |
| 5 | Bronze | 547 | 1.937033 | `ukraine`, `total`, `medals`, `sydney`, `2000`, `olympics` |

The top slice did not contain the expected aggregate total. Opening the rank-5 Bronze slice did; its content stated the total as 23. Thus extraction retained the evidence, but the first-ranked slice missed it and an additional open was needed.

Measured weighted query-term frequencies were:

| Term | Weightlifting | Bronze |
|---|---:|---:|
| `ukraine` | 5 | 5 |
| `total` | 7 | 2 |
| `medals` | 1 | 2 |
| `sydney` | 2 | 1 |
| `2000` | 2 | 2 |
| `olympics` | 2 | 2 |

Both slices matched every query term. The measured ranking difference is consistent with BM25 term-frequency/document-length scoring after the configured field weights: Weightlifting repeats `total` more often, while Bronze has one more `medals` occurrence. The query has no quoted phrase, so the exact-phrase bonus does not apply; both match the numeric term `2000` and therefore receive the same numeric bonus; neither heading is a review heading. These signals explain the observed ordering on this page, but do not establish a general benchmark-wide cause.

**Targeted proposal, not implemented:** evaluate an aggregate-count intent signal for queries such as “total medals” that favors summary/aggregate evidence over repeated event-level mentions. First add a deterministic replay and compare the top-ranked slice and token/open budget; validate against benchmark traces before changing ranking. The evidence is one third-party source/page and is insufficient to justify a global BM25 adjustment.

## 6. Conclusion

The current verified working tree passes tests, build, and both official smoke checks. Search returned results in Phase 10.14, but the Phase 10.15 official practice score remains unknown. Four selected-source fetch failures were upstream 403, timeout, and DNS outcomes; a separate confirmed retrieval issue is the Ukraine aggregate fact ranking below an event-level slice. Do not infer benchmark recovery without a practice result and task-level traces.
