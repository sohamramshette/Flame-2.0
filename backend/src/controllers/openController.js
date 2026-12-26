import { processPage } from "../services/pagePipeline.js";
import { validateOpenRequest } from "../utils/validateContract.js";
import { AppError } from "../utils/errors.js";
import { truncateUtf8Safe } from "../utils/truncateUtf8.js";
import { countTokens } from "../services/tokenizer.js";
import { createRequestId } from "../utils/diagnostics.js";
import {
  isTraceEnabled,
  sanitizeUrlForTrace,
  writeTrace
} from "../utils/traceLogger.js";

const MAX_OPEN_RESPONSE_BYTES = 262144;
const MAX_OPEN_CONTENT_BYTES = 200000;

function toContractWarnings(rawWarnings = []) {
  return rawWarnings
    .filter((w) => typeof w === "string" && w.trim().length > 0)
    .map((detail) => ({
      code: "other",
      detail: detail.slice(0, 300)
    }));
}

export function createOpenController({
  processPageFn = processPage,
  traceWriter = writeTrace,
  traceEnabledFn = isTraceEnabled
} = {}) {
  return async function handleOpen(req, res, next) {
    const startedAt = performance.now();
    const requestId = createRequestId();
    const tracing = traceEnabledFn();
    let validated = null;

    try {
      validated = validateOpenRequest(req.body);
      const { url, slice_id, account } = validated;
      const result = await processPageFn(url, {
        ...(account ? { account } : {}),
        diagnostics: { requestId }
      });

      const slice = result.slices.find((s) => s.sliceId === slice_id);
      if (!slice) {
        throw new AppError("No such slice.", 404, "not_found");
      }

      const warnings = toContractWarnings(result.warnings);
      const initial = truncateUtf8Safe(slice.content || "", MAX_OPEN_CONTENT_BYTES);
      let content = initial.text;
      let truncated = Boolean(slice.truncated || initial.truncated);

      if (truncated) {
        warnings.push({
          code: "partial",
          detail: "Slice content exceeded the 256 KiB /open response limit and was truncated."
        });
      }

      const payload = {
        slice_id: slice.sliceId,
        kind: slice.type === "table" ? "table" : "section",
        content,
        date: null,
        warnings
      };

      const serializedBytes = Buffer.byteLength(JSON.stringify(payload), "utf8");
      if (serializedBytes > MAX_OPEN_RESPONSE_BYTES) {
        const excess = serializedBytes - MAX_OPEN_RESPONSE_BYTES + 512;
        const allowedContentBytes = Math.max(0, Buffer.byteLength(content, "utf8") - excess);
        payload.content = truncateUtf8Safe(content, allowedContentBytes).text;
        truncated = true;
      }

      if (tracing) {
        traceWriter({
          traceId: requestId,
          endpoint: "/open",
          sourceUrl: sanitizeUrlForTrace(url),
          requestedSliceId: slice_id,
          sliceFound: true,
          sliceKind: payload.kind,
          contentLength: payload.content.length,
          tokenCount: countTokens(payload.content),
          truncated,
          warningCodes: warnings.map((w) => w.code),
          durationMs: Math.round(performance.now() - startedAt),
          errorCategory: null
        });
      }

      res.status(200).json(payload);
    } catch (err) {
      if (tracing) {
        traceWriter({
          traceId: requestId,
          endpoint: "/open",
          sourceUrl: validated ? sanitizeUrlForTrace(validated.url) : null,
          requestedSliceId: validated?.slice_id ?? null,
          sliceFound: err?.code === "not_found" ? false : null,
          sliceKind: null,
          contentLength: 0,
          tokenCount: 0,
          truncated: false,
          warningCodes: [],
          durationMs: Math.round(performance.now() - startedAt),
          errorCategory: err?.code || "internal"
        });
      }
      next(err);
    }
  };
}

export const handleOpen = createOpenController();
