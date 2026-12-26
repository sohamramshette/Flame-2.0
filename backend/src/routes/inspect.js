import { Router } from "express";
import { z } from "zod";
import { fetchHtml } from "../services/fetcher.js";
import { parsePage } from "../services/parser.js";
import { segmentContent } from "../services/segmenter.js";
import { rankDocuments } from "../services/ranker.js";
import { countTokens } from "../services/tokenizer.js";
import { setPage } from "../services/cache.js";

const requestSchema = z.object({
  url: z.string().url(),
  query: z.string().trim().min(1).max(1000)
});

const router = Router();

router.post("/", async (req, res) => {
  const input = requestSchema.parse(req.body);
  const requestedUrl = new URL(input.url).href;
  const { html, finalUrl } = await fetchHtml(requestedUrl);
  const parsed = parsePage(html, finalUrl);
  const slices = segmentContent(parsed.contentHtml, parsed.title);
  const rankings = rankDocuments(
    input.query,
    slices.map((slice) => `${slice.heading} ${slice.parent_headings.join(" ")} ${slice.content}`)
  );
  const rankedSlices = rankings.map(({ index, score, matchedTerms }) => ({
    ...slices[index],
    relevance_score: Number(score.toFixed(4)),
    reason: matchedTerms.length
      ? `Matched query terms: ${matchedTerms.join(", ")}.`
      : "No direct query-term matches."
  }));

  const page = {
    url: finalUrl,
    title: parsed.title,
    text: parsed.text,
    originalTokens: countTokens(parsed.text),
    slices,
    warnings: [...parsed.warnings]
  };
  setPage(requestedUrl, page);
  setPage(finalUrl, page);

  if (!rankedSlices.length) {
    page.warnings.push("No heading-aware content slices could be created.");
  } else if (rankedSlices[0].relevance_score === 0) {
    page.warnings.push("No slice matched the query terms; review the candidate headings.");
  }

  res.json({
    url: finalUrl,
    title: parsed.title,
    slices: rankedSlices.slice(0, 20).map(({ slice_id, heading, parent_headings, content_type, relevance_score, reason }) => ({
      slice_id,
      heading,
      parent_headings,
      content_type,
      relevance_score,
      reason
    })),
    warnings: page.warnings
  });
});

export default router;
