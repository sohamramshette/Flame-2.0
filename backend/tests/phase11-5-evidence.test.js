import test from "node:test";
import assert from "node:assert/strict";
import { evaluateEvidenceCoverage } from "../scripts/eval-evidence-coverage.js";
import { runRankerAblation } from "../scripts/ablate-ranker.js";
import { rankSlices } from "../src/services/ranker.js";

test("evidence coverage evaluation passes positive Recall@3/5 and negative control rejection", () => {
  const report = evaluateEvidenceCoverage();
  assert.equal(report.positiveCount, 8);
  assert.equal(report.negativeCount, 1);
  assert.equal(report.overallRecall1, 0.75);
  assert.equal(report.overallRecall3, 1.0);
  assert.equal(report.overallRecall5, 1.0);
  assert.equal(report.negativeControlRejection, 1.0);
  assert.equal(report.byCategory.numerical.recall1, 1);
  assert.equal(report.byCategory.table.recall1, 1);
  assert.equal(report.byCategory.quotation.recall1, 1);
  assert.equal(report.byCategory.entity.recall1, 1);
});

test("4-way ranker ablation confirms own-content gating improves negative-control rejection without regressions", () => {
  const ablation = runRankerAblation();
  assert.equal(ablation.A_phase11_4_baseline.negativeControlRejection, 0);
  assert.equal(ablation.B_own_gating_only.negativeControlRejection, 1);
  assert.equal(ablation.D_combined_phase11_5.negativeControlRejection, 1);
  assert.equal(ablation.D_combined_phase11_5.recall3, 1);
});

test("rankSlices does not assign positive score when only pageTitle matches", () => {
  const slices = [
    { heading: "Company Profile", headingPath: [], content: "Builds developer tools.", position: 1 }
  ];
  const ranked = rankSlices("QuantumDyne FY2024 net income", slices, { pageTitle: "About QuantumDyne" });
  assert.equal(ranked[0].score, 0);
});
