export const FAILURE_CATEGORIES = [
  "discovery_failure",
  "source_access_failure",
  "extraction_failure",
  "ranking_failure",
  "slice_selection_failure",
  "table_integrity_failure",
  "token_budget_failure",
  "source_selection_failure",
  "unknown"
];

/**
 * Classifies a task-level benchmark failure using actual trace evidence.
 * Never guesses root cause from a benchmark label (e.g. missing_fact) alone.
 */
export function classifyBenchmarkFailure(taskRecord = {}, traces = []) {
  const label = String(taskRecord.outcome || taskRecord.label || "").toLowerCase();
  const taskTraces = Array.isArray(traces) ? traces : [];

  if (taskTraces.length === 0) {
    return {
      category: "unknown",
      confidence: "insufficient_evidence",
      reason: `No request traces available for outcome "${label || "unlabeled"}"; cannot determine root cause without trace evidence.`
    };
  }

  const findTraces = taskTraces.filter((t) => t.endpoint === "/find");
  const inspectTraces = taskTraces.filter((t) => t.endpoint === "/inspect");
  const openTraces = taskTraces.filter((t) => t.endpoint === "/open");

  const latestFind = findTraces.at(-1);
  if (latestFind) {
    if (latestFind.errorCategory || (Array.isArray(latestFind.selectedUrls) && latestFind.selectedUrls.length === 0)) {
      return {
        category: "discovery_failure",
        confidence: "high",
        reason: latestFind.errorCategory
          ? `/find failed with errorCategory=${latestFind.errorCategory}.`
          : "/find returned 0 selected URLs."
      };
    }
  }

  const failedInspect = inspectTraces.find((t) => t.errorCategory && t.errorCategory !== "NO_READABLE_CONTENT");
  if (failedInspect) {
    return {
      category: "source_access_failure",
      confidence: "high",
      reason: `/inspect failed during fetch/access (${failedInspect.errorCategory}, status=${failedInspect.fetchStatus || "unknown"}).`
    };
  }

  const emptyInspect = inspectTraces.find(
    (t) => t.errorCategory === "NO_READABLE_CONTENT" || t.sliceCount === 0
  );
  if (emptyInspect) {
    return {
      category: "extraction_failure",
      confidence: "high",
      reason: "/inspect produced 0 extractable slices or NO_READABLE_CONTENT."
    };
  }

  const missingOpen = openTraces.find((t) => t.sliceFound === false || t.errorCategory === "not_found");
  if (missingOpen) {
    return {
      category: "slice_selection_failure",
      confidence: "high",
      reason: `/open requested missing sliceId=${missingOpen.requestedSliceId || "unknown"}.`
    };
  }

  const truncatedOpen = openTraces.find((t) => t.truncated === true);
  if (truncatedOpen && (label === "wrong_value" || label === "missing_fact")) {
    const isTable = truncatedOpen.sliceKind === "table";
    return {
      category: isTable ? "table_integrity_failure" : "token_budget_failure",
      confidence: "medium",
      reason: `/open response was truncated (sliceKind=${truncatedOpen.sliceKind || "unknown"}).`
    };
  }

  if (label === "too_much_text" && openTraces.length > 0) {
    return {
      category: "token_budget_failure",
      confidence: "medium",
      reason: `Task failed with too_much_text across ${openTraces.length} /open call(s).`
    };
  }

  if (label === "wrong_source" && latestFind && (latestFind.candidateCount || 0) > 1) {
    return {
      category: "source_selection_failure",
      confidence: "medium",
      reason: `/find had ${latestFind.candidateCount} candidates but selected source did not satisfy the task.`
    };
  }

  if (label === "wrong_order" && inspectTraces.length > 0) {
    return {
      category: "ranking_failure",
      confidence: "medium",
      reason: "Benchmark reported wrong_order with completed /inspect trace."
    };
  }

  return {
    category: "unknown",
    confidence: "insufficient_evidence",
    reason: `Trace evidence did not isolate a single failure mechanism for outcome "${label || "unlabeled"}".`
  };
}
