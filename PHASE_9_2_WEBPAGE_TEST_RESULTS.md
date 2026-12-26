# SmartSlice Phase 9.2 — Real Webpage Testing Results

**Date:** 2026-12-26  
**Runtime:** Node.js `v24.24.0` (LTS)  
**Benchmark Script:** [test-webpages.js](file:///Users/nishant/Desktop/Flame-2.0/backend/scripts/test-webpages.js)  
**Dataset:** [webpage-dataset.json](file:///Users/nishant/Desktop/Flame-2.0/backend/scripts/webpage-dataset.json)  
**Raw JSON Output:** [webpage-test-results.json](file:///Users/nishant/Desktop/Flame-2.0/backend/scripts/webpage-test-results.json)  
**Production Code Changes:** None (benchmark-only scripts added under `backend/scripts/`)

---

## Actual Extraction Pipeline Documented

```text
fetchPage(url, config)
  -> validateUrl() + DNS pinning + redirect validation + streaming byte limit
  -> parsePage(html, finalUrl)
  -> cleanHtml(html)              (strips script, style, iframe, svg, template, boilerplate)
  -> extractContent(parsed)       (Mozilla Readability via JSDOM, scripts disabled;
                                   falls back to structured DOM if Readability returns
                                   empty or drops tables/docs structure)
  -> extractBlocks(html, url)     (heading, paragraph, list, table, quote, code)
  -> segmentContent(extracted)    (heading-aware slices, SHA-256 sliceId,
                                   200-char overlap on multi-chunk sections,
                                   row-splitting for oversized tables)
  -> countTokens(text)            (js-tiktoken cl100k_base)
  -> createPageCache()            (in-memory LRU, 100 entries, 5-min TTL)
```

---

## A. Dataset Overview

- **URLs selected:** `12` publicly accessible webpages across **`12` distinct domains**
- **Categories represented:** Technical docs, API reference, complex HTML RFC specification, table-heavy/navigation-heavy encyclopedia, code-heavy library docs, multi-heading FAQ, product docs, long-form technical guide, framework docs, definition-list reference, security cheat sheet, and W3C accessibility table tutorial.
- **Concurrency:** `2` | **Per-page timeout:** `15,000 ms` | **Max bytes:** `2 MiB` | **Max redirects:** `3` | **SSRF protection:** Enabled

---

## B. Extraction Results

- **Fetch succeeded:** `12 / 12` (`100%`)
- **Extraction succeeded (meaningful content `>= 100` chars):** `12 / 12` (`100%`)
- **Extraction failed:** `0`
- **Methods used:** `8` Readability, `4` `dom-fallback` (`nodejs-http-docs`, `rfc-9110-http`, `wiki-http-status-codes`, `w3c-html-table`)
- **Redirect verified:** `express-routing` redirected `.../routing.html` → `.../routing/` cleanly (`200`).

| ID | Website | Method | Slices | Full Tokens | Slice Tokens Sum | Total (ms) | Quality Flags |
|---|---|---|---:|---:|---:|---:|---|
| `mdn-fetch-api` | `developer.mozilla.org` | `readability` | 19 | 5,247 | 5,153 | 1,565 | 23 code, 0 issues |
| `nodejs-http-docs` | `nodejs.org` | `dom-fallback` | 188 | 29,148 | 28,176 | 1,450 | 34 tables, 73 code, 4 dup |
| `rfc-9110-http` | `datatracker.ietf.org` | `dom-fallback` | 300 | 100,568 | 94,749 | 3,435 | 4 tiny, 1 oversized (4,994 tok), 3 dup |
| `wiki-http-status-codes` | `en.wikipedia.org` | `dom-fallback` | 27 | 9,595 | 8,907 | 2,276 | 1 table, 1 oversized (3,297 tok) |
| `python-asyncio-docs` | `docs.python.org` | `readability` | 25 | 10,600 | 10,737 | 2,389 | 32 code, 1 table, 0 issues |
| `sqlite-faq` | `sqlite.org` | `readability` | 8 | 5,546 | 5,878 | 2,371 | **0 headings** (all repeated title) |
| `cloudflare-workers-limits` | `developers.cloudflare.com` | `readability` | 5 | 4,152 | 4,330 | 404 | **0 headings**, 19 tables, 6 code |
| `go-effective-go` | `go.dev` | `readability` | 58 | 22,743 | 22,727 | 985 | 153 code, 0 issues |
| `express-routing` | `expressjs.com` | `readability` | 18 | 3,220 | 3,162 | 1,914 | 23 code, 1 table, 0 issues |
| `gnu-bash-ref` | `gnu.org` | `readability` | 2 | 1,059 | 1,101 | 1,441 | 1 heading, 76 paragraphs |
| `owasp-ssrf` | `cheatsheetseries.owasp.org` | `readability` | 24 | 5,043 | 4,944 | 1,188 | 1 tiny (6 tok), 1 table, 4 code |
| `w3c-html-table` | `w3.org` | `dom-fallback` | 4 | 808 | 776 | 409 | 3 tables, 3 code, 0 issues |

---

## C. Token Results (`cl100k_base`)

- **Total full readable extracted content tokens:** `197,729`
- **Total sum of slice tokens:** `190,640`
- **Average full readable tokens per page:** `16,477`
- **Average slice token sum per page:** `15,887`
- **Why full ≠ slice sum:** Multi-chunk sections add `[...overlap]` (slightly increasing `sliceTokensSum` on `sqlite-faq`, `cloudflare-workers-limits`, `python-asyncio-docs`, `gnu-bash-ref`), while `segmentContent` excludes empty heading blocks and reformats fenced code/tables (slightly reducing `sliceTokensSum` on `rfc-9110-http`, `nodejs-http-docs`, `wiki-http-status-codes`).

---

## D. Performance

- **Average processing duration:** `1,652 ms`
- **Median processing duration:** `1,508 ms`
- **Slowest page:** `rfc-9110-http` (`3,435 ms` — `2,519 ms` fetch + `916 ms` extract)
- **Fastest page:** `cloudflare-workers-limits` (`404 ms` — `289 ms` fetch + `115 ms` extract)

---

## E. Quality Observations

1. **Missing headings when Readability drops `<h*>` tags:** Both `sqlite-faq` (`8` slices) and `cloudflare-workers-limits` (`5` slices, `19` tables) had `headingBlocks: 0`, causing every slice to inherit the page title instead of section headings.
2. **Permalinks / anchor glyphs in headings:** Extracted headings retain trailing anchor characters such as `HTTP#` (`nodejs.org`), `Coroutines¶` (`docs.python.org`), `Introduction¶` (`owasp`), and `6.4 Bash Conditional Expressions ¶` (`gnu.org`).
3. **Oversized slices & 200-slice `/inspect` cap:** `rfc-9110-http` generated `300` slices (exceeding `MAX_OUTLINE_SLICES = 200` in `inspectController.js`), with 1 oversized slice (`4,994` tokens). `wiki-http-status-codes` had 1 oversized slice (`3,297` tokens).
4. **Duplicate slices:** `nodejs-http-docs` (`4`) and `rfc-9110-http` (`3`) contained exact duplicate slice text.
5. **Tiny slices:** `rfc-9110-http` (`4`, min `3` tokens) and `owasp-ssrf` (`1`, min `6` tokens).
6. **Table & code preservation:** Strong overall — `go-effective-go` kept `153` code blocks, `nodejs-http-docs` kept `34` tables and `73` code blocks, `w3c-html-table` kept all `3` semantic tables and `3` code examples.

---

## F. Failure Analysis (Negative Test Cases)

| Test Case | URL | Outcome | Error Code | HTTP Status |
|---|---|---|---|---|
| Unavailable host | `https://this-domain-should-not-exist.invalid/` | Blocked/Failed | `DNS_RESOLUTION_FAILED` | `502` |
| Invalid URL | `not-a-url` | Blocked/Failed | `INVALID_URL` | `400` |
| Localhost SSRF | `http://127.0.0.1:8787/` | Blocked/Failed | `BLOCKED_DESTINATION` | `400` |
| Private IP SSRF | `http://10.0.0.1/` | Blocked/Failed | `BLOCKED_DESTINATION` | `400` |
| Unsupported content type (JSON) | `https://jsonplaceholder.typicode.com/todos/1` | Blocked/Failed | `UNSUPPORTED_CONTENT_TYPE` | `415` |

All 5 negative cases failed safely with zero SSRF bypasses. (Note: no pages in the 12-URL dataset timed out or blocked automated requests; empty/malformed/oversized HTML remain covered by unit tests in `tests/parser.test.js` and `tests/fetch-page.test.js`.)

---

## G. Top 3 Recommendations for Phase 9.3+

1. **Trigger `dom-fallback` when Readability strips headings:** Update `extractContent.js` so pages where `readabilityHeadings === 0 && fallbackHeadings >= 3` (e.g., `cloudflare-workers-limits`, `sqlite-faq`) preserve their real section headings instead of repeating the page title on every slice.
2. **Strip trailing heading permalink glyphs (`¶`, `#`) and merge tiny slices:** Clean trailing anchor characters during heading extraction and fold tiny stub slices (`< 40` chars) into adjacent sections to reduce noise on large docs/RFCs.
3. **Deduplicate & enforce stricter oversized-slice splitting:** Deduplicate identical slices within a page (seen on `nodejs.org` and `rfc9110`) and tune table/code chunking limits so slices stay closer to the target token budget and `/inspect` prioritizes the highest-ranked slices within the `200`-slice cap.
