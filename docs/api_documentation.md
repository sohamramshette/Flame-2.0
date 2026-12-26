# SmartSlice API

The Express API defaults to `http://localhost:8000`. Requests and responses use JSON.

## `POST /find`

Request:

```json
{
  "query": "minimum RAM requirement",
  "role": "technical",
  "freshness": "latest",
  "candidateUrls": ["https://example.com/docs"]
}
```

`candidateUrls` is optional and limited to eight URLs. If omitted, the API uses a small predefined MDN candidate list; it does not perform broad web search. `freshness` accepts `any`, `recent`, or `latest`. Dates and trust scores are not returned because this MVP does not verify them.

Response:

```json
{
  "results": [
    {
      "url": "https://example.com/docs",
      "title": "Example documentation",
      "relevance_score": 1.23,
      "reason": "Matched query terms: requirement, ram."
    }
  ],
  "warnings": []
}
```

## `POST /inspect`

Request:

```json
{ "url": "https://example.com/docs", "query": "minimum RAM requirement" }
```

Response includes the extracted page title and up to 20 ranked slice summaries. A summary has `slice_id`, `heading`, `parent_headings`, `content_type`, `relevance_score`, and `reason`; the full page content is not returned. Warnings identify absent content or matches.

## `POST /open`

Request:

```json
{ "url": "https://example.com/docs", "slice_id": "slice_001" }
```

Open requires a slice from a recent `/inspect` request in the same backend process. The result contains `heading`, `content`, `surrounding_context`, and `source_reference`, plus token statistics and warnings. Tables preserve the header row.

`original_tokens` is the token count of the complete extracted Readability text. `returned_tokens` measures the serialized JSON payload (`url`, `slice_id`, heading, content, surrounding context, source reference, and warnings), excluding the metric fields themselves. Both counts use `cl100k_base` through `js-tiktoken`. Reduction is `(original_tokens - returned_tokens) / original_tokens * 100`; the API reports measured values and warns when the result is below 70%.

## Errors

Errors use an HTTP status and this shape:

```json
{ "error": { "code": "INVALID_REQUEST", "message": "Request validation failed." } }
```

The fetcher rejects unsupported protocols, private/local destinations, unsafe redirects, non-HTML responses, oversized pages, and timed-out requests.