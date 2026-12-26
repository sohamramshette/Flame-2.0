# SmartSlice Benchmark Trace Analysis

- **Total Requests:** 563 (`/find`: 86, `/inspect`: 250, `/open`: 227)
- **Cache Hit Rate:** 9.5% (21 hits / 200 misses)
- **Average Latency (ms):** overall 1019.9 ms | `/find` 4092.21 ms | `/inspect` 887.64 ms | `/open` 1.6 ms
- **Empty `/find` Responses:** 0
- **Empty `/inspect` Outlines:** 0
- **Missing Slice IDs (`/open`):** 0
- **Truncated `/open` Responses:** 0

## Error Counts by Category
- `upstream_http_error`: 16
- `response_too_large`: 1
- `unsupported_content_type`: 9
- `network_error`: 2
- `upstream_timeout`: 1

## Source Rejection Counts
- `upstream_forbidden`: 93
- `unsupported_content`: 53
- `timeout`: 113
- `network_failure`: 12
- `upstream_not_found`: 9
- `rate_limited`: 6
- `credentialed_url`: 3
- `dns_failure`: 9

## Warning Frequency
- `other`: 112

## Top Failing Domains
- `www.sec.gov`: 7
- `www.ibm.com`: 4
- `annual-statements.com`: 1
- `baike.baidu.com`: 1
- `dl.acm.org`: 1
- `fortune.com`: 1
- `knightcolumbia.org`: 1
- `lawreview.vermontlaw.edu`: 1
- `releaserun.com`: 1
- `southerncalifornialawreview.com`: 1
