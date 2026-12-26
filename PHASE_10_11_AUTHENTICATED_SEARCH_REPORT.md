# SmartSlice Phase 10.11 — Restore Authenticated Search & Revalidate Discovery

**Date:** 2026-12-26
**Baseline HEAD:** `bd7be93b4e56e6288ff3423eb34a9e89840c3cde`
**MODE=practice / MODE=final:** Not run

## 1. Credential configuration findings

- The backend expects `SEARCH_PROVIDER=tavily` and `SEARCH_API_KEY`.
- `backend/src/server.js` imports `dotenv/config`. When started from the repository root, dotenv loads the root `.env`; `backend/.env` does not exist.
- No inherited process environment variables for `SEARCH_PROVIDER` or `SEARCH_API_KEY` were present during inspection. Dotenv's default `override: false` means an inherited shell value would take precedence if one were set.
- The root `.env` is gitignored and untracked. Its Tavily key is set, unquoted, and has no leading/trailing whitespace. The file uses CRLF line endings and has no bare-CR line endings; dotenv handles this format.
- The provider configuration status `ready` means values are present, not that the provider has authenticated them.
- Tavily rejected the effective local credential with HTTP 401. This establishes rejection, but the response does not distinguish an expired, revoked, mistyped, or otherwise disabled key. No credential value, prefix, length, or response body is recorded here.

To replace it, edit the existing root `.env` locally and update only the `SEARCH_API_KEY=` value. Do not paste the replacement into chat or commit the file.

## 2. Authenticated provider check

One minimal Tavily search request was made using the effective local configuration:

| Provider | HTTP status | JSON valid | Results | Usable public results | Error category | Elapsed |
|---|---:|---|---:|---:|---|---:|
| Tavily | 401 | Yes | 0 | 0 | `invalid_credentials` | 717 ms |

The configured credential is not currently valid for authenticated discovery. Per the task's stop condition, the live 15-query retest and authenticated end-to-end retrieval were not run.

## 3. Phase 10.10 matrix comparison

Phase 10.10 is the before baseline. Its 15-query matrix returned zero sources for every query, with `/find` HTTP 200. Subsequent status-aware diagnostics identified the provider response as HTTP 401 (`invalid_credentials`) for all 15 queries. Top-five relevance was not assessable because there were no candidates.

| Probe / query | Phase 10.10 before: `/find` / sources / provider error | Phase 10.11 after |
|---|---|---|
| Technical docs — `Node.js fetch API documentation` | 200 / 0 / `invalid_credentials` | Not rerun; stopped after minimal request returned 401 |
| Historical census — `Saskatchewan population change 2016 Canadian census` | 200 / 0 / `invalid_credentials` | Not rerun; stopped after minimal request returned 401 |
| Olympic statistics — `France bronze medals Barcelona 1992 Olympics` | 200 / 0 / `invalid_credentials` | Not rerun; stopped after minimal request returned 401 |
| Olympic statistics — `Ukraine total medals Sydney 2000 Olympics` | 200 / 0 / `invalid_credentials` | Not rerun; stopped after minimal request returned 401 |
| Financial report — `Microsoft 2023 10-K goodwill` | 200 / 0 / `invalid_credentials` | Not rerun; stopped after minimal request returned 401 |
| Government publication — `Statistics Canada 2016 census population Saskatchewan official table` | 200 / 0 / `invalid_credentials` | Not rerun; stopped after minimal request returned 401 |
| Wikipedia — `Wikipedia 2016 Canadian census Saskatchewan` | 200 / 0 / `invalid_credentials` | Not rerun; stopped after minimal request returned 401 |
| W3C spec — `W3C HTML table specification header cells` | 200 / 0 / `invalid_credentials` | Not rerun; stopped after minimal request returned 401 |
| Cloudflare docs — `Cloudflare Workers CPU time limits` | 200 / 0 / `invalid_credentials` | Not rerun; stopped after minimal request returned 401 |
| Exact title — `RFC 9110: HTTP Semantics` | 200 / 0 / `invalid_credentials` | Not rerun; stopped after minimal request returned 401 |
| Short keywords — `Tavily search API` | 200 / 0 / `invalid_credentials` | Not rerun; stopped after minimal request returned 401 |
| Long question — `What was the percentage population change in Saskatchewan between the 2011 and 2016 Canadian censuses according to official Statistics Canada data?` | 200 / 0 / `invalid_credentials` | Not rerun; stopped after minimal request returned 401 |
| Exact title / short query — `Cloudflare Workers limits` | 200 / 0 / `invalid_credentials` | Not rerun; stopped after minimal request returned 401 |
| SEC filing — `2023 Microsoft Corporation Form 10-K annual report` | 200 / 0 / `invalid_credentials` | Not rerun; stopped after minimal request returned 401 |
| MDN docs — `MDN HTTP 429 Too Many Requests` | 200 / 0 / `invalid_credentials` | Not rerun; stopped after minimal request returned 401 |

**Before:** discovery success `0/15`; average result count `0`; top-five relevance not assessable; average local `/find` response time approximately `609 ms` in the Phase 10.10 pre-instrumentation run.
**After:** not measured; repeating the matrix with a credential already rejected would not validate authenticated search. Average response time, relevance, and source-rejection distribution therefore have no Phase 10.11 after measurement.

## 4. End-to-end retrieval

Authenticated `/find` → `/inspect` → `/open` validation was **not run** because Tavily returned no usable source. There is no source URL, slice count, selected slice, token count, or expected-fact coverage to report for authenticated retrieval.

The direct-URL path remains independently functional: official direct-URL `MODE=check` passed using `https://example.com/`. This smoke check verifies the local contract flow, not answer coverage for a benchmark fact.

## 5. Failure-handling and safety audit

- Invalid credentials: deterministically classified as `invalid_credentials`; the `/find` contract remains HTTP 200 with `{ "results": [] }`, while opt-in diagnostics record the reason.
- Rate limits, timeouts, malformed responses, provider 5xx, and unusable/duplicate URLs have deterministic mocked tests from Phase 10.10.
- `SMARTSLICE_DIAGNOSTICS` is disabled unless explicitly set to `true`; the official direct and natural-language checks ran without enabling it.
- Diagnostic records and this report contain no credentials, authorization headers, raw response bodies, or resume handles.
- No SSRF, DNS pinning, redirect, decompression, or fetch-size protections were weakened.
- BM25, field weights, table segmentation, and tokenization were not modified in this phase.

## 6. Regression verification

- `npm test`: **PASS**, 109/109.
- `npm run build --workspace=frontend`: **PASS**.
- Official direct-URL `MODE=check`: **PASS** (`Engine smoke check passed.`).
- Official natural-language `MODE=check`: **Expected failure** at `/find` because the provider returned no result for the rejected credential. The minimal provider request already established HTTP 401; no 15-query retest was performed.
- `MODE=practice`: **Not run**. The credential gate failed, and the worktree is not committed.
- `MODE=final`: **Not run**.

## 7. Remaining limitations and recommendation

The available evidence proves that the current local Tavily credential is rejected, but cannot determine why it was rejected. No authenticated results were available for source-relevance or web-fetch measurement. The Phase 10.10 before matrix remains the only 15-query measurement.

Replace the key locally in the ignored root `.env`, then first repeat a single minimal authenticated request and confirm HTTP 200 with at least one usable public result. Only then rerun the same 15 queries and a representative `/find` → `/inspect` → `/open` retrieval. Consider a controlled practice benchmark only after at least 12/15 usable discovery results, successful end-to-end retrieval, passing checks, and a committed checkpoint. No score change should be attributed to authentication without task-level traces.
