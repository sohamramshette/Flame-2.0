# SmartSlice Phase 10.10 — Search Discovery & Fetch Reliability Audit

**Date:** 2026-12-26
**Baseline HEAD:** `bd7be93b4e56e6288ff3423eb34a9e89840c3cde`
**MODE=final / practice:** Not run

## 1. Baseline and worktree

- HEAD matched the requested `bd7be93`.
- Before this task, the only worktree item was the untracked `PHASE_10_9_FORENSICS_REPORT.md` deliverable. No pre-existing user changes were overwritten.
- The root `.env` is ignored by `.gitignore` and is not tracked. Credential values were not read into logs or this report.
- The configured search provider reports `tavily` / `ready` based on local configuration presence. That status does **not** verify that Tavily accepts the credential.

## 2. Controlled 15-query discovery results

The same 15 queries were sent to the local `/find` endpoint before and after the diagnostic/provider parsing change. Timings below are local `/find` round-trip milliseconds; the provider request is included. `/find` returned HTTP 200 with zero sources for every query in both runs.

The initial run did not expose the provider status or empty-result cause. A credential-safe direct Tavily request and the instrumented run identified provider HTTP 401 (`invalid_credentials`) for every query. Because no source was returned, top-five relevance is **not assessable**, rather than a relevance miss.

| Probe | Query | Response ms (before / instrumented) | `/find` / provider HTTP status | Sources | Provider error / empty reason | Relevant source in top five |
|---|---|---:|---|---:|---|---|
| Technical documentation | `Node.js fetch API documentation` | 1692 / 1013 | 200 / 401 | 0 | Initially not exposed; then `invalid_credentials` | N/A — no candidates |
| Historical census | `Saskatchewan population change 2016 Canadian census` | 281 / 304 | 200 / 401 | 0 | Initially not exposed; then `invalid_credentials` | N/A — no candidates |
| Olympic statistics | `France bronze medals Barcelona 1992 Olympics` | 657 / 647 | 200 / 401 | 0 | Initially not exposed; then `invalid_credentials` | N/A — no candidates |
| Olympic statistics | `Ukraine total medals Sydney 2000 Olympics` | 689 / 660 | 200 / 401 | 0 | Initially not exposed; then `invalid_credentials` | N/A — no candidates |
| Financial report | `Microsoft 2023 10-K goodwill` | 681 / 705 | 200 / 401 | 0 | Initially not exposed; then `invalid_credentials` | N/A — no candidates |
| Government publication | `Statistics Canada 2016 census population Saskatchewan official table` | 304 / 298 | 200 / 401 | 0 | Initially not exposed; then `invalid_credentials` | N/A — no candidates |
| Wikipedia | `Wikipedia 2016 Canadian census Saskatchewan` | 658 / 837 | 200 / 401 | 0 | Initially not exposed; then `invalid_credentials` | N/A — no candidates |
| W3C specification | `W3C HTML table specification header cells` | 787 / 310 | 200 / 401 | 0 | Initially not exposed; then `invalid_credentials` | N/A — no candidates |
| Cloudflare docs | `Cloudflare Workers CPU time limits` | 332 / 331 | 200 / 401 | 0 | Initially not exposed; then `invalid_credentials` | N/A — no candidates |
| Exact title | `RFC 9110: HTTP Semantics` | 666 / 718 | 200 / 401 | 0 | Initially not exposed; then `invalid_credentials` | N/A — no candidates |
| Short keywords | `Tavily search API` | 288 / 311 | 200 / 401 | 0 | Initially not exposed; then `invalid_credentials` | N/A — no candidates |
| Long natural-language question | `What was the percentage population change in Saskatchewan between the 2011 and 2016 Canadian censuses according to official Statistics Canada data?` | 793 / 719 | 200 / 401 | 0 | Initially not exposed; then `invalid_credentials` | N/A — no candidates |
| Exact title / short query | `Cloudflare Workers limits` | 661 / 721 | 200 / 401 | 0 | Initially not exposed; then `invalid_credentials` | N/A — no candidates |
| SEC filing | `2023 Microsoft Corporation Form 10-K annual report` | 364 / 689 | 200 / 401 | 0 | Initially not exposed; then `invalid_credentials` | N/A — no candidates |
| MDN documentation | `MDN HTTP 429 Too Many Requests` | 289 / 661 | 200 / 401 | 0 | Initially not exposed; then `invalid_credentials` | N/A — no candidates |

**Observed discovery rate:** 0/15 before (**0%**) and 0/15 after (**0%**). The change makes the failure observable; it cannot restore search while the configured credential is rejected. Timings are network-variable and are not evidence of a latency regression.

## 3. Provider integration findings

### Confirmed root cause

The current Tavily credential is rejected with **HTTP 401**. The earlier `getSearchProviderStatus()` result of `ready` checked only that provider/key strings were present; it did not authenticate.

Before this phase, `postTavilySearch()` parsed the response body without checking `res.statusCode`. A typical 401 error body has no `results` array, so `searchConfiguredProvider()` treated it like a valid empty result. Malformed JSON was also explicitly converted to `{ results: [] }`. This hid the cause of the previous natural-language `/find` failure.

This establishes the cause of the current 15-query failure. It is a strong explanation for natural-language discovery returning no sources, but the unavailable Phase 10.8 traces still prevent attributing every historical `missing_fact` task to this cause.

### Audit checklist

