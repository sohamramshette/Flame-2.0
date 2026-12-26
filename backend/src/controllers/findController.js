import { validateFindRequest } from "../utils/validateContract.js";
import { discoverSources } from "../services/discoveryService.js";
import { createRequestId } from "../utils/diagnostics.js";
import {
  isTraceEnabled,
  normalizeQueryForTrace,
  sanitizeUrlForTrace,
  writeTrace
} from "../utils/traceLogger.js";

export function createFindController({
  discoverSourcesFn = discoverSources,
  traceWriter = writeTrace,
  traceEnabledFn = isTraceEnabled
} = {}) {
  return async function handleFind(req, res, next) {
    const startedAt = performance.now();
    const requestId = createRequestId();
    const tracing = traceEnabledFn();
    let traceMeta = null;
    let validated = null;

    try {
      validated = validateFindRequest(req.body);
      const results = await discoverSourcesFn(validated, {
        diagnostics: {
          requestId,
          queryLength: validated.query.length,
          ...(tracing ? { onTrace: (meta) => { traceMeta = meta; } } : {})
        }
      });

      if (tracing) {
        traceWriter({
          traceId: requestId,
          endpoint: "/find",
          normalizedQuery: normalizeQueryForTrace(validated.query),
          role: validated.role ?? null,
          freshness: validated.freshness ?? null,
          provider: traceMeta?.provider || "unknown",
          candidateCount: traceMeta?.candidateCount ?? results.length,
          selectedUrls: (traceMeta?.selectedUrls || results.map((r) => r.url)).map(sanitizeUrlForTrace),
          rankingPositions: (traceMeta?.rankingPositions || results.map((r, i) => ({ url: r.url, position: i + 1 })))
            .map((p) => ({ url: sanitizeUrlForTrace(p.url), position: p.position })),
          rejectionReasons: traceMeta?.rejectionReasons || {},
          durationMs: Math.round(performance.now() - startedAt),
          errorCategory: traceMeta?.errorCategory || null
        });
      }

      res.status(200).json({
        results
      });
    } catch (err) {
      if (tracing) {
        traceWriter({
          traceId: requestId,
          endpoint: "/find",
          normalizedQuery: validated ? normalizeQueryForTrace(validated.query) : null,
          role: validated?.role ?? null,
          freshness: validated?.freshness ?? null,
          provider: traceMeta?.provider || "unknown",
          candidateCount: traceMeta?.candidateCount ?? 0,
          selectedUrls: [],
          rankingPositions: [],
          rejectionReasons: traceMeta?.rejectionReasons || {},
          durationMs: Math.round(performance.now() - startedAt),
          errorCategory: traceMeta?.errorCategory || err?.code || "internal"
        });
      }
      next(err);
    }
  };
}

export const handleFind = createFindController();
