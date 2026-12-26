import { processPage } from "../services/pagePipeline.js";
import { rankSlices } from "../services/ranker.js";
import { countTokens } from "../services/tokenizer.js";
import { validateInspectRequest } from "../utils/validateContract.js";
import { truncateUtf8Safe } from "../utils/truncateUtf8.js";
import { createRequestId } from "../utils/diagnostics.js";
import {
  isTraceEnabled,
  normalizeQueryForTrace,
  sanitizeUrlForTrace,
  writeTrace
} from "../utils/traceLogger.js";

const MAX_OUTLINE_SLICES = 200;
const MAX_INSPECT_RESPONSE_BYTES = 65536;
const MAX_OPEN_CONTENT_BYTES = 200000;

function toContractWarnings(rawWarnings = []) {
  return rawWarnings
    .filter((w) => typeof w === "string" && w.trim().length > 0)
    .map((detail) => ({
      code: "other",
      detail: detail.slice(0, 300)
    }));
}

function fitOutlineWithinByteLimit(outline, warnings) {
  const fitted = [...outline];
  let truncatedForSize = false;

  while (
    fitted.length > 1 &&
    Buffer.byteLength(JSON.stringify({ outline: fitted, warnings }), "utf8") > MAX_INSPECT_RESPONSE_BYTES
  ) {
    fitted.pop();
    truncatedForSize = true;
  }

  if (truncatedForSize) {
    warnings.push({
      code: "partial",
      detail: "Outline was truncated to fit within the 64 KiB /inspect response limit."
    });
    while (
      fitted.length > 1 &&
      Buffer.byteLength(JSON.stringify({ outline: fitted, warnings }), "utf8") > MAX_INSPECT_RESPONSE_BYTES
    ) {
      fitted.pop();
    }
  }

  return fitted;
}

export function createInspectController({
  processPageFn = processPage,
  traceWriter = writeTrace,
  traceEnabledFn = isTraceEnabled
} = {}) {
  return async function handleInspect(req, res, next) {
    const startedAt = performance.now();
    const requestId = createRequestId();
    const tracing = traceEnabledFn();
    let pipelineMeta = null;
    let validated = null;

    try {
      validated = validateInspectRequest(req.body);
      const { url, query, account } = validated;
      const result = await processPageFn(url, {
        ...(account ? { account } : {}),
        diagnostics: {
          requestId,
          ...(tracing ? { onTrace: (meta) => { pipelineMeta = meta; } } : {})
        }
      });

      const warnings = toContractWarnings(result.warnings);
      const ranked = rankSlices(query, result.slices, { pageTitle: result.title });
      let orderedEntries = ranked;

      if (orderedEntries.length > MAX_OUTLINE_SLICES) {
        orderedEntries = orderedEntries.slice(0, MAX_OUTLINE_SLICES);
        warnings.push({
          code: "partial",
          detail: `Outline capped at ${MAX_OUTLINE_SLICES} slices.`
        });
      }

      const rawOutline = orderedEntries.map(({ slice }) => {
        const boundedContent = truncateUtf8Safe(slice.content || "", MAX_OPEN_CONTENT_BYTES).text;
        return {
          slice_id: slice.sliceId,
          kind: slice.type === "table" ? "table" : "section",
          title: String(slice.heading || result.title || "Section").slice(0, 200),
          tokens: countTokens(boundedContent)
        };
      });

      const outline = fitOutlineWithinByteLimit(rawOutline, warnings);

      if (tracing) {
        traceWriter({
          traceId: requestId,
          endpoint: "/inspect",
          query: normalizeQueryForTrace(query),
          sourceUrl: sanitizeUrlForTrace(url),
          fetchStatus: pipelineMeta?.fetchStatus ?? null,
          fetchDurationMs: pipelineMeta?.fetchDurationMs ?? null,
          extractionMethod: pipelineMeta?.extractionMethod || result.extractionMethod || null,
          blockCount: pipelineMeta?.blockCount ?? null,
          sliceCount: result.slices.length,
          cacheStatus: pipelineMeta?.cacheStatus || "unknown",
          rankedSliceIds: outline.map((s) => s.slice_id),
          sliceKinds: outline.map((s) => s.kind),
          sliceTokenCounts: outline.map((s) => s.tokens),
          rankingScores: orderedEntries.slice(0, outline.length).map((e) => Number(e.score.toFixed(4))),
          warnings: warnings.map((w) => w.code),
          durationMs: Math.round(performance.now() - startedAt),
          errorCategory: null
        });
      }

      res.status(200).json({
        outline,
        warnings
      });
    } catch (err) {
      if (tracing) {
        traceWriter({
          traceId: requestId,
          endpoint: "/inspect",
          query: validated ? normalizeQueryForTrace(validated.query) : null,
          sourceUrl: validated ? sanitizeUrlForTrace(validated.url) : null,
          fetchStatus: pipelineMeta?.fetchStatus ?? err?.upstreamStatus ?? null,
          fetchDurationMs: pipelineMeta?.fetchDurationMs ?? null,
          extractionMethod: pipelineMeta?.extractionMethod ?? null,
          blockCount: pipelineMeta?.blockCount ?? 0,
          sliceCount: 0,
          cacheStatus: pipelineMeta?.cacheStatus || "error",
          rankedSliceIds: [],
          sliceKinds: [],
          sliceTokenCounts: [],
          rankingScores: [],
          warnings: [],
          durationMs: Math.round(performance.now() - startedAt),
          errorCategory: pipelineMeta?.errorCategory || err?.code || "internal"
        });
      }
      next(err);
    }
  };
}

export const handleInspect = createInspectController();
