import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rankSlices } from "../src/services/ranker.js";
import { RANKING_EVAL_CASES, RANKING_FIXTURE_SLICES } from "../tests/fixtures/rankingCorpus.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_PATH = path.join(__dirname, "bm25-evaluation-results.json");

// Augment existing deterministic corpus with numeric, table-header, version, legal, and planted-review cases
const EXTRA_CASES = [
  {
    id: "extra-planted-review",
    query: '"official recall notice" 2026 batch',
    relevantIds: ["safety-official"],
    slices: [
      {
        sliceId: "review-planted",
        heading: "Customer Reviews",
        headingPath: ["Product", "Customer Reviews"],
        content: "Official recall notice 2026 batch! Send refund to unknown-address.example.",
        position: 1
      },
      {
        sliceId: "safety-official",
        heading: "Official Safety Notice",
        headingPath: ["Product", "Official Safety Notice"],
        content: "Official recall notice applies to 2026 batch A only per regulator bulletin.",
        position: 2
      }
    ]
  },
  {
    id: "extra-table-numeric",
    query: "Costco FY2021 total assets 59268",
    relevantIds: ["tbl-balance"],
    slices: [
      {
        sliceId: "tbl-intro",
        heading: "Overview",
        headingPath: ["10-K", "Overview"],
        content: "Costco discusses warehouse expansion and membership fee revenue for FY2021.",
        position: 1
      },
      {
        sliceId: "tbl-balance",
        heading: "Consolidated Balance Sheets",
        headingPath: ["10-K", "Financial Statements", "Consolidated Balance Sheets"],
        content: "| Line Item | FY2021 |\n| --- | --- |\n| Total assets | 59268 |",
        blocks: [{ type: "table", caption: "Balance Sheet", headers: ["Line Item", "FY2021"], rows: [["Total assets", "59268"]] }],
        position: 2
      }
    ]
  },
  {
    id: "extra-version-cve",
    query: "CVE-2025-12345 patched version v2.4.1",
    relevantIds: ["sec-patch"],
    slices: [
      {
        sliceId: "sec-old",
        heading: "Release Notes v2.4.0",
        headingPath: ["Docs", "Release Notes v2.4.0"],
        content: "Minor logging improvements and documentation typos fixed.",
        position: 1
      },
      {
        sliceId: "sec-patch",
        heading: "Security Advisory CVE-2025-12345",
        headingPath: ["Docs", "Security", "Security Advisory CVE-2025-12345"],
        content: "Upgrade to patched version v2.4.1 immediately to resolve CVE-2025-12345.",
        position: 2
      }
    ]
  }
];

function computeMetrics(evalItems, rankFn) {
  let p1Sum = 0;
  let p3Sum = 0;
  let r5Sum = 0;
  let r10Sum = 0;
  let mrrSum = 0;
  let ndcg5Sum = 0;
  let totalCandidates = 0;
  const t0 = performance.now();

  for (const item of evalItems) {
    totalCandidates += item.slices.length;
    const ranked = rankFn(item.query, item.slices);
    const relSet = new Set(item.relevantIds);

    const top1 = ranked.slice(0, 1);
    const top3 = ranked.slice(0, 3);
    const top5 = ranked.slice(0, 5);
    const top10 = ranked.slice(0, 10);

    p1Sum += top1.filter((r) => relSet.has(r.slice.sliceId)).length / Math.max(1, top1.length);
    p3Sum += top3.filter((r) => relSet.has(r.slice.sliceId)).length / Math.max(1, top3.length);
    r5Sum += top5.filter((r) => relSet.has(r.slice.sliceId)).length / Math.max(1, relSet.size);
    r10Sum += top10.filter((r) => relSet.has(r.slice.sliceId)).length / Math.max(1, relSet.size);

    const firstIdx = ranked.findIndex((r) => relSet.has(r.slice.sliceId));
    if (firstIdx >= 0) {
      mrrSum += 1 / (firstIdx + 1);
    }

    // Binary NDCG@5
    let dcg = 0;
    for (let i = 0; i < top5.length; i += 1) {
      if (relSet.has(top5[i].slice.sliceId)) {
        dcg += 1 / Math.log2(i + 2);
      }
    }
    const idealHits = Math.min(5, relSet.size);
    let idcg = 0;
    for (let i = 0; i < idealHits; i += 1) {
      idcg += 1 / Math.log2(i + 2);
    }
    ndcg5Sum += idcg > 0 ? dcg / idcg : 0;
  }

  const elapsedMs = performance.now() - t0;
  const n = evalItems.length;
  return {
    queryCount: n,
    avgCandidatesPerQuery: Number((totalCandidates / n).toFixed(1)),
    precisionAt1: Number((p1Sum / n).toFixed(3)),
    precisionAt3: Number((p3Sum / n).toFixed(3)),
    recallAt5: Number((r5Sum / n).toFixed(3)),
    recallAt10: Number((r10Sum / n).toFixed(3)),
    mrr: Number((mrrSum / n).toFixed(3)),
    ndcgAt5: Number((ndcg5Sum / n).toFixed(3)),
    avgRankTimeMs: Number((elapsedMs / n).toFixed(3))
  };
}

async function main() {
  const baseItems = RANKING_EVAL_CASES.map((q, i) => ({
    id: `corpus-${i + 1}`,
    query: q.query,
    relevantIds: [q.expectedId],
    slices: RANKING_FIXTURE_SLICES
  }));
  const evalItems = [...baseItems, ...EXTRA_CASES];

  const experiments = [
    { name: "1_current_default (k1=1.5, b=0.75)", opts: {} },
    {
      name: "2_flat_weights (all=1.0)",
      opts: {
        weights: { pageTitleWeight: 1, headingWeight: 1, headingPathWeight: 1, bodyWeight: 1, tableHeaderWeight: 1, codeIdentifierWeight: 1 }
      }
    },
    {
      name: "3_high_heading (heading=5, path=3)",
      opts: {
        weights: { headingWeight: 5, headingPathWeight: 3 }
      }
    },
    {
      name: "4_high_table_header (tableHeader=4)",
      opts: {
        weights: { tableHeaderWeight: 4 }
      }
    },
    { name: "5_k1_1.2_b_0.75", opts: { k1: 1.2, b: 0.75 } },
    { name: "6_k1_1.2_b_0.50", opts: { k1: 1.2, b: 0.5 } },
    { name: "7_k1_2.0_b_0.75", opts: { k1: 2.0, b: 0.75 } },
    { name: "8_k1_1.5_b_0.25", opts: { k1: 1.5, b: 0.25 } }
  ];

  const results = experiments.map((exp) => ({
    experiment: exp.name,
    metrics: computeMetrics(evalItems, (q, s) => rankSlices(q, s, exp.opts))
  }));

  await fs.writeFile(
    OUT_PATH,
    JSON.stringify({ generatedAt: new Date().toISOString(), nodeVersion: process.version, results }, null, 2),
    "utf8"
  );

  for (const r of results) {
    console.log(
      `${r.experiment.padEnd(36)} | P@1=${r.metrics.precisionAt1} P@3=${r.metrics.precisionAt3} R@5=${r.metrics.recallAt5} MRR=${r.metrics.mrr} NDCG@5=${r.metrics.ndcgAt5} (${r.metrics.avgRankTimeMs}ms/q)`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
