import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_TRACE_FILE = path.resolve(__dirname, "../../logs/smartslice-traces.jsonl");
const DEFAULT_MAX_BYTES = 5 * 1024 * 1024; // 5 MiB

const SENSITIVE_QUERY_PARAMS = new Set([
  "token",
  "key",
  "api_key",
  "apikey",
  "secret",
  "password",
  "passwd",
  "auth",
  "authorization",
  "session",
  "sid",
  "cookie",
  "sig",
  "signature",
  "access_token",
  "refresh_token",
  "client_secret"
]);

export function isTraceEnabled() {
  return String(process.env.SMARTSLICE_TRACE || "").toLowerCase() === "true";
}

export function getTraceFilePath(overridePath) {
  return path.resolve(overridePath || process.env.SMARTSLICE_TRACE_FILE || DEFAULT_TRACE_FILE);
}

export function getTraceMaxBytes(overrideMax) {
  if (Number.isInteger(overrideMax) && overrideMax > 0) {
    return overrideMax;
  }
  const envVal = Number(process.env.SMARTSLICE_TRACE_MAX_BYTES);
  return Number.isInteger(envVal) && envVal > 0 ? envVal : DEFAULT_MAX_BYTES;
}

export function normalizeQueryForTrace(query) {
  const collapsed = String(query || "").replace(/\s+/g, " ").trim();
  const redacted = collapsed.replace(/https?:\/\/[^\s<>"')]+/gi, (match) => sanitizeUrlForTrace(match) || "[REDACTED_URL]");
  return redacted.slice(0, 300);
}

export function sanitizeUrlForTrace(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl.trim());
    parsed.username = "";
    parsed.password = "";
    parsed.hash = "";
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (SENSITIVE_QUERY_PARAMS.has(key.toLowerCase())) {
        parsed.searchParams.set(key, "[REDACTED]");
      }
    }
    return parsed.href;
  } catch {
    return "[INVALID_URL]";
  }
}

export function extractDomainForTrace(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    return null;
  }
  try {
    return new URL(rawUrl.trim()).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function rotateIfNeeded(filePath, incomingBytes, maxBytes) {
  try {
    const stat = fs.statSync(filePath);
    if (stat.size + incomingBytes > maxBytes) {
      const backupPath = `${filePath}.1`;
      if (fs.existsSync(backupPath)) {
        fs.unlinkSync(backupPath);
      }
      fs.renameSync(filePath, backupPath);
    }
  } catch (err) {
    if (err?.code !== "ENOENT") {
      throw err;
    }
  }
}

/**
 * Appends a single JSONL trace record when SMARTSLICE_TRACE=true (or options.force=true).
 * Rotates the trace file when it exceeds SMARTSLICE_TRACE_MAX_BYTES.
 */
export function writeTrace(record, options = {}) {
  if (!options.force && !isTraceEnabled()) {
    return null;
  }

  const entry = {
    traceId: record.traceId || randomUUID(),
    timestamp: new Date().toISOString(),
    ...record
  };

  try {
    const filePath = getTraceFilePath(options.traceFile);
    const maxBytes = getTraceMaxBytes(options.maxBytes);
    const line = `${JSON.stringify(entry)}\n`;
    const lineBytes = Buffer.byteLength(line, "utf8");

    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    rotateIfNeeded(filePath, lineBytes, maxBytes);
    fs.appendFileSync(filePath, line, "utf8");
    return entry;
  } catch {
    // Tracing must never crash or degrade benchmark endpoints.
    return null;
  }
}