- **Environment loading:** `backend/src/server.js` imports `dotenv/config`; starting from the repository root loads the ignored root `.env`. The provider is configured, but its credential is rejected upstream.
- **Tavily endpoint and parameters:** The integration posts to `https://api.tavily.com/search` with `api_key`, the full `query`, and `max_results: 10`. A deterministic test verifies the query is passed unchanged.
- **Response parsing:** HTTP status is now checked before parsing results. Empty results, malformed JSON/body, 401, 403, 429, 5xx, timeout, DNS, and network failures have distinct safe categories.
- **Valid result URLs:** Valid HTTP(S) URLs remain eligible; there is no domain allowlist that removes legitimate provider domains. Malformed URLs, unsupported schemes, credential-bearing URLs, and normalized duplicates are counted by rejection reason.
- **Deduplication:** Tavily candidates are normalized/deduplicated before ranking; source ranking also retains its existing normalized-URL deduplication.
- **Query truncation:** No truncation was found in request handling. The exact query is passed to the provider, and a long-query mocked test checks it.
- **Timeouts/exceptions:** Tavily's 8-second timeout and transport failures are reported as timeout/network/DNS categories. Transport failures still follow the existing error path; status responses preserve the `/find` response shape and are visible in diagnostics.
- **Raw provider error details:** Response bodies and provider error strings are not logged or returned in diagnostic records.

## 4. Fetch reliability distribution

No results were returned in any of the 15 legitimate searches, so there were **zero search-derived URLs to fetch**. The live search-derived fetch distribution is therefore `0/0` for success, 401, 403, 404, 410, 429, other 4xx, 5xx, timeout, DNS failure, redirect rejection, response-size rejection, unsupported content type, and extraction failure. These categories are **unmeasured**, not evidence that the failures do not occur.

The official direct-URL `MODE=check` separately fetched `https://example.com/` successfully. That smoke-check fetch is not counted as a search-derived source. Deterministic tests exercise public fetch success, HTTP 401/403/404/410/429/503, timeout, DNS failure, redirect rejection, response-size rejection (including decompressed bytes), unsupported content type, and pipeline errors. These tests are not a live-web failure distribution.

Fetch diagnostics now preserve the upstream status on internal fetch errors and emit the HTTP status class plus a safe error category. Transient 429/503 retry behavior is unchanged. SSRF validation, DNS pinning, redirect validation, decompression limits, fetch deadlines, and response-size limits remain in place.

## 5. Source filtering and ranking

- No domain-specific source filter was found in the Tavily adapter.
- URL syntax/scheme/embedded-credential filtering and duplicate normalization are covered by mocked tests.
- A relevant Cloudflare HTTPS result survives provider filtering and source ranking in a deterministic test.
- Since the live provider returned 401 for all probes, no live source ranking or top-five relevance conclusion can be drawn.
- BM25 parameters and table segmentation were not changed.

## 6. Safe observability and production corrections

Added opt-in structured logging controlled by `SMARTSLICE_DIAGNOSTICS=true` (off by default). Search, fetch, and extraction events use request IDs and allowlisted fields: query length, provider, result/slice count, HTTP status category, safe error category, elapsed time, and source-rejection counts. The logger discards unapproved fields; it does not log query text, URLs, credentials, headers, or response bodies. Documentation and `.env.example` describe the flag.

Confirmed corrections:

1. Tavily HTTP status and malformed JSON are no longer silently treated as successful empty searches in diagnostics.
2. Provider result URLs are parsed safely; invalid candidates no longer abort an otherwise valid result set, and rejection reasons are counted.
3. Provider result bodies are capped at 1 MiB.
4. Fetch errors retain the upstream HTTP status internally for diagnostic classification without changing the API response schema or retry policy.

The official `/find` response contract remains `{ "results": [...] }`; a provider 401 still yields an empty results array to callers, but the reason is now recorded in opt-in diagnostics. No ranking or table-slicing changes were made.

## 7. Regression tests

Added deterministic mocked tests for successful/partial/empty responses, invalid credentials, 403, rate limits, 5xx, malformed JSON/body, timeout, unconfigured provider, exact query forwarding, duplicate/invalid/credentialed URLs, relevant HTTPS result survival, and `/find` contract preservation. Diagnostic tests verify opt-in behavior and that query text, URLs, and credentials are omitted.

Fetch tests verify upstream status preservation for 401, 403, 404, 410, 429, and 503, retry counts for transient statuses, and safe status logging. Existing SSRF, DNS pinning, redirect, byte-limit, decompression, and timeout tests remain passing.

## 8. Verification

- `npm test`: **PASS**, 109/109.
- `npm run build --workspace=frontend`: **PASS**.
- Official `MODE=check`, direct URL query: **PASS** (`Engine smoke check passed.`).
- Official `MODE=check`, natural-language query: **Expected failure** at `/find`; diagnostics reported provider `tavily`, HTTP category `4xx`, error `invalid_credentials`, zero results. The local engine's HTTP response was still HTTP 200 with the unchanged contract.
- Remote `MODE=practice`: **Not run**.
- `MODE=final`: **Not run**.

## 9. Recommended next phase

Replace the rejected Tavily credential in the local gitignored `.env` with a valid key; do not paste it into chat or commit it. Then rerun the 15-query matrix and measure source relevance and fetch outcomes. Only after those live checks pass should a targeted practice run be considered. Do not change ranking or table slicing based on the current zero-source sample.
