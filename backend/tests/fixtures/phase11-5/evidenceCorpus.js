export const EVIDENCE_COVERAGE_CASES = [
  {
    id: "fin-multi-year-line-items",
    category: "numerical",
    query: "What was Apex Corp total current assets as of December 31, 2023 in millions?",
    url: "https://example.org/apex-2023-10k",
    html: `<!doctype html><html><head><title>Apex Corp FY2023 Form 10-K</title></head><body><main>
      <h1>Item 7. Management Discussion</h1>
      <p>${"General corporate overview and market conditions across global regions during the fiscal year. ".repeat(15)}</p>
      <h2>Consolidated Balance Sheets (2022)</h2>
      <p>As of December 31, 2022, Apex Corp reported total current assets of $14,200 million and goodwill of $3,100 million.</p>
      <h2>Consolidated Balance Sheets (2023)</h2>
      <p>As of December 31, 2023, Apex Corp reported total current assets of $16,850 million and goodwill of $3,100 million.</p>
      <h2>Goodwill Footnote</h2>
      <p>Goodwill impairment testing is conducted annually in the fourth quarter.</p>
    </main></body></html>`,
    expectedPhrases: ["Apex Corp", "16,850 million", "December 31, 2023"],
    minSlicesRequired: 1,
    maxTokenBudget: 250
  },
  {
    id: "table-entity-date-unit",
    category: "table",
    query: "How many silver medals did Horizon Team win at the 2012 Summer Games?",
    url: "https://example.org/games-2012",
    html: `<!doctype html><html><head><title>2012 Summer Games Medal Table</title></head><body><main>
      <h1>2012 Summer Games Overview</h1>
      <p>${"Opening ceremony and venue logistics for the 2012 Summer Games across host cities. ".repeat(12)}</p>
      <h2>Overall Medal Table</h2>
      <table>
        <caption>2012 Summer Games Medal Standings</caption>
        <thead><tr><th>Team</th><th>Gold</th><th>Silver</th><th>Bronze</th><th>Total</th></tr></thead>
        <tbody>
          <tr><td>Crest Team</td><td>18</td><td>12</td><td>15</td><td>45</td></tr>
          <tr><td>Horizon Team</td><td>14</td><td>21</td><td>19</td><td>54</td></tr>
          <tr><td>Summit Team</td><td>9</td><td>8</td><td>11</td><td>28</td></tr>
        </tbody>
      </table>
    </main></body></html>`,
    expectedPhrases: ["Horizon Team", "21", "Silver"],
    requireTableHeaderAssociation: true,
    minSlicesRequired: 1,
    maxTokenBudget: 250
  },
  {
    id: "legal-exact-quote",
    category: "quotation",
    query: "Quote the exact majority rule on compelled political orthodoxy from Board v. Citizen.",
    url: "https://example.org/board-v-citizen",
    html: `<!doctype html><html><head><title>Board v. Citizen Opinion</title></head><body><main>
      <h1>Board v. Citizen, 319 U.S. 624</h1>
      <h2>Procedural History</h2>
      <p>${"The district court reviewed the administrative record and procedural motions filed by both parties. ".repeat(12)}</p>
      <h2>Majority Opinion</h2>
      <blockquote>"If there is any fixed star in our constitutional constellation, it is that no official, high or petty, can prescribe what shall be orthodox in politics."</blockquote>
      <h2>Dissenting Opinion</h2>
      <p>The dissent argued that local school boards retain broad discretion over civic exercises.</p>
    </main></body></html>`,
    expectedPhrases: ["no official, high or petty, can prescribe what shall be orthodox in politics"],
    minSlicesRequired: 1,
    maxTokenBudget: 200
  },
  {
    id: "competing-entities-same-doc",
    category: "entity",
    query: "What is BetaCloud maximum request timeout in milliseconds?",
    url: "https://example.org/cloud-comparison",
    html: `<!doctype html><html><head><title>Cloud Runtime Limits</title></head><body><main>
      <h1>Runtime Limits Comparison</h1>
      <h2>AlphaCloud Limits</h2>
      <p>AlphaCloud enforces a maximum request timeout of 5000 milliseconds and 128 MB heap.</p>
      <h2>BetaCloud Limits</h2>
      <p>BetaCloud enforces a maximum request timeout of 30000 milliseconds and 256 MB heap.</p>
    </main></body></html>`,
    expectedPhrases: ["BetaCloud", "30000 milliseconds"],
    minSlicesRequired: 1,
    maxTokenBudget: 150
  },
  {
    id: "multi-evidence-sections",
    category: "multi_evidence",
    query: "Compare the primary failover threshold and secondary replication lag.",
    url: "https://example.org/ha-guide",
    html: `<!doctype html><html><head><title>High Availability Architecture</title></head><body><main>
      <h1>Introduction</h1>
      <p>${"High availability systems distribute workloads across multiple availability zones. ".repeat(10)}</p>
      <h2>Primary Failover</h2>
      <p>Automatic failover triggers after 3 consecutive failed health checks.</p>
      <h2>Secondary Replication</h2>
      <p>Read replicas synchronize within 500 milliseconds under normal load.</p>
    </main></body></html>`,
    expectedPhrases: ["3 consecutive failed health checks", "500 milliseconds"],
    minSlicesRequired: 2,
    maxTokenBudget: 200
  },
  {
    id: "paraphrase-compensation",
    category: "paraphrase",
    query: "How much did the chief executive earn in annual salary in 2024?",
    url: "https://example.org/exec-comp",
    html: `<!doctype html><html><head><title>Proxy Statement 2024</title></head><body><main>
      <h1>Board Governance</h1>
      <p>${"The board of directors met six times during 2024 to review corporate governance matters. ".repeat(10)}</p>
      <h2>Executive Remuneration</h2>
      <p>In 2024, the CEO received base pay of $1.4 million plus performance equity.</p>
    </main></body></html>`,
    expectedPhrases: ["CEO", "$1.4 million", "2024"],
    minSlicesRequired: 1,
    maxTokenBudget: 150
  },
  {
    id: "paraphrase-timeout",
    category: "paraphrase",
    query: "What is the maximum request duration before aborting?",
    url: "https://example.org/network-policy",
    html: `<!doctype html><html><head><title>Service Reliability Guide</title></head><body><main>
      <h1>Overview</h1>
      <p>${"Service endpoints are monitored continuously across regional edge nodes. ".repeat(10)}</p>
      <h2>Timeout Policy</h2>
      <p>Network calls are terminated after 10 seconds if no response arrives from upstream.</p>
    </main></body></html>`,
    expectedPhrases: ["terminated after 10 seconds"],
    minSlicesRequired: 1,
    maxTokenBudget: 150
  },
  {
    id: "paraphrase-headcount",
    category: "paraphrase",
    query: "How many employees worked at the company at year-end 2023?",
    url: "https://example.org/workforce-2023",
    html: `<!doctype html><html><head><title>Annual Report 2023</title></head><body><main>
      <h1>Business Overview</h1>
      <p>${"Our products serve enterprise teams across North America and Europe. ".repeat(10)}</p>
      <h2>Workforce Summary</h2>
      <p>Total full-time staff stood at 4,250 personnel as of December 31, 2023.</p>
    </main></body></html>`,
    expectedPhrases: ["4,250 personnel", "December 31, 2023"],
    minSlicesRequired: 1,
    maxTokenBudget: 150
  },
  {
    id: "negative-control-absent",
    category: "negative_control",
    query: "What was QuantumDyne FY2024 net income in euros?",
    url: "https://example.org/zetacorp-about",
    html: `<!doctype html><html><head><title>About QuantumDyne</title></head><body><main>
      <h1>Company Profile</h1>
      <p>ZetaCorp builds developer tools for static analysis and documentation.</p>
    </main></body></html>`,
    expectedPhrases: [],
    isNegativeControl: true,
    minSlicesRequired: 0,
    maxTokenBudget: 100
  }
];
