/**
 * Phase 12.2 difficult held-out cases covering:
 * - adjacent-slice answers
 * - separated table headers / large tables
 * - incomplete first slice
 * - competing values across sources
 * - >8 inaccessible initial candidates requiring adaptive recovery
 * - genuinely unavailable answers
 */

function htmlPage(title, bodyHtml) {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>${title}</title></head>
<body><main><h1>${title}</h1>${bodyHtml}</main></body>
</html>`;
}

// Build a large 60-row table so row-aware table splitting is exercised
const largeTableRows = Array.from({ length: 55 }, (_, i) => {
  const idx = i + 1;
  return `<tr><td>Region-${idx}</td><td>${100 + idx}M</td><td>${110 + idx}M</td></tr>`;
}).join("");
const largeTableHtml = `
<h2>Regional Revenue Breakdown</h2>
<table>
  <thead><tr><th>Region</th><th>FY2023 Revenue</th><th>FY2024 Revenue</th></tr></thead>
  <tbody>
    ${largeTableRows}
    <tr><td>Nordics</td><td>$410M</td><td>$485M</td></tr>
  </tbody>
</table>`;

export const DIFFICULT_HELD_OUT_CORPUS = [
  {
    id: "D01",
    category: "adjacent_slices",
    query: "KestrelDB default WAL segment size and checkpoint interval seconds",
    role: "engineering",
    answerable: true,
    requiredEvidence: ["64 MB", "300 seconds"],
    candidates: [
      {
        url: "https://docs.kestreldb.example/wal-config",
        title: "KestrelDB Write-Ahead Log Configuration",
        snippet: "WAL segment size and checkpoint interval.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "KestrelDB WAL Config",
          "<h2>WAL Segment Size</h2><p>Each WAL segment file defaults to 64 MB.</p><h2>Checkpoint Interval</h2><p>Automatic checkpoints run every 300 seconds.</p>"
        )
      }
    ]
  },
  {
    id: "D02",
    category: "table_header_split",
    query: "Nordics FY2024 Revenue FY2023 Revenue Regional Breakdown",
    role: "finance",
    answerable: true,
    requiredEvidence: ["Region", "FY2024 Revenue", "Nordics", "$485M"],
    candidates: [
      {
        url: "https://ir.globaltech.example/regional-revenue",
        title: "GlobalTech Regional Revenue Breakdown",
        snippet: "FY2023 and FY2024 regional revenue table.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("GlobalTech Regional Revenue", largeTableHtml)
      }
    ]
  },
  {
    id: "D03",
    category: "incomplete_first_slice",
    query: "Vega Cloud SOC2 Type II audit period and auditor firm",
    role: "security",
    answerable: true,
    requiredEvidence: ["Jan 1, 2024 to Dec 31, 2024", "Deloitte"],
    candidates: [
      {
        url: "https://trust.vegacloud.example/compliance",
        title: "Vega Cloud Compliance & SOC2",
        snippet: "SOC2 Type II audit details.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Vega Cloud Compliance",
          "<h2>SOC2 Overview</h2><p>Vega Cloud maintains SOC2 Type II compliance for enterprise customers.</p>" +
            "<h2>SOC2 Type II Audit Details</h2><p>The SOC2 Type II audit covered Jan 1, 2024 to Dec 31, 2024 and was conducted by Deloitte.</p>"
        )
      }
    ]
  },
  {
    id: "D04",
    category: "competing_values_sources",
    query: "Orion BioLabs 2024 FDA approval date Phase 3 trial",
    role: null,
    answerable: true,
    requiredEvidence: ["November 14, 2024"],
    candidates: [
      {
        url: "https://forum.biostocks.example/threads/orion-guess",
        title: "Forum rumor Orion BioLabs 2024 FDA approval date",
        snippet: "Orion BioLabs 2024 FDA approval date Phase 3 trial rumor.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("Stock Forum", "<p>Someone guessed October 2, 2024.</p>")
      },
      {
        url: "https://www.fda.gov/drugs/news-events/orion-biolabs-approval-2024",
        title: "FDA Approves Orion BioLabs Therapy",
        snippet: "Official FDA approval announcement.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "FDA Approval Notice",
          "<h2>Approval Date</h2><p>On November 14, 2024, the FDA approved Orion BioLabs therapy following Phase 3 trial results.</p>"
        )
      }
    ]
  },
  {
    id: "D05",
    category: "adaptive_recovery_over_8",
    query: "Meridian Steel 2024 greenhouse gas Scope 1 emissions metric tons",
    role: "finance",
    answerable: true,
    requiredEvidence: ["1.42 million metric tons"],
    candidates: [
      ...Array.from({ length: 8 }, (_, i) => ({
        url: `https://blocked-mirror-${i + 1}.example/report.pdf`,
        title: `Meridian Steel 2024 Scope 1 Emissions Report ${i + 1}`,
        snippet: "Meridian Steel 2024 greenhouse gas Scope 1 emissions metric tons.",
        status: i % 2 === 0 ? 403 : 200,
        contentType: i % 2 === 0 ? "text/html" : "application/pdf",
        html: ""
      })),
      {
        url: "https://sustainability.meridiansteel.example/2024-emissions",
        title: "Meridian Steel 2024 Sustainability Data",
        snippet: "Scope 1 greenhouse gas emissions.",
        status: 200,
        contentType: "text/html",
        html: htmlPage(
          "Meridian Steel Sustainability",
          "<h2>Scope 1 Emissions</h2><p>In 2024, Meridian Steel reported Scope 1 emissions of 1.42 million metric tons CO2e.</p>"
        )
      }
    ]
  },
  {
    id: "D06",
    category: "genuinely_unavailable",
    query: "Polaris Quantum 2027 commercial fusion reactor output MW",
    role: "engineering",
    answerable: false,
    requiredEvidence: [],
    candidates: [
      {
        url: "https://www.polarisquantum.example/research",
        title: "Polaris Quantum Computing Research",
        snippet: "Superconducting qubit error correction.",
        status: 200,
        contentType: "text/html",
        html: htmlPage("Polaris Quantum", "<h2>Qubit Architecture</h2><p>Polaris Quantum builds 100-qubit superconducting processors.</p>")
      }
    ]
  }
];
