import test from "node:test";
import assert from "node:assert/strict";
import { rankSlices } from "../src/services/ranker.js";
import { aggregateIntentCorpus } from "./fixtures/aggregate-intent-corpus.js";
import { RANKING_FIXTURE_SLICES, RANKING_EVAL_CASES } from "./fixtures/rankingCorpus.js";

test("rankSlices ranks Configuration above Introduction for network timeout query", () => {
  const originalCopy = JSON.stringify(RANKING_FIXTURE_SLICES);
  const rankedA = rankSlices(
    "Which configuration option controls the network timeout?",
    RANKING_FIXTURE_SLICES
  );
  const rankedB = rankSlices(
    "Which configuration option controls the network timeout?",
    RANKING_FIXTURE_SLICES
  );

  assert.equal(JSON.stringify(RANKING_FIXTURE_SLICES), originalCopy);
  assert.deepEqual(rankedA, rankedB);
  assert.equal(rankedA[0].slice.sliceId, "slice-doc-config");
  assert.ok(rankedA[0].score > 0);
  assert.ok(rankedA[0].matchedTerms.includes("configuration"));
  assert.ok(rankedA[0].matchedTerms.includes("timeout"));
});

test("rankSlices handles technical identifiers, versions, dates, case insensitivity, and Unicode", () => {
  const cve = rankSlices("cve-2025-12345", RANKING_FIXTURE_SLICES);
  assert.equal(cve[0].slice.sliceId, "slice-release-v241");

  const version = rankSlices("V2.4.1", RANKING_FIXTURE_SLICES);
  assert.equal(version[0].slice.sliceId, "slice-release-v241");

  const date = rankSlices("2025-02-14", RANKING_FIXTURE_SLICES);
  assert.equal(date[0].slice.sliceId, "slice-release-v241");

  const unicode = rankSlices("Zürich café", RANKING_FIXTURE_SLICES);
  assert.equal(unicode[0].slice.sliceId, "slice-i18n-cafe");
});

test("rankSlices handles empty queries, empty slices, no-match queries, and deterministic ties", () => {
  assert.deepEqual(rankSlices("anything", []), []);

  const emptyQuery = rankSlices("   ", RANKING_FIXTURE_SLICES);
  assert.equal(emptyQuery.length, RANKING_FIXTURE_SLICES.length);
  assert.deepEqual(
    emptyQuery.map((r) => r.originalPosition),
    RANKING_FIXTURE_SLICES.map((_, idx) => idx)
  );
  assert.equal(emptyQuery[0].score, 0);

  const noMatch = rankSlices("quantum entanglement astrophysics", RANKING_FIXTURE_SLICES);
  assert.ok(noMatch.every((r) => r.score === 0));
  assert.deepEqual(
    noMatch.map((r) => r.originalPosition),
    RANKING_FIXTURE_SLICES.map((_, idx) => idx)
  );
});

test("internal ranking evaluation achieves high Top-1, Top-3, and MRR on 18 benchmark-style queries", () => {
  let top1 = 0;
  let top3 = 0;
  let rrSum = 0;
  const failures = [];

  for (const example of RANKING_EVAL_CASES) {
    const ranked = rankSlices(example.query, RANKING_FIXTURE_SLICES);
    const rankIndex = ranked.findIndex((r) => r.slice.sliceId === example.expectedId);
    if (rankIndex === 0) top1 += 1;
    if (rankIndex >= 0 && rankIndex < 3) top3 += 1;
    if (rankIndex >= 0) {
      rrSum += 1 / (rankIndex + 1);
    } else {
      failures.push(example.query);
    }
  }

  const top1Acc = top1 / RANKING_EVAL_CASES.length;
  const top3Acc = top3 / RANKING_EVAL_CASES.length;
  const mrr = rrSum / RANKING_EVAL_CASES.length;

  assert.equal(failures.length, 0);
  assert.ok(top1Acc >= 0.85, `Expected Top-1 >= 0.85, got ${top1Acc}`);
  assert.ok(top3Acc >= 0.95, `Expected Top-3 >= 0.95, got ${top3Acc}`);
  assert.ok(mrr >= 0.9, `Expected MRR >= 0.9, got ${mrr}`);
});

test("aggregate intent preserves an exact-entity category over a generic summary heading", () => {
  const example = aggregateIntentCorpus.find(
    (item) => item.id === "northstar-total-category-evidence"
  );
  const ranked = rankSlices(example.query, example.slices, { pageTitle: example.pageTitle });
  assert.equal(ranked[0].slice.sliceId, "revenue-northstar-division-2024");
});

test("aggregate-intent ranking leaves non-aggregate category queries on their relevant slice", () => {
  const example = aggregateIntentCorpus.find(
    (item) => item.id === "northstar-division-no-total"
  );
  const ranked = rankSlices(example.query, example.slices, { pageTitle: example.pageTitle });
  assert.equal(ranked[0].slice.sliceId, "revenue-northstar-division-2024");
});
