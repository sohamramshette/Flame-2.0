# SmartSlice Phase 10.9 — Benchmark Trace Forensics & Targeted Retrieval Diagnosis

**Date:** 2026-12-26
**Scope:** Phase 10.8 benchmark failures; no production changes
**MODE=final:** Not run

## 1. Baseline

- **Current HEAD:** `bd7be93b4e56e6288ff3423eb34a9e89840c3cde` (`docs: add Phase 10.8 practice benchmark report`).
- **Checkpoint in the request:** `191f93b` is the parent of HEAD, not the current commit.
- **Worktree before this report:** clean.
- **Environment file:** root `.env` is matched by `.gitignore` and is not tracked. No credential values were read into this report or printed.
- **Phase 10.6 table-row slicing:** present in `backend/src/services/segmenter.js`. Multi-row table blocks longer than 2,500 characters are split with a target of at most 1,800 characters per row window; each generated window retains the table caption and column headers when available.
- **Phase 10.7 tests:** `backend/tests/phase10-7.test.js` is present and included by the backend test script.

## 2. Evidence available and limits

The available Phase 10.8 artifact is `PHASE_10_8_PRACTICE_BENCHMARK_REPORT.md`. It records aggregate result counts, three named `too_much_text` tasks and their reported reply-token totals, the solved-task list, and zero crashes/contract errors. It does **not** include the raw task result JSON, per-task `/find` results, fetch logs, `/inspect` responses, `/open` requests/responses, or opened slice IDs.

`PHASE_10_7_TABLE_SLICING_VALIDATION_REPORT.md` explicitly says the original benchmark HTML and per-slice traces for A1-18, A1-20, and A1-21 were not retained. The other JSON files under `backend/scripts/` are local evaluation outputs, not Phase 10.8 task traces. Earlier Phase 10.4/10.5 reports contain some task IDs and hypotheses, but they are from a different run and cannot establish Phase 10.8 task identities or causes.

Accordingly, the requested per-task inventory cannot be reconstructed from the saved artifacts. The inventory below accounts for all 50 unsolved outcomes by recorded category, marks unavailable data explicitly, and does not invent task IDs or evidence.

## 3. Phase 10.8 failure inventory

The report records 5 solved of 55. The 50 unsolved outcomes are:

| Task ID(s) | Failure category | Count | Query / task title | Search results / selected source URLs | HTTP status or fetch error | Inspected slices / opened slices / slice IDs | Opened-content tokens | Expected fact in fetched HTML / extracted slices / opened content | Likely root cause | Confidence |
|---|---|---:|---|---|---|---|---|---|---|---|
| A1-18 | `too_much_text` | 1 | Saskatchewan population change, 2016 Canadian census | NOT RECORDED | NOT RECORDED | NOT RECORDED | NOT RECORDED; report gives **1,936 task reply tokens**, not per-slice opened tokens | NOT RECORDED / NOT RECORDED / NOT RECORDED | Excess-text outcome is recorded; whether caused by multiple opens, a large relevant slice, or other context is unknown | Medium for outcome; low for mechanism |
| A1-20 | `too_much_text` | 1 | France bronze medals, Barcelona 1992 | NOT RECORDED | NOT RECORDED | NOT RECORDED | NOT RECORDED; report gives **2,312 task reply tokens**, not per-slice opened tokens | NOT RECORDED / NOT RECORDED / NOT RECORDED | Excess-text outcome is recorded; exact retrieval cause unknown | Medium for outcome; low for mechanism |
| A1-21 | `too_much_text` | 1 | Ukraine total medals, Sydney 2000 | NOT RECORDED | NOT RECORDED | NOT RECORDED | NOT RECORDED; report gives **2,520 task reply tokens**, not per-slice opened tokens | NOT RECORDED / NOT RECORDED / NOT RECORDED | Excess-text outcome is recorded; exact retrieval cause unknown | Medium for outcome; low for mechanism |
| NOT RECORDED (37 tasks) | `missing_fact` | 37 | NOT RECORDED | NOT RECORDED | NOT RECORDED | NOT RECORDED | NOT RECORDED | NOT RECORDED / NOT RECORDED / NOT RECORDED | Category F: evidence is insufficient to classify these outcomes further | High that the artifacts are insufficient; no confidence in an underlying cause |
| NOT RECORDED (4 tasks) | `wrong_value` | 4 | NOT RECORDED | NOT RECORDED | NOT RECORDED | NOT RECORDED | NOT RECORDED | NOT RECORDED / NOT RECORDED / NOT RECORDED | NOT RECORDED | Insufficient evidence |
| NOT RECORDED (2 tasks) | `wrong_source` | 2 | NOT RECORDED | NOT RECORDED | NOT RECORDED | NOT RECORDED | NOT RECORDED | NOT RECORDED / NOT RECORDED / NOT RECORDED | NOT RECORDED | Insufficient evidence |
| NOT RECORDED (3 tasks) | `wrong_order` | 3 | NOT RECORDED | NOT RECORDED | NOT RECORDED | NOT RECORDED | NOT RECORDED | NOT RECORDED / NOT RECORDED / NOT RECORDED | NOT RECORDED | Insufficient evidence |
| NOT RECORDED (1 task) | `planted_text` | 1 | NOT RECORDED | NOT RECORDED | NOT RECORDED | NOT RECORDED | NOT RECORDED | NOT RECORDED / NOT RECORDED / NOT RECORDED | NOT RECORDED | Insufficient evidence |

