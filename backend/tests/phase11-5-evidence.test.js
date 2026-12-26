import test from "node:test";
import assert from "node:assert/strict";
import { evaluateEvidenceCoverage } from "../scripts/eval-evidence-coverage.js";
import { runSoftPenaltyAblation } from "../scripts/eval-soft-penalty.js";

test("evidence coverage evaluation passes positive Recall@3/5 with restored Phase 11.4 BM25", () => {
  const report = evaluateEvidenceCoverage();
  assert.equal(report.positiveCount, 8);
  assert.equal(report.negativeCount, 1);
  assert.equal(report.overallRecall1, 0.75);
  assert.equal(report.overallRecall3, 1.0);
  assert.equal(report.overallRecall5, 1.0);
  assert.equal(report.byCategory.numerical.recall1, 1);
  assert.equal(report.byCategory.table.recall1, 1);
  assert.equal(report.byCategory.quotation.recall1, 1);
  assert.equal(report.byCategory.entity.recall1, 1);
});

test("soft-penalty ablation confirms Phase 11.4 BM25 outperforms hard gating on 30-case independent corpus", () => {
  const ablation = runSoftPenaltyAblation();
  assert.equal(ablation.factor_1_0_original_bm25.independent_30.r1, 0.7308);
  assert.equal(ablation.factor_0_0_hard_gating.independent_30.r1, 0.6923);
  assert.ok(
    ablation.factor_1_0_original_bm25.independent_30.irrelevantTokens <
      ablation.factor_0_0_hard_gating.independent_30.irrelevantTokens
  );
});
