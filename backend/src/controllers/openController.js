import { processPage } from "../services/pagePipeline.js";
import { validateOpenRequest } from "../utils/validateContract.js";
import { AppError } from "../utils/errors.js";
import { truncateUtf8Safe } from "../utils/truncateUtf8.js";
import { createRequestId } from "../utils/diagnostics.js";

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

export function createOpenController({ processPageFn = processPage } = {}) {
  return async function handleOpen(req, res, next) {
    try {
      const { url, slice_id } = validateOpenRequest(req.body);
      const result = await processPageFn(url, {
        diagnostics: { requestId: createRequestId() }
      });

      const slice = result.slices.find((s) => s.sliceId === slice_id);
      if (!slice) {
        throw new AppError("No such slice.", 404, "not_found");
      }

      const warnings = toContractWarnings(result.warnings);
      const initial = truncateUtf8Safe(slice.content || "", MAX_OPEN_CONTENT_BYTES);
      let content = initial.text;

      if (slice.truncated || initial.truncated) {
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
      }

      res.status(200).json(payload);
    } catch (err) {
      next(err);
    }
  };
}

export const handleOpen = createOpenController();
