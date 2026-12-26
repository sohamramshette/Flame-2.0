# SmartSlice Benchmark Trace Analysis

- **Total Requests:** 557 (`/find`: 86, `/inspect`: 250, `/open`: 221)
- **Cache Hit Rate:** 8.4% (18 hits / 197 misses)
- **Average Latency (ms):** overall 718.83 ms | `/find` 1932.6 ms | `/inspect` 935.21 ms | `/open` 1.74 ms
- **Empty `/find` Responses:** 0
- **Empty `/inspect` Outlines:** 0
- **Missing Slice IDs (`/open`):** 0
- **Truncated `/open` Responses:** 0

## Error Counts by Category
- `response_too_large`: 2
- `unsupported_content_type`: 8
- `upstream_http_error`: 18
- `no_readable_content`: 2
- `upstream_timeout`: 2
- `network_error`: 3

## Source Rejection Counts
- `unsupported_content`: 33
- `upstream_forbidden`: 56
- `unknown`: 127
- `credentialed_url`: 3
- `timeout`: 37
- `rate_limited`: 6
- `dns_failure`: 3
- `upstream_not_found`: 9
- `network_failure`: 5

## Warning Frequency
- `other`: 86

## Top Failing Domains
- `www.ibm.com`: 2
- `www.sec.gov`: 2
- `annual-statements.com`: 1
- `ca.investing.com`: 1
- `constitutioncenter.org`: 1
- `data.fca.org.uk`: 1
- `dl.acm.org`: 1
- `form10k.levelfields.ai`: 1
- `fortune.com`: 1
- `ieeexplore.ieee.org`: 1
