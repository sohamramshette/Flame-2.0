import { aggregateIntentCorpus } from "../tests/fixtures/aggregate-intent-corpus.js";
import { rankSlices } from "../src/services/ranker.js";
import { countTokens } from "../src/services/tokenizer.js";
import { tokenizeText } from "../src/utils/buildSearchDocument.js";

const AGGREGATE_TERMS = new Set([
  "total",
  "overall",
  "aggregate",
  "combined",
  "annual",
  "yearly",
  "summary"
]);
const SUMMARY_CUES = new Set([
  "total",
  "overall",
  "aggregate",
  "combined",
  "annual",
  "yearly",
  "summary",
  "grand"
]);
const VARIANTS = [
  "baseline",
  "heading",
  "ungated_heading",
  "aggregate_intent",
  "exact_heading",
  "combined"
];
const FEATURE_WEIGHTS = { heading: 1.3, aggregateIntent: 0.6, exactHeading: 0.4 };

function getCaptionText(slice) {
  return (slice.blocks || [])
    .filter((block) => block?.type === "table")
    .map((block) => [block.caption, ...(block.headers || [])].filter(Boolean).join(" "))
    .join(" ");
}

function getHeadingAndCaptionText(slice) {
  return [
    slice.heading || "",
    ...(Array.isArray(slice.headingPath) ? slice.headingPath : []),
    getCaptionText(slice)
  ].join(" ");
}

function isAggregateQuery(query) {
  return tokenizeText(query).some((term) => AGGREGATE_TERMS.has(term));
}

function hasSummaryHeadingOrCaption(slice) {
  return tokenizeText(getHeadingAndCaptionText(slice)).some((term) => SUMMARY_CUES.has(term));
}

function localAggregateSupport(query, slice) {
  const queryTerms = [...new Set(tokenizeText(query))]
    .filter((term) => !AGGREGATE_TERMS.has(term));
  if (queryTerms.length === 0) return 0;

  const text = [
    slice.heading || "",
    ...(Array.isArray(slice.headingPath) ? slice.headingPath : []),
    getCaptionText(slice),
    slice.content || ""
  ].join(" ");
  const tokens = tokenizeText(text);
  const cuePositions = [];
  for (let index = 0; index < tokens.length; index += 1) {
    if (SUMMARY_CUES.has(tokens[index])) cuePositions.push(index);
  }
  if (cuePositions.length === 0) return 0;

  const supportedTerms = queryTerms.filter((term) => {
    const positions = [];
    for (let index = 0; index < tokens.length; index += 1) {
      if (tokens[index] === term) positions.push(index);
    }
    return positions.some((position) =>
      cuePositions.some((cuePosition) => Math.abs(position - cuePosition) <= 8)
    );
  });
  return supportedTerms.length / queryTerms.length;
}

function exactHeadingMatch(query, slice) {
  const quoted = [...query.matchAll(/"([^"]{2,120})"/g)].map((match) => match[1].toLowerCase());
  const headingText = getHeadingAndCaptionText(slice).toLowerCase();
  return quoted.some((phrase) => headingText.includes(phrase));
}

function candidateScore(entry, query, features) {
  if (entry.variant === "baseline") return entry.score;
  const aggregateQuery = isAggregateQuery(query);
  let bonus = 0;
  if (
    ((features.heading && aggregateQuery) || features.ungatedHeading) &&
    hasSummaryHeadingOrCaption(entry.slice)
  ) {
    bonus += FEATURE_WEIGHTS.heading;
  }
  if (features.aggregateIntent && aggregateQuery) {
    bonus += localAggregateSupport(query, entry.slice) * FEATURE_WEIGHTS.aggregateIntent;
  }
  if (features.exactHeading && aggregateQuery && exactHeadingMatch(query, entry.slice)) {
    bonus += FEATURE_WEIGHTS.exactHeading;
  }
  return entry.score + bonus;
}

function rankForVariant(query, slices, variant, options = {}) {
  const baseline = rankSlices(query, slices, options);
  const features = {
    heading: variant === "heading" || variant === "combined",
    ungatedHeading: variant === "ungated_heading",
    aggregateIntent: variant === "aggregate_intent" || variant === "combined",
    exactHeading: variant === "exact_heading" || variant === "combined"
  };
  return baseline
    .map((entry) => ({
      ...entry,
      score: candidateScore({ ...entry, variant }, query, features)
    }))
    .sort((left, right) =>
      right.score - left.score || left.originalPosition - right.originalPosition
    );
}

