# SmartSlice Benchmark Trace Analysis

- **Total Requests:** 555 (`/find`: 86, `/inspect`: 250, `/open`: 219)
- **Cache Hit Rate:** 8.9% (19 hits / 194 misses)
- **Average Latency (ms):** overall 726.63 ms | `/find` 1867.86 ms | `/inspect` 968.96 ms | `/open` 1.85 ms
- **Empty `/find` Responses:** 0
- **Empty `/inspect` Outlines:** 0
- **Missing Slice IDs (`/open`):** 0
- **Truncated `/open` Responses:** 0

## Error Counts by Category
- `upstream_timeout`: 1
- `upstream_http_error`: 21
- `unsupported_content_type`: 7
- `no_readable_content`: 2
- `network_error`: 3
- `response_too_large`: 2
- `dns_resolution_failed`: 1

## Source Rejection Counts
- `unknown`: 127
- `upstream_forbidden`: 57
- `dns_failure`: 3
- `timeout`: 38
- `rate_limited`: 6
- `unsupported_content`: 33
- `upstream_not_found`: 8
- `credentialed_url`: 3
- `network_failure`: 4

## Warning Frequency
- `other`: 90

## Top Failing Domains
- `rinconeducativo.org`: 2
- `www.ibm.com`: 2
- `www.sec.gov`: 2
- `annual-statements.com`: 1
- `ca.investing.com`: 1
- `constitutioncenter.org`: 1
- `data.fca.org.uk`: 1
- `dl.acm.org`: 1
- `form10k.levelfields.ai`: 1
- `fortune.com`: 1
