const filler = (topic) =>
  `${topic} provides background context and operational overview for readers reviewing the document. `.repeat(8);

function wrap(title, body) {
  return `<!doctype html><html><head><title>${title}</title></head><body><main>${body}</main></body></html>`;
}

export const INDEPENDENT_30_CASES = [
  // === 6 Exact Numerical / Entity / Year Cases ===
  {
    id: "num-1",
    category: "numerical",
    query: "What was Meridian Corp net cash provided by operating activities in 2023 in millions?",
    url: "https://example.org/meridian-2023",
    html: wrap("Meridian Corp FY2023", `
      <h1>Overview</h1><p>${filler("Meridian Corp")}</p>
      <h2>2022 Cash Flows</h2><p>In 2022, Meridian Corp net cash provided by operating activities was $840 million.</p>
      <h2>2023 Cash Flows</h2><p>In 2023, Meridian Corp net cash provided by operating activities was $975 million.</p>
    `),
    expectedPhrases: ["Meridian Corp", "$975 million", "2023"]
  },
  {
    id: "num-2",
    category: "numerical",
    query: "What was Solaris Bio R&D expense in FY2021 in thousands?",
    url: "https://example.org/solaris-2021",
    html: wrap("Solaris Bio Report", `
      <h1>Summary</h1><p>${filler("Solaris Bio")}</p>
      <h2>FY2020 Expenses</h2><p>Solaris Bio R&D expense was $12,300 thousand in FY2020.</p>
      <h2>FY2021 Expenses</h2><p>Solaris Bio R&D expense was $15,640 thousand in FY2021.</p>
    `),
    expectedPhrases: ["Solaris Bio", "$15,640 thousand", "FY2021"]
  },
  {
    id: "num-3",
    category: "numerical",
    query: "What was NovaGrid peak throughput in requests per second in 2024?",
    url: "https://example.org/novagrid-bench",
    html: wrap("NovaGrid Benchmarks", `
      <h1>Architecture</h1><p>${filler("NovaGrid")}</p>
      <h2>2024 Benchmark</h2><p>In 2024, NovaGrid achieved peak throughput of 48,500 requests per second.</p>
    `),
    expectedPhrases: ["NovaGrid", "48,500 requests per second", "2024"]
  },
  {
    id: "num-4",
    category: "numerical",
    query: "What was Harbor Bank Tier 1 capital ratio as of December 31, 2022?",
    url: "https://example.org/harbor-2022",
    html: wrap("Harbor Bank Pillar 3", `
      <h1>Capital Adequacy</h1><p>${filler("Harbor Bank")}</p>
      <h2>2021 Ratio</h2><p>As of December 31, 2021, Harbor Bank Tier 1 capital ratio was 13.4%.</p>
      <h2>2022 Ratio</h2><p>As of December 31, 2022, Harbor Bank Tier 1 capital ratio was 14.2%.</p>
    `),
    expectedPhrases: ["Harbor Bank", "14.2%", "December 31, 2022"]
  },
  {
    id: "num-5",
    category: "numerical",
    query: "What was Cobalt Cloud monthly egress price per GB in 2025?",
    url: "https://example.org/cobalt-pricing",
    html: wrap("Cobalt Cloud Pricing", `
      <h1>Storage</h1><p>${filler("Cobalt Cloud")}</p>
      <h2>2025 Bandwidth Rates</h2><p>Effective 2025, Cobalt Cloud monthly egress price is $0.045 per GB.</p>
    `),
    expectedPhrases: ["Cobalt Cloud", "$0.045 per GB", "2025"]
  },
  {
    id: "num-6",
    category: "numerical",
    query: "What was Redwood Transit ridership in 2019 in millions?",
    url: "https://example.org/redwood-2019",
    html: wrap("Redwood Transit Report", `
      <h1>Service History</h1><p>${filler("Redwood Transit")}</p>
      <h2>2018 Ridership</h2><p>Redwood Transit ridership in 2018 was 41.2 million.</p>
      <h2>2019 Ridership</h2><p>Redwood Transit ridership in 2019 was 44.8 million.</p>
    `),
    expectedPhrases: ["Redwood Transit", "44.8 million", "2019"]
  },

  // === 6 Financial or Statistical Table Cases ===
  {
    id: "tbl-1",
    category: "table",
    query: "What were Cascade Inc total liabilities in 2023?",
    url: "https://example.org/cascade-bs",
    html: wrap("Cascade Inc Balance Sheet", `
      <h1>Notes</h1><p>${filler("Cascade Inc")}</p>
      <h2>Balance Sheet</h2>
      <table><caption>Cascade Inc (USD millions)</caption><thead><tr><th>Item</th><th>2023</th><th>2022</th></tr></thead>
      <tbody><tr><td>Total assets</td><td>5,200</td><td>4,900</td></tr><tr><td>Total liabilities</td><td>2,840</td><td>2,710</td></tr></tbody></table>
    `),
    expectedPhrases: ["Total liabilities", "2,840"],
    requireTableHeader: "| Item | 2023 | 2022 |"
  },
  {
    id: "tbl-2",
    category: "table",
    query: "How many gold medals did Alpine Republic win in 1996?",
    url: "https://example.org/games-1996",
    html: wrap("1996 Games", `
      <h1>Summary</h1><p>${filler("1996 Games")}</p>
      <h2>Medal Standings</h2>
      <table><caption>1996 Medal Table</caption><thead><tr><th>Nation</th><th>Gold</th><th>Silver</th><th>Bronze</th></tr></thead>
      <tbody><tr><td>Riveria</td><td>11</td><td>9</td><td>8</td></tr><tr><td>Alpine Republic</td><td>15</td><td>12</td><td>10</td></tr></tbody></table>
    `),
    expectedPhrases: ["Alpine Republic", "15"],
    requireTableHeader: "| Nation | Gold | Silver | Bronze |"
  },
  {
    id: "tbl-3",
    category: "table",
    query: "What was Northern Province population change in the 2021 census?",
    url: "https://example.org/census-2021",
    html: wrap("2021 Census", `
      <h1>Methodology</h1><p>${filler("2021 Census")}</p>
      <h2>Population by Province</h2>
      <table><thead><tr><th>Province</th><th>2016</th><th>2021</th><th>Change</th></tr></thead>
      <tbody><tr><td>Coastal</td><td>1,200,000</td><td>1,250,000</td><td>+50,000</td></tr><tr><td>Northern Province</td><td>950,000</td><td>1,012,400</td><td>+62,400</td></tr></tbody></table>
    `),
    expectedPhrases: ["Northern Province", "+62,400"],
    requireTableHeader: "| Province | 2016 | 2021 | Change |"
  },
  {
    id: "tbl-4",
    category: "table",
    query: "What is the Pro tier memory limit in the compute plans table?",
    url: "https://example.org/compute-plans",
    html: wrap("Compute Plans", `
      <h1>Intro</h1><p>${filler("Compute")}</p>
      <h2>Plan Comparison</h2>
      <table><thead><tr><th>Tier</th><th>CPU</th><th>Memory</th></tr></thead>
      <tbody><tr><td>Free</td><td>1 vCPU</td><td>512 MB</td></tr><tr><td>Pro</td><td>4 vCPU</td><td>8 GB</td></tr></tbody></table>
    `),
    expectedPhrases: ["Pro", "8 GB"],
    requireTableHeader: "| Tier | CPU | Memory |"
  },
  {
    id: "tbl-5",
    category: "table",
    query: "What was Q3 2024 gross margin percentage for CloudUnit?",
    url: "https://example.org/cloudunit-q3",
    html: wrap("CloudUnit Q3", `
      <h1>Commentary</h1><p>${filler("CloudUnit")}</p>
      <h2>Quarterly Margins</h2>
      <table><thead><tr><th>Quarter</th><th>Revenue</th><th>Gross Margin</th></tr></thead>
      <tbody><tr><td>Q2 2024</td><td>$90M</td><td>68.5%</td></tr><tr><td>Q3 2024</td><td>$98M</td><td>71.2%</td></tr></tbody></table>
    `),
    expectedPhrases: ["Q3 2024", "71.2%"],
    requireTableHeader: "| Quarter | Revenue | Gross Margin |"
  },
  {
    id: "tbl-6",
    category: "table",
    query: "What is the p99 latency of Endpoint B in the SLA table?",
    url: "https://example.org/sla-metrics",
    html: wrap("SLA Metrics", `
      <h1>SLA Policy</h1><p>${filler("SLA")}</p>
      <h2>Latency Benchmarks</h2>
      <table><thead><tr><th>Endpoint</th><th>p50</th><th>p99</th></tr></thead>
      <tbody><tr><td>Endpoint A</td><td>12 ms</td><td>45 ms</td></tr><tr><td>Endpoint B</td><td>18 ms</td><td>62 ms</td></tr></tbody></table>
    `),
    expectedPhrases: ["Endpoint B", "62 ms"],
    requireTableHeader: "| Endpoint | p50 | p99 |"
  },

  // === 6 Paraphrase and Synonym Cases ===
  {
    id: "para-1",
    category: "paraphrase",
    query: "How much did the chief executive earn in base salary in 2024?",
    url: "https://example.org/p1",
    html: wrap("Proxy 2024", `<h1>Governance</h1><p>${filler("Board")}</p><h2>Executive Compensation</h2><p>In 2024, the CEO received base pay of $1.4 million.</p>`),
    expectedPhrases: ["CEO", "$1.4 million", "2024"]
  },
  {
    id: "para-2",
    category: "paraphrase",
    query: "What is the maximum request duration before aborting?",
    url: "https://example.org/p2",
    html: wrap("Network Guide", `<h1>Overview</h1><p>${filler("Edge")}</p><h2>Timeout Policy</h2><p>Network calls are terminated after 10 seconds if upstream fails to respond.</p>`),
    expectedPhrases: ["terminated after 10 seconds"]
  },
  {
    id: "para-3",
    category: "paraphrase",
    query: "How many employees worked at the company at year-end 2023?",
    url: "https://example.org/p3",
    html: wrap("Annual Report", `<h1>Business</h1><p>${filler("Products")}</p><h2>Workforce Summary</h2><p>Total full-time staff stood at 4,250 personnel on December 31, 2023.</p>`),
    expectedPhrases: ["4,250 personnel", "December 31, 2023"]
  },
  {
    id: "para-4",
    category: "paraphrase",
    query: "Where is the corporate headquarters located?",
    url: "https://example.org/p4",
    html: wrap("About Us", `<h1>Mission</h1><p>${filler("Mission")}</p><h2>Main Office</h2><p>Our principal executive offices are situated in Austin, Texas.</p>`),
    expectedPhrases: ["Austin, Texas"]
  },
  {
    id: "para-5",
    category: "paraphrase",
    query: "When does the software license terminate automatically?",
    url: "https://example.org/p5",
    html: wrap("License", `<h1>Grant</h1><p>${filler("Grant")}</p><h2>Revocation</h2><p>Rights under this agreement expire immediately upon material breach.</p>`),
    expectedPhrases: ["expire immediately upon material breach"]
  },
  {
    id: "para-6",
    category: "paraphrase",
    query: "How is customer data encrypted at rest?",
    url: "https://example.org/p6",
    html: wrap("Security", `<h1>Compliance</h1><p>${filler("Audit")}</p><h2>Storage Protection</h2><p>All stored volumes are ciphered using AES-256-GCM keys.</p>`),
    expectedPhrases: ["AES-256-GCM"]
  },

  // === 4 Multi-Slice Evidence Cases ===
  {
    id: "multi-1",
    category: "multi_evidence",
    query: "Compare primary failover threshold and secondary replication lag.",
    url: "https://example.org/m1",
    html: wrap("HA Guide", `<h1>Intro</h1><p>${filler("HA")}</p><h2>Primary Failover</h2><p>Failover triggers after 3 consecutive failed checks.</p><h2>Secondary Replication</h2><p>Replicas synchronize within 500 milliseconds.</p>`),
    expectedPhrases: ["3 consecutive failed checks", "500 milliseconds"]
  },
  {
    id: "multi-2",
    category: "multi_evidence",
    query: "What are the minimum RAM requirement and supported Node.js version?",
    url: "https://example.org/m2",
    html: wrap("Install", `<h1>Overview</h1><p>${filler("Install")}</p><h2>Memory</h2><p>Minimum RAM requirement is 8 GB.</p><h2>Runtime</h2><p>Supported runtime is Node.js 24 LTS.</p>`),
    expectedPhrases: ["8 GB", "Node.js 24 LTS"]
  },
  {
    id: "multi-3",
    category: "multi_evidence",
    query: "List the Starter monthly price and Enterprise SLA uptime.",
    url: "https://example.org/m3",
    html: wrap("Plans", `<h1>Intro</h1><p>${filler("Plans")}</p><h2>Starter Tier</h2><p>Starter tier costs $19 per month.</p><h2>Enterprise Tier</h2><p>Enterprise guarantees 99.99% SLA uptime.</p>`),
    expectedPhrases: ["$19 per month", "99.99% SLA uptime"]
  },
  {
    id: "multi-4",
    category: "multi_evidence",
    query: "What are the request timeout and maximum payload size?",
    url: "https://example.org/m4",
    html: wrap("API Limits", `<h1>Intro</h1><p>${filler("API")}</p><h2>Timeouts</h2><p>Default request timeout is 20 seconds.</p><h2>Payload Size</h2><p>Maximum payload size is 256 KiB.</p>`),
    expectedPhrases: ["20 seconds", "256 KiB"]
  },

  // === 4 Negative Controls ===
  {
    id: "neg-1",
    category: "negative_control",
    isNegativeControl: true,
    query: "What was QuantumDyne FY2024 net income in euros?",
    url: "https://example.org/n1",
    html: wrap("About QuantumDyne", `<h1>Company Profile</h1><p>ZetaCorp builds static analysis tools.</p>`),
    expectedPhrases: []
  },
  {
    id: "neg-2",
    category: "negative_control",
    isNegativeControl: true,
    query: "How many bronze medals did Wakanda win in 1992?",
    url: "https://example.org/n2",
    html: wrap("Wakanda 1992 Sports", `<h1>Gardening</h1><p>Tomatoes grow best in well-drained soil.</p>`),
    expectedPhrases: []
  },
  {
    id: "neg-3",
    category: "negative_control",
    isNegativeControl: true,
    query: "What is the CVE-2025-99999 patch version?",
    url: "https://example.org/n3",
    html: wrap("Release CVE-2025-99999", `<h1>Bakery Menu</h1><p>Fresh sourdough loaves baked daily at dawn.</p>`),
    expectedPhrases: []
  },
  {
    id: "neg-4",
    category: "negative_control",
    isNegativeControl: true,
    query: "What was Orion Bank 2023 goodwill impairment?",
    url: "https://example.org/n4",
    html: wrap("Orion Bank 2023", `<h1>Weather</h1><p>Coastal winds averaged 12 knots in October.</p>`),
    expectedPhrases: []
  },

  // === 4 Adversarial Entity / Year / Value Cases ===
  {
    id: "adv-1",
    category: "adversarial",
    query: "What was Vertex Systems 2023 operating income in millions?",
    url: "https://example.org/a1",
    html: wrap("Sector Filings", `
      <h1>2022 Vertex Systems</h1><p>Vertex Systems 2022 operating income was $310 million.</p>
      <h2>2023 Competitor</h2><p>Apex Systems 2023 operating income was $590 million.</p>
      <h2>2023 Vertex Systems</h2><p>Vertex Systems 2023 operating income was $425 million.</p>
    `),
    expectedPhrases: ["Vertex Systems", "2023", "$425 million"]
  },
  {
    id: "adv-2",
    category: "adversarial",
    query: "What was DeltaPort 2021 cargo volume in tons?",
    url: "https://example.org/a2",
    html: wrap("Port Statistics", `
      <h1>2020 DeltaPort</h1><p>DeltaPort 2020 cargo volume was 18,000 tons.</p>
      <h2>2021 HarborPort</h2><p>HarborPort 2021 cargo volume was 25,000 tons.</p>
      <h2>2021 DeltaPort</h2><p>DeltaPort 2021 cargo volume was 21,400 tons.</p>
    `),
    expectedPhrases: ["DeltaPort", "2021", "21,400 tons"]
  },
  {
    id: "adv-3",
    category: "adversarial",
    query: "What is Model-X200 battery capacity in mAh?",
    url: "https://example.org/a3",
    html: wrap("Hardware Specs", `
      <h1>Model-X100</h1><p>Model-X100 battery capacity is 3,200 mAh.</p>
      <h2>Model-X200</h2><p>Model-X200 battery capacity is 4,500 mAh.</p>
    `),
    expectedPhrases: ["Model-X200", "4,500 mAh"]
  },
  {
    id: "adv-4",
    category: "adversarial",
    query: "What was SilverLine 2024 dividend per share?",
    url: "https://example.org/a4",
    html: wrap("Dividend History", `
      <h1>2023 SilverLine</h1><p>SilverLine 2023 dividend per share was $0.85.</p>
      <h2>2024 GoldLine</h2><p>GoldLine 2024 dividend per share was $1.50.</p>
      <h2>2024 SilverLine</h2><p>SilverLine 2024 dividend per share was $1.10.</p>
    `),
    expectedPhrases: ["SilverLine", "2024", "$1.10"]
  }
];