function summarizeCase(item, variant) {
  const ranked = rankForVariant(item.query, item.slices, variant, { pageTitle: item.pageTitle });
  const expectedRank = ranked.findIndex((entry) => entry.slice.sliceId === item.expectedSliceId) + 1;
  const selected = ranked[0]?.slice;
  return {
    id: item.id,
    group: item.group,
    expectedRank,
    precisionAt1: Number(expectedRank === 1),
    reciprocalRank: Number((1 / expectedRank).toFixed(4)),
    recallAt5: Number(expectedRank > 0 && expectedRank <= 5),
    selectedSliceId: selected?.sliceId || null,
    selectedTokens: selected ? countTokens(selected.content || "") : 0,
    expectedScore: Number((ranked.find((entry) => entry.slice.sliceId === item.expectedSliceId)?.score || 0).toFixed(4)),
    selectedScore: Number((ranked[0]?.score || 0).toFixed(4)),
    scoreMargin: Number(((ranked[0]?.score || 0) -
      (ranked.find((entry) => entry.slice.sliceId === item.expectedSliceId)?.score || 0)).toFixed(4))
  };
}

function calculateMetrics(rows) {
  const count = rows.length || 1;
  return {
    queryCount: rows.length,
    precisionAt1: Number((rows.reduce((sum, row) => sum + row.precisionAt1, 0) / count).toFixed(4)),
    mrr: Number((rows.reduce((sum, row) => sum + row.reciprocalRank, 0) / count).toFixed(4)),
    recallAt5: Number((rows.reduce((sum, row) => sum + row.recallAt5, 0) / count).toFixed(4)),
    meanExpectedRank: Number((rows.reduce((sum, row) => sum + row.expectedRank, 0) / count).toFixed(4)),
    meanSelectedTokens: Number((rows.reduce((sum, row) => sum + row.selectedTokens, 0) / count).toFixed(2))
  };
}

function compareToBaseline(rows, baselineRows) {
  const comparison = { winIds: [], lossIds: [], tieIds: [] };
  rows.forEach((row, index) => {
    const baselineReciprocalRank = baselineRows[index].reciprocalRank;
    if (row.reciprocalRank > baselineReciprocalRank) comparison.winIds.push(row.id);
    else if (row.reciprocalRank < baselineReciprocalRank) comparison.lossIds.push(row.id);
    else comparison.tieIds.push(row.id);
  });
  return {
    wins: comparison.winIds.length,
    losses: comparison.lossIds.length,
    ties: comparison.tieIds.length,
    ...comparison
  };
}

const rowsByVariant = Object.fromEntries(VARIANTS.map((variant) => [
  variant,
  aggregateIntentCorpus.map((item) => summarizeCase(item, variant))
]));
const results = {};
for (const variant of VARIANTS) {
  const rows = rowsByVariant[variant];
  const baselineRows = rowsByVariant.baseline;
  results[variant] = {
    all: calculateMetrics(rows),
    aggregate: calculateMetrics(rows.filter((row) => row.group === "aggregate")),
    nonAggregate: calculateMetrics(rows.filter((row) => row.group === "non_aggregate")),
    comparisonToBaseline: {
      all: compareToBaseline(rows, baselineRows),
      aggregate: compareToBaseline(
        rows.filter((row) => row.group === "aggregate"),
        baselineRows.filter((row) => row.group === "aggregate")
      ),
      nonAggregate: compareToBaseline(
        rows.filter((row) => row.group === "non_aggregate"),
        baselineRows.filter((row) => row.group === "non_aggregate")
      )
    }
  };
}

console.log(JSON.stringify({
  fixture: "expanded synthetic aggregate-intent competing-slice corpus",
  featureWeights: FEATURE_WEIGHTS,
  results,
  pairedQueries: aggregateIntentCorpus.map((item) => ({
    id: item.id,
    group: item.group,
    variants: Object.fromEntries(VARIANTS.map((variant) => {
      const row = rowsByVariant[variant].find((result) => result.id === item.id);
      return [variant, {
        expectedRank: row.expectedRank,
        reciprocalRank: row.reciprocalRank,
        selectedSliceId: row.selectedSliceId,
        selectedTokens: row.selectedTokens,
        scoreMargin: row.scoreMargin
      }];
    }))
  }))
}, null, 2));