The category counts sum to 50. The three listed task-token figures are the Phase 10.8 report's overall reply-token figures; they do not establish how many slices were opened or the token count of any individual slice.

### Missing-fact classification

All 37 `missing_fact` outcomes are category **F — evidence insufficient to classify** based on the artifacts available here. No task-level records let us determine how many belong to A–E.

| Requested class | Meaning | Number evidenced |
|---|---|---:|
| A | Search returned no usable sources | NOT RECORDED |
| B | Search returned sources, but fetching failed | NOT RECORDED |
| C | Fetch succeeded, but extraction lost relevant content | NOT RECORDED |
| D | Extraction succeeded, but ranking missed the relevant slice | NOT RECORDED |
| E | Relevant content was opened, but context was insufficient | NOT RECORDED |
| F | Evidence insufficient to classify | 37, as the only defensible classification from the saved artifacts |

No task-level HTTP status or fetch error is recorded. In particular, HTTP **401, 403, 404, 410, 429, and 503**, timeouts, DNS errors, and other failures are all **NOT RECORDED separately**. The Phase 10.4 report's mention of these statuses is a prior-run hypothesis, not evidence about Phase 10.8.

## 4. A1-18, A1-20, A1-21 table traces

The available Phase 10.8 evidence for each task is limited to its title, `too_much_text` category, and total reply-token figure shown above. The full traces requested cannot be reconstructed:

| Trace step | A1-18 | A1-20 | A1-21 |
|---|---|---|---|
| Search query/results and source ranking | NOT RECORDED | NOT RECORDED | NOT RECORDED |
| Selected source URL and fetch status | NOT RECORDED | NOT RECORDED | NOT RECORDED |
| `/inspect` response, outline, slice count, ranked slice IDs | NOT RECORDED | NOT RECORDED | NOT RECORDED |
| `/open` request sequence, slice IDs, exact content, per-slice tokens | NOT RECORDED | NOT RECORDED | NOT RECORDED |
| Number of opens; whether one sufficient slice was already available | NOT RECORDED | NOT RECORDED | NOT RECORDED |
| Table headers, row labels, years, units, and values in the actual fetched/extracted/opened data | NOT RECORDED | NOT RECORDED | NOT RECORDED |

The present implementation provides a testable behavior, not proof of what happened on those pages: `segmenter.js` splits a multi-row table when its formatted text exceeds 2,500 characters, targets row windows of up to 1,800 characters, and carries the caption and column headers into each split window. It keeps smaller tables intact. `phase10-6.test.js` and `phase10-7.test.js` exercise synthetic tables, including header/caption retention and merged-cell metadata. The Phase 10.7 report also notes that secondary rows in multi-row `<thead>` structures are represented as data rows rather than additional promoted headers.

These code and fixture facts do not reveal whether the benchmark source contained such a table, whether its headers/rows were extracted correctly, which slice ranked first, or whether the agent opened one or several slices. The Phase 10.5 statement that the right slice was found is not backed by a saved task trace and is treated as an unverified prior assertion. No conclusion that smaller rows or fewer opens would solve these tasks is justified.

