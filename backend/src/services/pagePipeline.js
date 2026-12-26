import { fetchPage } from "./fetchPage.js";
import { resolveAccountCookie } from "./accountAuth.js";
import { parsePage } from "./parser.js";
import { extractContent } from "./extractContent.js";
import { extractPdfContent } from "./extractPdf.js";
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
  const hasAccountAuth = Boolean(
    (options.account?.cookie && options.account.cookie.trim()) ||
    (options.account?.login_url && options.account?.username && options.account?.password)
  );
  const cache = (options.bypassCache || hasAccountAuth) ? null : (deps.cache || defaultPageCache);
  let cacheHit = Boolean(cache);
  let fetchStatus = null;
  let fetchDurationMs = null;
  let blockCount = null;

  const runPipeline = async () => {
    cacheHit = false;
    const fetchDeps = {
      ...(options.fetchDeps || {}),
      diagnostics: options.diagnostics ?? options.fetchDeps?.diagnostics
    };
    const fetchStartedAt = performance.now();
    const allowPdf = process.env.SMARTSLICE_ENABLE_PDF === "true";
    const cookieHeader = hasAccountAuth
      ? await (deps.resolveAccountCookie || resolveAccountCookie)(options.account, url, fetchDeps)
      : undefined;
    const fetched = await fetchFn(
      url,
      { ...(options.fetchConfig || {}), allowPdf, ...(cookieHeader ? { cookieHeader } : {}) },
      fetchDeps
    );
    fetchDurationMs = Math.round(performance.now() - fetchStartedAt);
    fetchStatus = fetched.statusCode ?? null;

    let extracted;
    if (fetched.contentType === "application/pdf" || Buffer.isBuffer(fetched.pdfBuffer)) {
      extracted = await extractPdfContent(fetched.pdfBuffer, fetched.finalUrl || url, options.pdfOptions);
    } else {
      const parsed = parsePage(fetched.html, fetched.finalUrl);
      extracted = extractContent(parsed);
    }
    blockCount = Array.isArray(extracted.blocks) ? extracted.blocks.length : 0;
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
    if (typeof options.diagnostics?.onTrace === "function") {
      options.diagnostics.onTrace({
        cacheStatus: cacheHit ? "hit" : "miss",
        fetchStatus,
        fetchDurationMs,
        extractionMethod: result.extractionMethod,
        blockCount,
        sliceCount: result.slices.length
      });
    }
    return result;
  } catch (err) {
    const errorCategory = typeof err?.code === "string" ? err.code.toLowerCase() : "pipeline_error";
    emitDiagnostic("page.pipeline", {
      requestId: options.diagnostics?.requestId,
      provider: "extractor",
      resultCount: 0,
      httpStatusCategory: "not_applicable",
      errorCategory,
      elapsedMs: Math.round(performance.now() - startedAt)
    });
    if (typeof options.diagnostics?.onTrace === "function") {
      options.diagnostics.onTrace({
        cacheStatus: "error",
        fetchStatus: err?.upstreamStatus ?? null,
        fetchDurationMs,
        extractionMethod: null,
        blockCount: 0,
        sliceCount: 0,
        errorCategory
      });
    }
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError("Failed to process webpage content.", 500, "PIPELINE_ERROR");
  }
}
