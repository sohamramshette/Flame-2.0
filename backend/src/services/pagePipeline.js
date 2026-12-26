import { fetchPage } from "./fetchPage.js";
import { parsePage } from "./parser.js";
import { extractContent } from "./extractContent.js";
import { segmentContent } from "./segmenter.js";
import { defaultPageCache } from "./pageCache.js";
import { AppError } from "../utils/errors.js";

/**
 * Orchestrates the Phase 3–6 extraction pipeline with in-memory page caching:
 * cache lookup -> fetchPage() -> parsePage() -> extractContent() -> segmentContent()
 */
export async function processPage(url, options = {}, deps = {}) {
  const fetchFn = deps.fetchPage || fetchPage;
  const cache = options.bypassCache ? null : (deps.cache || defaultPageCache);

  const runPipeline = async () => {
    const fetched = await fetchFn(url, options.fetchConfig, options.fetchDeps);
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
    if (!cache) {
      return await runPipeline();
    }
    return await cache.getOrLoad(url, runPipeline);
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError("Failed to process webpage content.", 500, "PIPELINE_ERROR");
  }
}
