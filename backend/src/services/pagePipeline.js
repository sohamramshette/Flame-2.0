import { fetchPage } from "./fetchPage.js";
import { parsePage } from "./parser.js";
import { extractContent } from "./extractContent.js";
import { segmentContent } from "./segmenter.js";
import { defaultPageCache } from "./pageCache.js";
import { AppError } from "../utils/errors.js";
import { emitDiagnostic } from "../utils/diagnostics.js";

/**
 * Orchestrates the Phase 3–6 extraction pipeline with in-memory page caching:
 * cache lookup -> fetchPage() -> parsePage() -> extractContent() -> segmentContent()
 */
export async function processPage(url, options = {}, deps = {}) {
  const startedAt = performance.now();
  const fetchFn = deps.fetchPage || fetchPage;
  const cache = options.bypassCache ? null : (deps.cache || defaultPageCache);

  const runPipeline = async () => {
    const fetchDeps = {
      ...(options.fetchDeps || {}),
      diagnostics: options.diagnostics ?? options.fetchDeps?.diagnostics
    };
    const fetched = await fetchFn(url, options.fetchConfig, fetchDeps);
    const parsed = parsePage(fetched.html, fetched.finalUrl);
    const extracted = extractContent(parsed);
    const slices = segmentContent(extracted, options.segmentOptions);

    return {
      requestedUrl: fetched.requestedUrl,
      finalUrl: extracted.finalUrl,
      title: extracted.title,
      fetchedAt: fetched.fetchedAt,
      extractionMethod: extracted.extractionMethod,
      slices,
      warnings: extracted.warnings || []
    };
  };

  try {
    const result = !cache
      ? await runPipeline()
      : await cache.getOrLoad(url, runPipeline);
    emitDiagnostic("page.pipeline", {
      requestId: options.diagnostics?.requestId,
      provider: "extractor",
      resultCount: result.slices.length,
      httpStatusCategory: "not_applicable",
      errorCategory: "none",
      elapsedMs: Math.round(performance.now() - startedAt)
    });
    return result;
  } catch (err) {
    emitDiagnostic("page.pipeline", {
      requestId: options.diagnostics?.requestId,
      provider: "extractor",
      resultCount: 0,
      httpStatusCategory: "not_applicable",
      errorCategory: typeof err?.code === "string" ? err.code.toLowerCase() : "pipeline_error",
      elapsedMs: Math.round(performance.now() - startedAt)
    });
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError("Failed to process webpage content.", 500, "PIPELINE_ERROR");
  }
}
