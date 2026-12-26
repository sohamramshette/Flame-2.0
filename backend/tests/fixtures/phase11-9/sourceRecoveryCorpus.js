export const SOURCE_RECOVERY_CASES = [
  {
    id: "sr-01-auth-html",
    type: "configured",
    query: "Cloudflare Workers runtime limits",
    role: "engineering",
    candidates: [
      { url: "https://developers.example.org/workers/limits", title: "Workers Runtime Limits", snippet: "CPU and memory limits for Cloudflare Workers", response: { status: 200, contentType: "text/html", html: "<h1>Limits</h1><p>Max CPU 30s.</p>" } }
    ],
    expectedTopUrl: "https://developers.example.org/workers/limits",
    expectAccessibleTop1: true
  },
  {
    id: "sr-02-gov-html",
    type: "configured",
    query: "2020 US Census Michigan population",
    role: null,
    candidates: [
      { url: "https://www.census.gov/data/michigan-2020", title: "Michigan 2020 Census", snippet: "Resident population for Michigan", response: { status: 200, contentType: "text/html", html: "<h1>Michigan</h1><p>Population 10,077,331.</p>" } }
    ],
    expectedTopUrl: "https://www.census.gov/data/michigan-2020",
    expectAccessibleTop1: true
  },
  {
    id: "sr-03-irrelevant-vs-relevant",
    type: "configured",
    query: "Apex Corp FY2023 goodwill",
    role: "finance",
    candidates: [
      { url: "https://blog.example.org/tech-news", title: "Weekly Tech News", snippet: "General startups and gadgets", response: { status: 200, contentType: "text/html", html: "<h1>News</h1><p>Gadgets.</p>" } },
      { url: "https://investor.apex.example.org/2023-10k", title: "Apex Corp FY2023 10-K Goodwill", snippet: "Consolidated balance sheets goodwill", response: { status: 200, contentType: "text/html", html: "<h1>Balance Sheet</h1><p>Goodwill $310M.</p>" } }
    ],
    expectedTopUrl: "https://investor.apex.example.org/2023-10k",
    expectAccessibleTop1: true
  },
  {
    id: "sr-04-accessible-irrelevant-only",
    type: "configured",
    query: "QuantumDyne FY2024 net income",
    role: "finance",
    candidates: [
      { url: "https://example.org/gardening", title: "Spring Gardening Tips", snippet: "Tomatoes and soil", response: { status: 200, contentType: "text/html", html: "<h1>Garden</h1><p>Soil care.</p>" } }
    ],
    expectedTopUrl: "https://example.org/gardening",
    expectAccessibleTop1: true
  },
  {
    id: "sr-05-403-with-alt",
    type: "configured",
    query: "Microsoft FY2023 goodwill",
    role: "finance",
    candidates: [
      { url: "https://www.sec.gov/Archives/msft.htm", title: "SEC Microsoft 10-K", snippet: "Microsoft FY2023 goodwill", response: { status: 403 } },
      { url: "https://investor.microsoft.example.com/msft-2023", title: "Microsoft Investor Relations 2023", snippet: "Microsoft FY2023 goodwill", response: { status: 200, contentType: "text/html", html: "<h1>Balance Sheet</h1><p>Goodwill $67,886M.</p>" } }
    ],
    expectedTopUrl: "https://investor.microsoft.example.com/msft-2023",
    expectAccessibleTop1: true
  },
  {
    id: "sr-06-403-rank-6-alt",
    type: "configured",
    query: "Barcelona 1992 France bronze medals",
    role: null,
    candidates: [
      { url: "https://blocked1.example.org/1", title: "Barcelona 1992 France bronze medals", snippet: "Barcelona 1992 France bronze medals", response: { status: 403 } },
      { url: "https://blocked2.example.org/2", title: "Barcelona 1992 France bronze medals", snippet: "Barcelona 1992 France bronze medals", response: { status: 403 } },
      { url: "https://blocked3.example.org/3", title: "Barcelona 1992 France bronze medals", snippet: "Barcelona 1992 France bronze medals", response: { status: 403 } },
      { url: "https://blocked4.example.org/4", title: "Barcelona 1992 France bronze medals", snippet: "Barcelona 1992 France bronze medals", response: { status: 403 } },
      { url: "https://blocked5.example.org/5", title: "Barcelona 1992 France bronze medals", snippet: "Barcelona 1992 France bronze medals", response: { status: 403 } },
      { url: "https://archive.example.org/1992", title: "Barcelona 1992 France bronze medals", snippet: "Barcelona 1992 France bronze medals", response: { status: 200, contentType: "text/html", html: "<h1>1992</h1><p>France 14 bronze.</p>" } }
    ],
    expectedTopUrl: "https://archive.example.org/1992",
    expectAccessibleTop1: true
  },
  {
    id: "sr-07-429-with-alt",
    type: "configured",
    query: "Node.js 24 release notes",
    role: "engineering",
    candidates: [
      { url: "https://mirror.example.org/node24", title: "Node.js 24 Release Notes", snippet: "Node.js 24 features", response: { status: 429 } },
      { url: "https://nodejs.example.org/blog/v24", title: "Node.js 24 Official Release", snippet: "Node.js 24 features", response: { status: 200, contentType: "text/html", html: "<h1>Node 24</h1><p>Released.</p>" } }
    ],
    expectedTopUrl: "https://nodejs.example.org/blog/v24",
    expectAccessibleTop1: true
  },
  {
    id: "sr-08-redirect-public-html",
    type: "configured",
    query: "SmartSlice API spec",
    role: "engineering",
    candidates: [
      { url: "https://example.org/old-spec", title: "SmartSlice API Spec", snippet: "API specification", response: { status: 200, contentType: "text/html", html: "<h1>API</h1><p>agent-search/1.</p>", finalUrl: "https://example.org/v2/spec" } }
    ],
    expectedTopUrl: "https://example.org/old-spec",
    expectAccessibleTop1: true
  },
  {
    id: "sr-09-redirect-private-blocked",
    type: "configured",
    query: "Internal dashboard",
    role: null,
    candidates: [
      { url: "https://redir.example.org/ssrf", title: "Internal Dashboard", snippet: "Internal dashboard", response: { code: "BLOCKED_DESTINATION" } },
      { url: "https://public.example.org/dashboard", title: "Public Dashboard Docs", snippet: "Internal dashboard docs", response: { status: 200, contentType: "text/html", html: "<h1>Docs</h1><p>Public.</p>" } }
    ],
    expectedTopUrl: "https://public.example.org/dashboard",
    expectAccessibleTop1: true
  },
  {
    id: "sr-10-redirect-to-pdf",
    type: "configured",
    query: "Annual filing PDF",
    role: "finance",
    candidates: [
      { url: "https://example.org/download-filing", title: "Annual Filing", snippet: "Annual filing report", response: { code: "UNSUPPORTED_CONTENT_TYPE" } },
      { url: "https://example.org/html-filing", title: "Annual Filing HTML", snippet: "Annual filing report", response: { status: 200, contentType: "text/html", html: "<h1>Filing</h1><p>HTML.</p>" } }
    ],
    expectedTopUrl: "https://example.org/html-filing",
    expectAccessibleTop1: true
  },
  {
    id: "sr-11-duplicate-fragments",
    type: "configured",
    query: "TLS 1.3 specification",
    role: "security",
    candidates: [
      { url: "https://example.org/rfc8446#section-1", title: "RFC 8446 TLS 1.3", snippet: "TLS 1.3 spec", response: { status: 200, contentType: "text/html", html: "<h1>TLS 1.3</h1><p>Spec.</p>" } },
      { url: "https://example.org:443/rfc8446#section-2", title: "RFC 8446 TLS 1.3 Dup", snippet: "TLS 1.3 spec", response: { status: 200, contentType: "text/html", html: "<h1>TLS 1.3</h1><p>Spec.</p>" } }
    ],
    expectedTopUrl: "https://example.org/rfc8446",
    expectUniqueCount: 1,
    expectAccessibleTop1: true
  },
  {
    id: "sr-12-duplicate-normalized-urls",
    type: "configured",
    query: "HTTP 413 status",
    role: "engineering",
    candidates: [
      { url: "http://example.org:80/rfc9110", title: "RFC 9110", snippet: "HTTP 413 Content Too Large", response: { status: 200, contentType: "text/html", html: "<h1>413</h1><p>Too Large.</p>" } },
      { url: "http://example.org/rfc9110#413", title: "RFC 9110", snippet: "HTTP 413 Content Too Large", response: { status: 200, contentType: "text/html", html: "<h1>413</h1><p>Too Large.</p>" } }
    ],
    expectedTopUrl: "http://example.org/rfc9110",
    expectUniqueCount: 1,
    expectAccessibleTop1: true
  },
  {
    id: "sr-13-timeout-with-alt",
    type: "configured",
    query: "Olympics 1992 medal table",
    role: null,
    candidates: [
      { url: "https://slow.example.org/1992", title: "Olympics 1992 Medal Table", snippet: "Medal table", response: { code: "UPSTREAM_TIMEOUT" } },
      { url: "https://fast.example.org/1992", title: "1992 Medal Table Archive", snippet: "Medal table", response: { status: 200, contentType: "text/html", html: "<h1>1992</h1><p>Medals.</p>" } }
    ],
    expectedTopUrl: "https://fast.example.org/1992",
    expectAccessibleTop1: true
  },
  {
    id: "sr-14-dns-fail-with-alt",
    type: "configured",
    query: "Cloudflare Workers pricing",
    role: "finance",
    candidates: [
      { url: "https://dead-preview.invalid/pricing", title: "Cloudflare Workers Pricing", snippet: "Paid plan", response: { code: "DNS_RESOLUTION_FAILED" } },
      { url: "https://developers.cloudflare.example.org/pricing", title: "Workers Paid Plan Pricing", snippet: "Paid plan", response: { status: 200, contentType: "text/html", html: "<h1>Pricing</h1><p>$5/mo.</p>" } }
    ],
    expectedTopUrl: "https://developers.cloudflare.example.org/pricing",
    expectAccessibleTop1: true
  },
  {
    id: "sr-15-pdf-with-html-alt",
    type: "configured",
    query: "Costco FY2021 total assets",
    role: "finance",
    candidates: [
      { url: "https://example.org/costco-2021.pdf", title: "Costco FY2021 10-K PDF", snippet: "Total assets", response: { code: "UNSUPPORTED_CONTENT_TYPE" } },
      { url: "https://example.org/costco-2021-html", title: "Costco FY2021 Balance Sheet", snippet: "Total assets", response: { status: 200, contentType: "text/html", html: "<h1>Balance Sheet</h1><p>Total assets $59,268M.</p>" } }
    ],
    expectedTopUrl: "https://example.org/costco-2021-html",
    expectAccessibleTop1: true
  },
  {
    id: "sr-16-json-api-with-html-alt",
    type: "configured",
    query: "Package metadata schema",
    role: "engineering",
    candidates: [
      { url: "https://api.example.org/schema.json", title: "Schema JSON", snippet: "Package metadata schema", response: { code: "UNSUPPORTED_CONTENT_TYPE" } },
      { url: "https://docs.example.org/schema", title: "Schema Docs", snippet: "Package metadata schema", response: { status: 200, contentType: "text/html", html: "<h1>Schema</h1><p>Docs.</p>" } }
    ],
    expectedTopUrl: "https://docs.example.org/schema",
    expectAccessibleTop1: true
  },
  {
    id: "sr-17-large-valid-html-500kb",
    type: "configured",
    query: "RFC 9110 HTTP Semantics 413",
    role: "engineering",
    candidates: [
      { url: "https://www.rfc-editor.example.org/rfc9110.html", title: "RFC 9110 HTTP Semantics", snippet: "413 Content Too Large", response: { status: 200, contentType: "text/html", byteLength: 512000, html: `<h1>RFC 9110</h1><p>${"HTTP semantics. ".repeat(100)}</p>` } },
      { url: "https://blog.example.org/http-413", title: "HTTP 413 Blog Post", snippet: "413 status", response: { status: 200, contentType: "text/html", byteLength: 2000, html: "<h1>413</h1><p>Blog.</p>" } }
    ],
    expectedTopUrl: "https://www.rfc-editor.example.org/rfc9110.html",
    expectAccessibleTop1: true
  },
  {
    id: "sr-18-oversized-5mb-html",
    type: "configured",
    query: "Annual report full dump",
    role: "finance",
    candidates: [
      { url: "https://huge.example.org/5mb.html", title: "Annual Report Full Dump", snippet: "Full dump", response: { status: 200, contentType: "text/html", byteLength: 5242880, code: "RESPONSE_TOO_LARGE" } },
      { url: "https://summary.example.org/report", title: "Annual Report Summary", snippet: "Annual report summary", response: { status: 200, contentType: "text/html", byteLength: 12000, html: "<h1>Report</h1><p>Summary.</p>" } }
    ],
    expectedTopUrl: "https://summary.example.org/report",
    expectAccessibleTop1: true
  },
  {
    id: "sr-19-js-shell-with-html-alt",
    type: "configured",
    query: "IEEE paper abstract",
    role: "engineering",
    candidates: [
      { url: "https://spa.example.org/paper", title: "IEEE Paper Abstract", snippet: "IEEE paper abstract", response: { status: 200, contentType: "text/html", html: '<div id="root"></div><script>renderApp();</script>' } },
      { url: "https://arxiv-html.example.org/paper", title: "Paper HTML Preprint", snippet: "IEEE paper abstract", response: { status: 200, contentType: "text/html", html: "<h1>Paper</h1><p>Full abstract text here.</p>" } }
    ],
    expectedTopUrl: "https://arxiv-html.example.org/paper",
    expectAccessibleTop1: true
  },
  {
    id: "sr-20-all-blocked-fallback",
    type: "configured",
    query: "StatCan 2016 Saskatchewan",
    role: null,
    candidates: [
      { url: "https://www12.statcan.example.gc.ca/sask", title: "StatCan 2016 Saskatchewan", snippet: "Saskatchewan population", response: { status: 403 } }
    ],
    expectedTopUrl: "https://www12.statcan.example.gc.ca/sask",
    expectAccessibleTop1: false
  },
  {
    id: "sr-21-direct-url-query",
    type: "direct_url",
    query: "https://example.org/direct-doc",
    role: "engineering",
    expectedTopUrl: "https://example.org/direct-doc",
    expectAccessibleTop1: true
  },
  {
    id: "sr-22-benchmark-search-url",
    type: "benchmark_search",
    query: "ferry schedule",
    role: null,
    searchUrl: "https://bench.example.org/search",
    searchHtml: `<main><div class="search-result"><h2><a href="/ferry">Pine Harbor Ferry</a></h2><p class="snippet">Ferry schedule</p></div></main>`,
    expectedTopUrl: "https://bench.example.org/ferry",
    expectAccessibleTop1: true
  }
];
