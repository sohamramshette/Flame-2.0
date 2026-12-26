import { processPage } from "../services/pagePipeline.js";
import { rankSlices } from "../services/ranker.js";
import { countTokens } from "../services/tokenizer.js";
import { validateInspectRequest } from "../utils/validateContract.js";
import { truncateUtf8Safe } from "../utils/truncateUtf8.js";
import { createRequestId } from "../utils/diagnostics.js";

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

export function createInspectController({ processPageFn = processPage } = {}) {
  return async function handleInspect(req, res, next) {
    try {
      const { url, query } = validateInspectRequest(req.body);
      const result = await processPageFn(url, {
        diagnostics: { requestId: createRequestId() }
      });

      const warnings = toContractWarnings(result.warnings);
      const ranked = rankSlices(query, result.slices, { pageTitle: result.title });
      let orderedSlices = ranked.map((entry) => entry.slice);

      if (orderedSlices.length > MAX_OUTLINE_SLICES) {
        orderedSlices = orderedSlices.slice(0, MAX_OUTLINE_SLICES);
        warnings.push({
          code: "partial",
          detail: `Outline capped at ${MAX_OUTLINE_SLICES} slices.`
        });
      }

      const rawOutline = orderedSlices.map((slice) => {
        const boundedContent = truncateUtf8Safe(slice.content || "", MAX_OPEN_CONTENT_BYTES).text;
        return {
          slice_id: slice.sliceId,
          kind: slice.type === "table" ? "table" : "section",
          title: String(slice.heading || result.title || "Section").slice(0, 200),
          tokens: countTokens(boundedContent)
        };
      });

      const outline = fitOutlineWithinByteLimit(rawOutline, warnings);

      res.status(200).json({
        outline,
        warnings
      });
    } catch (err) {
      next(err);
    }
  };
}

export const handleInspect = createInspectController();