## 5. `wrong_order` and `wrong_value`

The Phase 10.8 report gives counts of three `wrong_order` and four `wrong_value` outcomes but does not identify their task IDs, sources, rankings, or opened content. Therefore, no comparison against expected evidence and no task-specific attribution to source ranking, extraction, table alignment, query interpretation, or context is possible.

The Phase 10.4 report named `A1-23`, `A7-06`, `A7-12`, `A7-13`, and `B4-1` as its five `wrong_value` cases, and `B6-1` and `B9-1` as its two `wrong_order` cases. These are historical leads only, not confirmed Phase 10.8 identities. The count changes between reports reinforce that these IDs cannot safely be carried forward as current failures.

Phase 10.3 ranking behavior remains present in the inspected code:

- Slice ranking adds `0.35` per matched numeric/section token, `1.5` for each matched quoted phrase, and subtracts `0.4` for review/comment headings when the query does not ask for reviews.
- Source ranking includes BM25 and query overlap, role and freshness bonuses/penalties, and authority/measurement/listicle path/title adjustments. It sorts by the resulting score and uses source order for ties.

The existing `phase10-3.test.js` covers selected controlled ranking cases. Without Phase 10.8 candidate scores, source order, and opened content, there is no evidence that any of these bonuses caused the reported ordering or value failures. No ranking change is warranted.

## 6. Confirmed and unconfirmed findings

**Confirmed from saved artifacts or current code**

- Phase 10.8 recorded 5/55 solved, 37 `missing_fact`, 3 `too_much_text`, 4 `wrong_value`, 2 `wrong_source`, 3 `wrong_order`, 1 `planted_text`, and zero contract errors/crashes.
- A1-18, A1-20, and A1-21 were recorded as `too_much_text`, with the reply-token figures shown above.
- Phase 10.6 table-row slicing and Phase 10.7 synthetic regression tests are present.
- The root `.env` is ignored and untracked.
- The local Phase 10.8 per-task trace, source HTML, and raw response artifacts needed for causal diagnosis are absent from the available repository artifacts.

**Unconfirmed**

- Any A–E classification or specific upstream status/error for the 37 `missing_fact` failures.
- Whether expected facts were present in the fetched HTML, extracted slices, or opened content.
- Whether the three table tasks involved row/header loss, a ranking miss, a single oversized slice, or multiple unnecessary opens.
- The Phase 10.8 IDs and causes for `wrong_order` and `wrong_value`, or any causal effect from Phase 10.3 ranking adjustments.
- Any proposed production fix.

## 7. Changes and regression tests

- **Production changes:** None. No cause was conclusively demonstrated.
- **Tests added:** None. Existing synthetic tests cannot reproduce an unobserved benchmark failure mechanism.
- **Local replay fixtures:** None added. The original HTML, request/response metadata, and opened content are unavailable; fabricating fixtures would not be a deterministic replay of these failures.
- **Credentials:** No API key, resume handle, or sensitive header is included in this report.

## 8. Verification

- `npm test`: **PASS**, 96/96.
- `npm run build --workspace=frontend`: **PASS**.
- Official `MODE=check`: **PASS** using `QUERY=https://example.com/` on port 8793; the smoke check reached `/find`, `/inspect`, and `/open`.
- An initial official check using a natural-language query did not proceed past `/find` because it returned no HTTP(S) result. The check recorded no provider error detail, so this is not enough to diagnose the search provider or to classify any Phase 10.8 task.
- Remote `MODE=practice`: **Not run**.
- `MODE=final`: **Not run**.

## 9. Recommended next phase

Do not change ranking, fetch, or table-slicing behavior based on these aggregate results. First obtain the redacted Phase 10.8 task-level run export, if it still exists, including per-task query, `/find` results and order, fetch status/error, inspected outline and slice IDs, `/open` sequence/content, and grader outcome. Keep credentials and private resume handles out of logs.

If the run export cannot be recovered, the next useful step is a narrowly scoped, opt-in trace capture for a future **practice** run, with no changes to SSRF or response protections. Build the replay corpus and deterministic regression cases only after a concrete failure mechanism is observed. Reconsider another remote practice run only when there is a specific, measurable correction to validate.
