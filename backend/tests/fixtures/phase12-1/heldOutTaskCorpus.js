/**
 * Phase 12.1 held-out deterministic task-completion corpus (20 tasks, separate from
 * the 22 Phase 12.0 dev tasks -> 42 total tasks).
 */

function htmlPage(title, bodyHtml) {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>${title}</title></head>
<body><main><h1>${title}</h1>${bodyHtml}</main></body>
</html>`;
}

export const HELD_OUT_TASK_CORPUS = [
  // 1. PDF vs accessible HTML competition (2)
  {
    id: "H01",
    category: "pdf_vs_html",
    query: "Kestrel Bancorp 2024 Tier 1 capital ratio percentage",
    role: "finance",
    answerable: true,
    requiredEvidence: ["Kestrel Bancorp", "2024", "13.8%"],
    candidates: [
      {
        url: "https://investors.kestrelbank.example/2024-annual-report.pdf",
        title: "Kestrel Bancorp 2024 Tier 1 Capital Ratio Annual Report PDF",
        snippet: "Kestrel Bancorp 2024 Tier 1 capital ratio percentage full report.",
        status: 200,
        contentType: "application/pdf",
        html: "%PDF-1.7"
      },
      {
        url: "https://investors.kestrelbank.example/regulatory/capital-2024",
        title: "Kestrel Bancorp Regulatory Capital Disclosures",
        snippet: "2024 capital adequacy summary.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Kestrel Bancorp Regulatory Capital",
          "<h2>Capital Ratios</h2><p>As of December 31, 2024, Kestrel Bancorp maintained a Tier 1 capital ratio of 13.8%.</p>"
        )
      }
    ]
  },
  {
    id: "H02",
    category: "pdf_vs_html",
    query: "EuroGrid 2023 transmission loss rate percentage",
    role: "engineering",
    answerable: true,
    requiredEvidence: ["EuroGrid", "2023", "2.15%"],
    candidates: [
      {
        url: "https://www.eurogrid.example/reports/grid-2023.pdf",
        title: "EuroGrid 2023 Transmission Loss Rate PDF",
        snippet: "EuroGrid 2023 transmission loss rate percentage.",
        status: 200,
        contentType: "application/pdf",
        html: "%PDF-1.5"
      },
      {
        url: "https://www.eurogrid.example/operations/annual-metrics-2023",
        title: "EuroGrid 2023 Grid Operations",
        snippet: "Annual grid performance.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "EuroGrid 2023 Metrics",
          "<h2>Transmission Losses</h2><p>EuroGrid recorded a 2023 transmission loss rate of 2.15% across its high-voltage network.</p>"
        )
      }
    ]
  },

  // 2. Official sources vs social media (2)
  {
    id: "H03",
    category: "official_vs_social",
    query: "HTTP 425 Too Early RFC 8470 idempotent request replay risk",
    role: "engineering",
    answerable: true,
    requiredEvidence: ["425", "Too Early", "replay"],
    candidates: [
      {
        url: "https://x.com/webdev/status/999888",
        title: "HTTP 425 Too Early RFC 8470 idempotent request replay risk thread",
        snippet: "HTTP 425 Too Early RFC 8470 idempotent request replay risk explained.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("X Thread", "<p>Check out this thread on 425 Too Early.</p>")
      },
      {
        url: "https://www.rfc-editor.org/rfc/rfc8470.html",
        title: "RFC 8470: Using Early Data in HTTP",
        snippet: "Status code 425 Too Early.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "RFC 8470",
          "<h2>5.2. The 425 (Too Early) Status Code</h2><p>A 425 (Too Early) status code indicates that the server is unwilling to risk processing a request that might be replayed, even if replay risk differs for idempotent methods.</p>"
        )
      }
    ]
  },
  {
    id: "H04",
    category: "official_vs_social",
    query: "Python 3.12 f-string quote reuse PEP 701",
    role: "engineering",
    answerable: true,
    requiredEvidence: ["PEP 701", "quotes"],
    candidates: [
      {
        url: "https://www.instagram.com/p/pep701demo",
        title: "Python 3.12 f-string quote reuse PEP 701 reel",
        snippet: "Python 3.12 f-string quote reuse PEP 701.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("Instagram Reel", "<p>Cool Python trick!</p>")
      },
      {
        url: "https://peps.python.org/pep-0701/",
        title: "PEP 701 – Syntactic formalization of f-strings",
        snippet: "Allow quote reuse inside f-string expressions.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "PEP 701",
          "<h2>Abstract</h2><p>PEP 701 formalizes f-string grammar in Python 3.12 so expressions can reuse the same quotes as the surrounding f-string.</p>"
        )
      }
    ]
  },

  // 3. Relevant vs irrelevant authoritative sources (2)
  {
    id: "H05",
    category: "relevant_vs_irrelevant_auth",
    query: "Voyager 1 interstellar space crossing date NASA",
    role: null,
    answerable: true,
    requiredEvidence: ["Voyager 1", "August 2012"],
    candidates: [
      {
        url: "https://science.nasa.gov/mission/voyager/overview",
        title: "Voyager Program Overview - NASA Science",
        snippet: "Voyager 1 and Voyager 2 spacecraft overview.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Voyager Program Overview",
          "<h2>Spacecraft</h2><p>NASA launched Voyager 1 and Voyager 2 in 1977 to study the outer planets.</p>"
        )
      },
      {
        url: "https://science.nasa.gov/mission/voyager/interstellar-mission",
        title: "Voyager 1 Interstellar Space Crossing - NASA Science",
        snippet: "Voyager 1 entered interstellar space in August 2012.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Voyager 1 Interstellar Mission",
          "<h2>Heliopause Crossing</h2><p>Voyager 1 crossed the heliopause into interstellar space in August 2012.</p>"
        )
      }
    ]
  },
  {
    id: "H06",
    category: "relevant_vs_irrelevant_auth",
    query: "W3C Fetch API CORS safelisted request headers",
    role: "engineering",
    answerable: true,
    requiredEvidence: ["Accept-Language", "Content-Language"],
    candidates: [
      {
        url: "https://www.w3.org/TR/cors-history/",
        title: "W3C CORS Historical Note",
        snippet: "Historical notes on CORS.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("CORS History", "<h2>Background</h2><p>Early drafts of cross-origin resource sharing.</p>")
      },
      {
        url: "https://developer.mozilla.org/en-US/docs/Glossary/CORS-safelisted_request_header",
        title: "CORS-safelisted request header - MDN",
        snippet: "Accept, Accept-Language, Content-Language, Content-Type.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "CORS-safelisted request header",
          "<h2>Allowed Headers</h2><p>The CORS-safelisted request headers are Accept, Accept-Language, Content-Language, and Content-Type (with restrictions).</p>"
        )
      }
    ]
  },

  // 4. Exact entity and year matching (2)
  {
    id: "H07",
    category: "entity_year_matching",
    query: "Pacific Rail 2023 freight tonnage million tons",
    role: "finance",
    answerable: true,
    requiredEvidence: ["Pacific Rail", "2023", "412 million tons"],
    candidates: [
      {
        url: "https://ir.pacificrail.example/metrics",
        title: "Pacific Rail Freight Metrics",
        snippet: "Annual freight tonnage 2022 and 2023.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Pacific Rail Metrics",
          "<h2>2022 Freight Volume</h2><p>In 2022, Pacific Rail hauled 389 million tons of freight.</p><h2>2023 Freight Volume</h2><p>In 2023, Pacific Rail hauled 412 million tons of freight.</p>"
        )
      }
    ]
  },
  {
    id: "H08",
    category: "entity_year_matching",
    query: "Summit Pharma 2024 net income USD",
    role: "finance",
    answerable: true,
    requiredEvidence: ["Summit Pharma", "2024", "$1,090 million"],
    candidates: [
      {
        url: "https://investors.summitpharma.example/fy2024",
        title: "Summit Pharma FY2024 Earnings",
        snippet: "2023 and 2024 net income.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Summit Pharma FY2024",
          "<h2>2023 Results</h2><p>Summit Pharma reported 2023 net income of $940 million.</p><h2>2024 Results</h2><p>Summit Pharma reported 2024 net income of $1,090 million.</p>"
        )
      }
    ]
  },

  // 5. Financial tables (2)
  {
    id: "H09",
    category: "financial_table",
    query: "Cascade Retail FY2024 merchandise inventories total current assets",
    role: "finance",
    answerable: true,
    requiredEvidence: ["$2,340M", "$5,120M"],
    candidates: [
      {
        url: "https://ir.cascaderetail.example/balance-sheet",
        title: "Cascade Retail Consolidated Balance Sheet",
        snippet: "Merchandise inventories and total current assets.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Cascade Retail Balance Sheet",
          "<h2>Assets</h2><table><thead><tr><th>Item</th><th>FY2024</th><th>FY2023</th></tr></thead><tbody><tr><td>Merchandise inventories</td><td>$2,340M</td><td>$2,190M</td></tr><tr><td>Total current assets</td><td>$5,120M</td><td>$4,880M</td></tr></tbody></table>"
        )
      }
    ]
  },
  {
    id: "H10",
    category: "financial_table",
    query: "Granite Semiconductor 2023 gross margin operating expenses",
    role: "finance",
    answerable: true,
    requiredEvidence: ["62.5%", "$780M"],
    candidates: [
      {
        url: "https://ir.granitesemi.example/income-statement",
        title: "Granite Semiconductor Income Statement",
        snippet: "Gross margin and operating expenses.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Granite Semiconductor Income Statement",
          "<h2>Consolidated Statements</h2><table><thead><tr><th>Metric</th><th>2023</th><th>2022</th></tr></thead><tbody><tr><td>Gross margin</td><td>62.5%</td><td>59.8%</td></tr><tr><td>Operating expenses</td><td>$780M</td><td>$710M</td></tr></tbody></table>"
        )
      }
    ]
  },

  // 6. Multi-part questions (2)
  {
    id: "H11",
    category: "multi_part",
    query: "NovaKV default replication factor and max value size MB",
    role: "engineering",
    answerable: true,
    requiredEvidence: ["factor of 3", "64 MB"],
    candidates: [
      {
        url: "https://docs.novakv.example/architecture",
        title: "NovaKV Architecture & Limits",
        snippet: "Replication factor and max value size.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "NovaKV Architecture",
          "<h2>Replication</h2><p>NovaKV uses a default replication factor of 3 across availability zones.</p><h2>Compaction</h2><p>Background compaction runs every 60 minutes.</p><h2>Value Limits</h2><p>The maximum supported value size is 64 MB.</p>"
        )
      }
    ]
  },
  {
    id: "H12",
    category: "multi_part",
    query: "PulseAPI rate limit requests per minute and burst cap",
    role: "engineering",
    answerable: true,
    requiredEvidence: ["600 requests per minute", "1200 burst"],
    candidates: [
      {
        url: "https://docs.pulseapi.example/rate-limits",
        title: "PulseAPI Rate Limits",
        snippet: "Requests per minute and burst cap.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "PulseAPI Rate Limits",
          "<h2>Standard Quota</h2><p>Standard keys allow 600 requests per minute.</p><h2>Authentication</h2><p>Pass Bearer tokens in the Authorization header.</p><h2>Burst Cap</h2><p>Short spikes up to 1200 burst requests are permitted.</p>"
        )
      }
    ]
  },

  // 7. Relevant evidence buried below rank 1 (2)
  {
    id: "H13",
    category: "buried_evidence",
    query: "HarborNet TLS session ticket lifetime hours",
    role: "security",
    answerable: true,
    requiredEvidence: ["12 hours"],
    candidates: [
      {
        url: "https://docs.harbornet.example/tls-guide",
        title: "HarborNet TLS Guide",
        snippet: "TLS configuration and session ticket lifetime.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "HarborNet TLS Guide",
          "<h2>TLS Overview</h2><p>HarborNet supports TLS 1.3 and TLS 1.2 for secure TLS connections. TLS handshake latency is minimized.</p>" +
            "<h2>TLS Cipher Suites</h2><p>Recommended TLS cipher suites include AES-GCM and ChaCha20.</p>" +
            "<h2>Session Resumption</h2><p>Session ticket lifetime is strictly capped at 12 hours before key rotation.</p>"
        )
      }
    ]
  },
  {
    id: "H14",
    category: "buried_evidence",
    query: "CobaltDB backup retention days default",
    role: "engineering",
    answerable: true,
    requiredEvidence: ["35 days"],
    candidates: [
      {
        url: "https://docs.cobaltdb.example/backups",
        title: "CobaltDB Backups",
        snippet: "Automated backups and retention.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "CobaltDB Backups",
          "<h2>Backup Overview</h2><p>CobaltDB backup jobs run automatically. Backup storage is encrypted. Backup verification runs nightly.</p>" +
            "<h2>Snapshot Schedule</h2><p>Incremental snapshots occur every 4 hours.</p>" +
            "<h2>Retention Policy</h2><p>Point-in-time recovery logs are kept for 35 days by default.</p>"
        )
      }
    ]
  },

  // 8. Paraphrased questions (2)
  {
    id: "H15",
    category: "paraphrased",
    query: "Which organization first won the Nobel Peace Prize before the 1944 joint award?",
    role: null,
    answerable: true,
    requiredEvidence: ["International Committee of the Red Cross", "1917"],
    candidates: [
      {
        url: "https://www.nobelprize.org/prizes/peace/1917/red-cross/facts/",
        title: "International Committee of the Red Cross – Facts",
        snippet: "Nobel Peace Prize 1917.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "ICRC Nobel Peace Prize",
          "<h2>Prize Motivation</h2><p>The International Committee of the Red Cross received its first Nobel Peace Prize in 1917, prior to its 1944 award.</p>"
        )
      }
    ]
  },
  {
    id: "H16",
    category: "paraphrased",
    query: "What status code tells a client the server refuses to process early TLS data?",
    role: "engineering",
    answerable: true,
    requiredEvidence: ["425", "Too Early"],
    candidates: [
      {
        url: "https://www.rfc-editor.org/rfc/rfc8470.html",
        title: "RFC 8470: Using Early Data in HTTP",
        snippet: "425 Too Early status code.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "RFC 8470",
          "<h2>5.2. The 425 (Too Early) Status Code</h2><p>Servers return 425 (Too Early) when refusing to process early data that could be replayed.</p>"
        )
      }
    ]
  },

  // 9. Negative controls (2)
  {
    id: "H17",
    category: "negative_control",
    query: "Aurora Airlines 2028 supersonic fleet order count",
    role: null,
    answerable: false,
    requiredEvidence: [],
    candidates: [
      {
        url: "https://www.auroraair.example/fleet",
        title: "Aurora Airlines Current Fleet",
        snippet: "Regional turboprop and narrowbody aircraft.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("Aurora Fleet", "<h2>Aircraft</h2><p>Aurora Airlines operates 42 narrowbody passenger jets.</p>")
      }
    ]
  },
  {
    id: "H18",
    category: "negative_control",
    query: "Vanguard Bio 2030 lunar manufacturing facility budget",
    role: "finance",
    answerable: false,
    requiredEvidence: [],
    candidates: [
      {
        url: "https://ir.vanguardbio.example/facilities",
        title: "Vanguard Bio Manufacturing Facilities",
        snippet: "Boston and Basel laboratories.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("Facilities", "<h2>Locations</h2><p>Vanguard Bio operates facilities in Boston and Basel.</p>")
      }
    ]
  },

  // 10. Explicit requests for social or PDF sources (2)
  {
    id: "H19",
    category: "explicit_social_or_pdf",
    query: "YouTube official announcement video creator monetization update 2024",
    role: null,
    answerable: true,
    requiredEvidence: ["55% ad revenue share"],
    candidates: [
      {
        url: "https://www.youtube.com/watch?v=monetization2024",
        title: "YouTube Creator Monetization Update 2024 Video",
        snippet: "Official YouTube creator monetization update 2024.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "YouTube Monetization Update",
          "<h2>Ad Revenue</h2><p>Creators keep a 55% ad revenue share on eligible long-form videos.</p>"
        )
      },
      {
        url: "https://randomblog.example/creator-news",
        title: "Creator News",
        snippet: "Creator news roundup.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("Creator News", "<p>General creator commentary.</p>")
      }
    ]
  },
  {
    id: "H20",
    category: "explicit_social_or_pdf",
    query: "https://www.rfc-editor.org/rfc/rfc9110.html 203 Non-Authoritative Information",
    role: "engineering",
    answerable: true,
    requiredEvidence: ["203", "Non-Authoritative Information"],
    candidates: [
      {
        url: "https://www.rfc-editor.org/rfc/rfc9110.html",
        title: "RFC 9110",
        snippet: "Direct URL.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "RFC 9110",
          "<h2>15.3.4. 203 Non-Authoritative Information</h2><p>The 203 (Non-Authoritative Information) status code indicates a transforming proxy modified the payload.</p>"
        )
      }
    ]
  }
];
