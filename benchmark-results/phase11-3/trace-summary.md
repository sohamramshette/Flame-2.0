# SmartSlice Benchmark Trace Analysis

- **Total Requests:** 536 (`/find`: 86, `/inspect`: 250, `/open`: 200)
- **Cache Hit Rate:** 41.2% (80 hits / 114 misses)
- **Average Latency (ms):** overall 705.93 ms | `/find` 2137.74 ms | `/inspect` 776.83 ms | `/open` 1.63 ms
- **Empty `/find` Responses:** 0
- **Empty `/inspect` Outlines:** 0
- **Missing Slice IDs (`/open`):** 0
- **Truncated `/open` Responses:** 0

## Error Counts by Category
- `upstream_http_error`: 32
- `dns_resolution_failed`: 4
- `unsupported_content_type`: 13
- `upstream_timeout`: 1
- `network_error`: 5
- `response_too_large`: 1

## Source Rejection Counts
- `credentialed_url`: 3

## Warning Frequency
- `other`: 92

## Top Failing Domains
- `www.sec.gov`: 5
- `baike.baidu.com`: 2
- `rinconeducativo.org`: 2
- `www.producthunt.com`: 2
- `brainly.com`: 1
- `businessmodelcanvastemplate.com`: 1
- `ca.investing.com`: 1
- `data.fca.org.uk`: 1
- `face.meei.harvard.edu`: 1
- `fastcalc.us`: 1
