/**
 * Phase 12.0 deterministic task-completion corpus (22 tasks across 9 categories).
 * Uses sanitized synthetic HTML pages and mocked discovery candidates so the full
 * /find -> /inspect (top 3) -> /open (top 1) funnel can be measured deterministically.
 */

function htmlPage(title, bodyHtml) {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>${title}</title></head>
<body><main><h1>${title}</h1>${bodyHtml}</main></body>
</html>`;
}

export const TASK_COMPLETION_CORPUS = [
  // 1. Exact factual questions (3)
  {
    id: "T01",
    category: "exact_factual",
    query: "RFC 9110 HTTP status code 203 Non-Authoritative Information proxy transformation",
    role: "engineering",
    answerable: true,
    requiredEvidence: ["203", "Non-Authoritative Information", "transforming proxy"],
    candidates: [
      {
        url: "https://www.youtube.com/watch?v=http203demo",
        title: "HTTP Status Code 203 Explained in 60 Seconds - YouTube",
        snippet: "RFC 9110 HTTP status code 203 Non-Authoritative Information proxy transformation video.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("HTTP 203 Video", "<p>Watch our video on HTTP status codes.</p>")
      },
      {
        url: "https://www.thestatuscode.com/2xx/203",
        title: "203 Status Code Summary",
        snippet: "HTTP status code 203 overview.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("203 Summary", "<p>Status 203 means something was modified.</p>")
      },
      {
        url: "https://quickblog.github.io/http-notes",
        title: "My HTTP Notes",
        snippet: "RFC 9110 HTTP status code 203 notes.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("HTTP Notes", "<p>Just some personal notes on HTTP.</p>")
      },
      {
        url: "https://www.rfc-editor.org/rfc/rfc9110.html",
        title: "RFC 9110: HTTP Semantics",
        snippet: "Section 15.3.4: 203 Non-Authoritative Information.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "RFC 9110: HTTP Semantics",
          "<h2>15.3.4. 203 Non-Authoritative Information</h2><p>The 203 (Non-Authoritative Information) status code indicates that the request was successful but the enclosed payload has been modified from that of the origin server's 200 (OK) response by a transforming proxy.</p>"
        )
      }
    ]
  },
  {
    id: "T02",
    category: "exact_factual",
    query: "PEP 594 removing dead batteries Python 3.13 asynchat audioop deprecation",
    role: "engineering",
    answerable: true,
    requiredEvidence: ["asynchat", "3.13", "audioop"],
    candidates: [
      {
        url: "https://www.reddit.com/r/Python/comments/pep594",
        title: "Reddit discussion on PEP 594 removing dead batteries",
        snippet: "PEP 594 removing dead batteries Python 3.13 asynchat audioop discussion.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("Reddit Python", "<p>People talking about old modules.</p>")
      },
      {
        url: "https://peps.python.org/pep-0594/",
        title: "PEP 594 – Removing dead batteries from the standard library",
        snippet: "Deprecate and remove asynchat, audioop in Python 3.13.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "PEP 594",
          "<h2>Abstract</h2><p>PEP 594 schedules removal of legacy modules including asynchat and audioop in Python 3.13.</p>"
        )
      }
    ]
  },
  {
    id: "T03",
    category: "exact_factual",
    query: "IANA HTTP status code 421 Misdirected Request 422 Unprocessable Content 425 Too Early",
    role: "engineering",
    answerable: true,
    requiredEvidence: ["421", "Misdirected Request", "425", "Too Early"],
    candidates: [
      {
        url: "https://networkutility.org/http-status",
        title: "HTTP Status Codes Cheatsheet",
        snippet: "IANA HTTP status code 421 Misdirected Request 422 Unprocessable Content 425 Too Early.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("Cheatsheet", "<p>421 and 425 are client error codes.</p>")
      },
      {
        url: "https://www.iana.org/assignments/http-status-codes/http-status-codes.xhtml",
        title: "Hypertext Transfer Protocol (HTTP) Status Code Registry",
        snippet: "Official IANA HTTP Status Code Registry.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "HTTP Status Code Registry",
          "<h2>Registry</h2><table><thead><tr><th>Value</th><th>Description</th></tr></thead><tbody><tr><td>421</td><td>Misdirected Request</td></tr><tr><td>422</td><td>Unprocessable Content</td></tr><tr><td>425</td><td>Too Early</td></tr></tbody></table>"
        )
      }
    ]
  },

  // 2. Financial numbers (3)
  {
    id: "T04",
    category: "financial_numbers",
    query: "Acme Corp FY2024 Form 10-K cash and cash equivalents December 31 2024",
    role: "finance",
    answerable: true,
    requiredEvidence: ["Acme Corp", "2024", "$4,820 million"],
    candidates: [
      {
        url: "https://www.sec.gov/Archives/edgar/data/1001/acme-2024.htm",
        title: "Acme Corp Form 10-K",
        snippet: "Acme Corp FY2024 Form 10-K Consolidated Balance Sheets.",
        status: 403,
        contentType: "text/html",
        html: ""
      },
      {
        url: "https://investors.acmecorp.example/annual-report-2024.pdf",
        title: "Acme Corp 2024 Annual Report PDF",
        snippet: "Acme Corp FY2024 Form 10-K cash and cash equivalents.",
        status: 200,
        contentType: "application/pdf",
        html: "%PDF-1.7 binary"
      },
      {
        url: "https://investors.acmecorp.example/financials/balance-sheet-2024",
        title: "Acme Corp Consolidated Balance Sheets (FY2024)",
        snippet: "Official investor relations balance sheet for 2024.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Acme Corp Balance Sheet",
          "<h2>Consolidated Balance Sheets</h2><table><thead><tr><th>Line Item</th><th>Dec 31, 2024</th><th>Dec 31, 2023</th></tr></thead><tbody><tr><td>Cash and cash equivalents</td><td>$4,820 million</td><td>$4,110 million</td></tr><tr><td>Total current assets</td><td>$11,200 million</td><td>$9,850 million</td></tr></tbody></table>"
        )
      }
    ]
  },
  {
    id: "T05",
    category: "financial_numbers",
    query: "Northstar Systems Q4 2023 operating income margin percentage",
    role: "finance",
    answerable: true,
    requiredEvidence: ["Northstar Systems", "Q4 2023", "18.4%"],
    candidates: [
      {
        url: "https://ir.northstar.example/q4-2023-results",
        title: "Northstar Systems Q4 2023 Financial Results",
        snippet: "Q4 2023 operating income and margin.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Northstar Q4 2023",
          "<h2>Executive Summary</h2><p>Northstar Systems reported strong customer growth in 2023.</p><h2>Operating Margin</h2><p>In Q4 2023, Northstar Systems achieved an operating income margin of 18.4%, up from 15.1% in Q4 2022.</p>"
        )
      }
    ]
  },
  {
    id: "T06",
    category: "financial_numbers",
    query: "Helios Energy 2022 capital expenditures CapEx USD",
    role: "finance",
    answerable: true,
    requiredEvidence: ["Helios Energy", "2022", "$615 million"],
    candidates: [
      {
        url: "https://www.heliosenergy.example/investors/capex-2022",
        title: "Helios Energy 2022 Cash Flow Summary",
        snippet: "Capital expenditures for FY2022.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Helios Energy Cash Flow",
          "<h2>Capital Expenditures</h2><p>Helios Energy recorded 2022 capital expenditures (CapEx) of $615 million.</p>"
        )
      }
    ]
  },

  // 3. Multi-year comparisons (2)
  {
    id: "T07",
    category: "multi_year_comparison",
    query: "Vertex Bio revenue change 2022 versus 2023",
    role: "finance",
    answerable: true,
    requiredEvidence: ["$1,240M", "$1,510M"],
    candidates: [
      {
        url: "https://ir.vertexbio.example/annual-summary",
        title: "Vertex Bio Multi-Year Financial Summary",
        snippet: "Revenue comparison 2021, 2022, 2023.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Vertex Bio Financials",
          "<h2>Annual Revenue</h2><table><thead><tr><th>Metric</th><th>2021</th><th>2022</th><th>2023</th></tr></thead><tbody><tr><td>Total Revenue</td><td>$980M</td><td>$1,240M</td><td>$1,510M</td></tr></tbody></table>"
        )
      }
    ]
  },
  {
    id: "T08",
    category: "multi_year_comparison",
    query: "BlueWave Cloud R&D spending 2023 vs 2024",
    role: "finance",
    answerable: true,
    requiredEvidence: ["$310M", "$395M"],
    candidates: [
      {
        url: "https://investors.bluewave.example/rd-expenses",
        title: "BlueWave Cloud R&D Expense Table",
        snippet: "R&D spending across 2023 and 2024.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "BlueWave R&D",
          "<h2>Research and Development</h2><p>BlueWave Cloud invested $310M in R&D during 2023 and $395M during 2024.</p>"
        )
      }
    ]
  },

  // 4. Paraphrased questions (3)
  {
    id: "T09",
    category: "paraphrased",
    query: "Which scientist was born in Lochfield Ayrshire and discovered penicillin?",
    role: null,
    answerable: true,
    requiredEvidence: ["Alexander Fleming", "Lochfield", "penicillin"],
    candidates: [
      {
        url: "https://www.facebook.com/ScottishHistory/posts/12345",
        title: "Scottish History Post on Lochfield",
        snippet: "Lochfield Ayrshire penicillin discovery post.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("Facebook Post", "<p>Happy anniversary of Lochfield farm.</p>")
      },
      {
        url: "https://www.nobelprize.org/prizes/medicine/1945/fleming/biographical/",
        title: "Alexander Fleming – Biographical",
        snippet: "Nobel Prize in Physiology or Medicine 1945.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Alexander Fleming – Biographical",
          "<h2>Early Life</h2><p>Alexander Fleming was born at Lochfield near Darvel in Ayrshire, Scotland on 6 August 1881. He discovered penicillin in 1928.</p>"
        )
      }
    ]
  },
  {
    id: "T10",
    category: "paraphrased",
    query: "What year was the Chandra X-ray Observatory namesake astrophysicist born?",
    role: null,
    answerable: true,
    requiredEvidence: ["Subrahmanyan Chandrasekhar", "1910"],
    candidates: [
      {
        url: "https://www.threads.com/@astro/post/123",
        title: "Astrophysics Birthday Thread",
        snippet: "Chandra X-ray Observatory namesake astrophysicist born.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("Threads Post", "<p>Celebrating astrophysics today!</p>")
      },
      {
        url: "https://www.youtube.com/watch?v=chandra",
        title: "Chandra X-ray Observatory Documentary",
        snippet: "Astrophysicist Chandra X-ray Observatory.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("YouTube", "<p>Watch now.</p>")
      },
      {
        url: "https://kids.kiddle.co/Chandra_X-ray_Observatory",
        title: "Chandra X-ray Observatory Facts for Kids",
        snippet: "Chandra X-ray Observatory.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("Kiddle", "<p>Chandra is a space telescope.</p>")
      },
      {
        url: "https://chandra.harvard.edu/about/chandra.html",
        title: "About Subrahmanyan Chandrasekhar",
        snippet: "NASA Chandra X-ray Center biography.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "About Subrahmanyan Chandrasekhar",
          "<h2>Biography</h2><p>The Chandra X-ray Observatory is named after Nobel laureate Subrahmanyan Chandrasekhar, born on October 19, 1910 in Lahore.</p>"
        )
      }
    ]
  },
  {
    id: "T11",
    category: "paraphrased",
    query: "How long can a cached HTTP response be reused without revalidation using Last-Modified heuristics?",
    role: "engineering",
    answerable: true,
    requiredEvidence: ["10%", "Last-Modified"],
    candidates: [
      {
        url: "https://www.rfc-editor.org/rfc/rfc9111.html",
        title: "RFC 9111: HTTP Caching",
        snippet: "Section 4.2.2 Calculating Heuristic Freshness.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "RFC 9111: HTTP Caching",
          "<h2>4.2.2. Calculating Heuristic Freshness</h2><p>Since origin servers do not always provide explicit expiration times, a cache MAY assign a heuristic expiration time using 10% of the interval since the Last-Modified time.</p>"
        )
      }
    ]
  },

  // 5. Evidence spread across multiple slices on the same page (3)
  {
    id: "T12",
    category: "multi_slice",
    query: "Orion Database default port and maximum connection pool limit",
    role: "engineering",
    answerable: true,
    requiredEvidence: ["5439", "250 connections"],
    candidates: [
      {
        url: "https://docs.oriondb.example/reference/config",
        title: "Orion Database Configuration Reference",
        snippet: "Network ports and connection pool settings.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Orion Database Config",
          "<h2>Network Port</h2><p>Orion Database listens on default TCP port 5439.</p><h2>Storage Engine</h2><p>Uses WAL segments of 64 MB.</p><h2>Connection Pool</h2><p>The maximum connection pool limit is 250 connections per node.</p>"
        )
      }
    ]
  },
  {
    id: "T13",
    category: "multi_slice",
    query: "Solaris EV Sedan battery capacity kWh and WLTP range km",
    role: null,
    answerable: true,
    requiredEvidence: ["82 kWh", "540 km"],
    candidates: [
      {
        url: "https://www.solarismotors.example/specs/sedan",
        title: "Solaris EV Sedan Specifications",
        snippet: "Battery and range specifications.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Solaris EV Sedan",
          "<h2>Battery Pack</h2><p>Equipped with an 82 kWh lithium-ion battery pack.</p><h2>Interior</h2><p>Seats five passengers comfortably.</p><h2>Driving Range</h2><p>Rated for a WLTP range of 540 km on a single charge.</p>"
        )
      }
    ]
  },
  {
    id: "T14",
    category: "multi_slice",
    query: "Cloudflare Workers CPU time limit and memory limit on Paid plan",
    role: "engineering",
    answerable: true,
    requiredEvidence: ["30 seconds", "128 MB"],
    candidates: [
      {
        url: "https://developers.cloudflare.com/workers/platform/limits/",
        title: "Cloudflare Workers Limits",
        snippet: "CPU time and memory limits for Paid plan.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Workers Limits",
          "<h2>CPU Time</h2><p>Workers on the Paid plan allow up to 30 seconds of CPU time per HTTP request.</p><h2>Memory</h2><p>Each Worker isolate has a memory limit of 128 MB.</p>"
        )
      }
    ]
  },

  // 6. Evidence spread across multiple sources (2)
  {
    id: "T15",
    category: "multi_source",
    query: "Spitzer Space Telescope launch year and mission end year",
    role: null,
    answerable: true,
    requiredEvidence: ["2003", "2020"],
    candidates: [
      {
        url: "https://science.nasa.gov/mission/spitzer/",
        title: "Spitzer Space Telescope - NASA Science",
        snippet: "Launched in 2003.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Spitzer Mission",
          "<h2>Launch</h2><p>NASA launched the Spitzer Space Telescope on August 25, 2003.</p>"
        )
      },
      {
        url: "https://www.jpl.nasa.gov/missions/spitzer-retirement",
        title: "Spitzer Mission Retirement - JPL",
        snippet: "Decommissioned in January 2020.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Spitzer Retirement",
          "<h2>Mission End</h2><p>NASA decommissioned the Spitzer Space Telescope on January 30, 2020.</p>"
        )
      }
    ]
  },
  {
    id: "T16",
    category: "multi_source",
    query: "AlphaTech CEO name and headquarters city",
    role: null,
    answerable: true,
    requiredEvidence: ["Elena Vance", "Zurich"],
    candidates: [
      {
        url: "https://www.alphatech.example/leadership",
        title: "AlphaTech Leadership",
        snippet: "CEO Elena Vance.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("Leadership", "<h2>Chief Executive Officer</h2><p>Elena Vance serves as CEO of AlphaTech.</p>")
      },
      {
        url: "https://www.alphatech.example/contact",
        title: "AlphaTech Global Offices",
        snippet: "Headquarters in Zurich.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("Contact", "<h2>Headquarters</h2><p>AlphaTech is headquartered in Zurich, Switzerland.</p>")
      }
    ]
  },

  // 7. Ambiguous entities (2)
  {
    id: "T17",
    category: "ambiguous_entity",
    query: "Mercury Systems Inc 2024 annual revenue",
    role: "finance",
    answerable: true,
    requiredEvidence: ["Mercury Systems Inc", "$835 million"],
    candidates: [
      {
        url: "https://www.mercuryauto.example/2024-sales",
        title: "Mercury Automotive 2024 Report",
        snippet: "Mercury Automotive 2024 annual revenue.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Mercury Automotive",
          "<h2>2024 Revenue</h2><p>Mercury Automotive reported 2024 annual revenue of $2.1 billion.</p>"
        )
      },
      {
        url: "https://ir.mercurysystems.example/fy2024-10k",
        title: "Mercury Systems Inc FY2024 Annual Revenue",
        snippet: "Mercury Systems Inc 2024 annual revenue.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Mercury Systems Inc",
          "<h2>FY2024 Revenue</h2><p>Mercury Systems Inc generated 2024 annual revenue of $835 million.</p>"
        )
      }
    ]
  },
  {
    id: "T18",
    category: "ambiguous_entity",
    query: "Apollo Cloud Storage enterprise SLA uptime guarantee",
    role: "engineering",
    answerable: true,
    requiredEvidence: ["Apollo Cloud Storage", "99.99%"],
    candidates: [
      {
        url: "https://docs.apollocloud.example/sla",
        title: "Apollo Cloud Storage SLA",
        snippet: "Enterprise SLA uptime guarantee.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Apollo Cloud Storage SLA",
          "<h2>Apollo GraphQL Notice</h2><p>Not related to Apollo GraphQL.</p><h2>Apollo Cloud Storage Enterprise SLA</h2><p>Apollo Cloud Storage guarantees 99.99% monthly uptime for Enterprise accounts.</p>"
        )
      }
    ]
  },

  // 8. Exact quotations (2)
  {
    id: "T19",
    category: "exact_quotation",
    query: "Section 7.2 exact liability cap wording BetaCloud Terms of Service",
    role: "legal",
    answerable: true,
    requiredEvidence: ["shall not exceed the fees paid by Customer in the twelve (12) months preceding the claim"],
    candidates: [
      {
        url: "https://www.betacloud.example/legal/terms",
        title: "BetaCloud Terms of Service",
        snippet: "Section 7.2 Limitation of Liability.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "BetaCloud Terms of Service",
          "<h2>7.1 Disclaimers</h2><p>Services are provided as-is.</p><h2>7.2 Limitation of Liability</h2><p>BetaCloud's aggregate liability shall not exceed the fees paid by Customer in the twelve (12) months preceding the claim.</p>"
        )
      }
    ]
  },
  {
    id: "T20",
    category: "exact_quotation",
    query: "exact quote RFC 9110 route restriction for 203 cache validation",
    role: "engineering",
    answerable: true,
    requiredEvidence: ["does not apply to requests that use the same route"],
    candidates: [
      {
        url: "https://www.rfc-editor.org/rfc/rfc9110.html",
        title: "RFC 9110: HTTP Semantics",
        snippet: "203 Non-Authoritative Information cache validation.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "RFC 9110",
          "<h2>15.3.4. 203 Non-Authoritative Information</h2><p>This status code is similar to 200 (OK), except it indicates the payload was transformed, which does not apply to requests that use the same route for conditional validation.</p>"
        )
      }
    ]
  },

  // 9. Unanswerable questions (2)
  {
    id: "T21",
    category: "unanswerable",
    query: "Zephyr Robotics 2029 Mars rover payload mass kg",
    role: null,
    answerable: false,
    requiredEvidence: [],
    candidates: [
      {
        url: "https://www.zephyrrobotics.example/about",
        title: "Zephyr Robotics Overview",
        snippet: "Industrial warehouse robots.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("Zephyr Robotics", "<h2>Warehouse Automation</h2><p>Zephyr Robotics builds indoor warehouse picking arms.</p>")
      }
    ]
  },
  {
    id: "T22",
    category: "unanswerable",
    query: "DeltaBank 2026 quantum encryption key length bits",
    role: "security",
    answerable: false,
    requiredEvidence: [],
    candidates: [
      {
        url: "https://www.deltabank.example/security",
        title: "DeltaBank Security Practices",
        snippet: "Standard TLS 1.3 encryption.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("DeltaBank Security", "<h2>Transport Security</h2><p>DeltaBank uses TLS 1.3 for online banking sessions.</p>")
      }
    ]
  }
];
