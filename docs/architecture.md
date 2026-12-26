# SmartSlice architecture

SmartSlice is a React/Vite client and a single Node.js/Express API. There is no Python service, database, or external AI API.

```text
React + Vite
   | JSON REST (/find, /inspect, /open)
Express routes + Zod validation
   | safe HTML fetch
Axios -> DNS validation -> pinned HTTP(S) connection
   | HTML
Cheerio cleanup -> JSDOM + Readability -> heading-aware slices -> BM25
                                      |                      |
                                 js-tiktoken          in-memory TTL cache
```

## Request flow

- **Find:** Fetches supplied URLs or a small predefined public MDN candidate set, extracts page titles, ranks the candidate text with BM25, and returns the observed titles and match reasons. It is not a search provider. Freshness requests are disclosed as unverified; no dates or trust scores are fabricated.
- **Inspect:** Downloads a page, cleans navigation/scripts/styles and similar clutter, runs Mozilla Readability, segments article content by headings, scores the sections, and caches the extracted page and slices for ten minutes.
- **Open:** Looks up a cached slice and returns only that section, its parent/adjacent context, a source reference, and measured token counts.

## Security and reliability boundaries

`validateUrl` permits only HTTP(S), rejects URL credentials and private/reserved IPs, and verifies every DNS result. `fetchHtml` connects using a custom lookup pinned to the validated address, disables Axios proxying and automatic redirects, and repeats validation for each redirect. Timeout, maximum response bytes, and HTML content-type checks limit the fetch. Authenticated pages and access-control bypass are not supported.

Webpage HTML is parsed without executing scripts. The API returns clear validation/fetch errors; unknown server errors are logged and returned without leaking internal details. The cache is process-local, bounded, and volatile.

## Token evaluation

Both token counts use `cl100k_base`. The original baseline is complete extracted Readability text. The returned baseline is the JSON-serialized selected content payload including its source, context, and warnings. Measurement fields are excluded from the returned payload count because including `returned_tokens` in its own measurement would be circular. The test fixture asserts the target and checks the retrieved answer; production responses report actual reductions and warn below 70%.