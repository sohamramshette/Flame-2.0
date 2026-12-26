import { evaluateCorpus } from "./eval-task-completion.js";
import { rankSlices } from "../src/services/ranker.js";
import { tokenizeText } from "../src/utils/buildSearchDocument.js";
import { TASK_COMPLETION_CORPUS } from "../tests/fixtures/phase12-0/taskCompletionCorpus.js";
import { HELD_OUT_TASK_CORPUS } from "../tests/fixtures/phase12-1/heldOutTaskCorpus.js";

function makeQueryAwareRanker({ coverageWeight = 0, multiFacetWeight = 0 } = {}) {
  return (query, slices, options = {}) => {
    const baseRanked = rankSlices(query, slices, options);
    if (coverageWeight === 0 && multiFacetWeight === 0) return baseRanked;

    const queryTerms = Array.from(new Set(tokenizeText(query || "")));
    if (queryTerms.length === 0) return baseRanked;

    const adjusted = baseRanked.map((entry) => {
      const ownText = `${entry.slice.heading || ""} ${(entry.slice.headingPath || []).join(" ")} ${entry.slice.content || ""}`;
      const ownTokens = new Set(tokenizeText(ownText));
      const matchedOwn = queryTerms.filter((t) => ownTokens.has(t)).length;
      const ownCoverage = matchedOwn / queryTerms.length;

      // Soft coverage & multi-facet bonus (no hard zeroing/gating)
      const coverageBonus = ownCoverage * coverageWeight;
      const multiFacetBonus = matchedOwn >= 2 ? Math.pow(ownCoverage, 1.5) * multiFacetWeight : 0;

      return {
        ...entry,
        score: Number((entry.score + coverageBonus + multiFacetBonus).toFixed(6))
      };
    });

    adjusted.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.originalPosition - b.originalPosition;
    });
    return adjusted;
  };
}

async function runAblations() {
  const variants = [
    { name: "A_phase12_0_baseline", rankSlices: rankSlices },
    { name: "B_query_coverage_soft_1.5", rankSlices: makeQueryAwareRanker({ coverageWeight: 1.5 }) },
    { name: "C_query_coverage_soft_3.0", rankSlices: makeQueryAwareRanker({ coverageWeight: 3.0 }) },
    { name: "D_multi_facet_2.5", rankSlices: makeQueryAwareRanker({ multiFacetWeight: 2.5 }) },
    { name: "E_combined_cov2.0_facet2.0", rankSlices: makeQueryAwareRanker({ coverageWeight: 2.0, multiFacetWeight: 2.0 }) }
  ];

  const report = {};
  for (const v of variants) {
    const dev = await evaluateCorpus(TASK_COMPLETION_CORPUS, { rankSlices: v.rankSlices });
    const heldOut = await evaluateCorpus(HELD_OUT_TASK_CORPUS, { rankSlices: v.rankSlices });
    const combined = await evaluateCorpus([...TASK_COMPLETION_CORPUS, ...HELD_OUT_TASK_CORPUS], { rankSlices: v.rankSlices });
    report[v.name] = { dev, heldOut, combined };
  }
  console.log(JSON.stringify(report, null, 2));
}

await runAblations();
