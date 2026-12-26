import { randomUUID } from "node:crypto";

const ALLOWED_STATUS_CATEGORIES = new Set([
  "1xx",
  "2xx",
  "3xx",
  "4xx",
  "5xx",
  "not_applicable",
  "not_attempted",
  "unknown"
]);

const SAFE_FIELDS = new Set([
  "requestId",
  "queryLength",
  "provider",
  "resultCount",
  "httpStatusCategory",
  "errorCategory",
  "elapsedMs",
  "sourceRejectionReasons"
]);

export function createRequestId() {
  return randomUUID();
}

export function emitDiagnostic(event, fields = {}) {
  if (String(process.env.SMARTSLICE_DIAGNOSTICS || "").toLowerCase() !== "true") {
    return;
  }

  const record = { event: String(event).slice(0, 48) };
  for (const [key, value] of Object.entries(fields)) {
    if (!SAFE_FIELDS.has(key)) continue;

    if (key === "requestId" || key === "provider" || key === "errorCategory") {
      if (typeof value === "string") {
        record[key] = value.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
      }
    } else if (key === "httpStatusCategory") {
      if (ALLOWED_STATUS_CATEGORIES.has(value)) record[key] = value;
    } else if (key === "sourceRejectionReasons") {
      if (!value || typeof value !== "object" || Array.isArray(value)) continue;
      record[key] = Object.fromEntries(
        Object.entries(value)
          .filter(([reason, count]) =>
            /^[a-z][a-z0-9_]{0,31}$/.test(reason) &&
            Number.isSafeInteger(count) &&
            count >= 0
          )
          .slice(0, 12)
      );
    } else if (Number.isSafeInteger(value) && value >= 0) {
      record[key] = value;
    }
  }

  console.info(JSON.stringify(record));
}
