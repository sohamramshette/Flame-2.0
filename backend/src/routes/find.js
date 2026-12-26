import { Router } from "express";
import { z } from "zod";
import { fetchHtml } from "../services/fetcher.js";
import { parsePage } from "../services/parser.js";
import { rankDocuments } from "../services/ranker.js";
import { AppError } from "../utils/errors.js";

const requestSchema = z.object({
  query: z.string().trim().min(1).max(1000),
  role: z.string().trim().max(100).optional(),
  freshness: z.enum(["any", "recent", "latest"]).optional(),
  candidateUrls: z.array(z.string().url()).max(8).optional()
});

const defaultCandidates = [
  "https://developer.mozilla.org/en-US/docs/Web/HTTP",
  "https://developer.mozilla.org/en-US/docs/Web/JavaScript",
  "https://developer.mozilla.org/en-US/docs/Web/HTML"
];

const router = Router();

router.post("/", async (req, res) => {
  const input = requestSchema.parse(req.body);
  const urls = [...new Set(input.candidateUrls || defaultCandidates)];
  const settled = await Promise.allSettled(urls.map(async (url) => {
    const { html, finalUrl } = await fetchHtml(url);
    const page = parsePage(html, finalUrl);
    return { url: finalUrl, title: page.title, searchText: `${page.title} ${finalUrl} ${page.text}` };
  }));

  const candidates = [];
  const warnings = [];
  settled.forEach((result, index) => {
    if (result.status === "fulfilled") {
      candidates.push(result.value);
      return;
    }
    const reason = result.reason;
    warnings.push({
      url: urls[index],
      message: reason instanceof AppError ? reason.message : "The candidate page could not be inspected."
    });
  });

  const rankingQuery = [input.query, input.role].filter(Boolean).join(" ");
  const rankings = rankDocuments(rankingQuery, candidates.map(({ searchText }) => searchText));
  const results = rankings.map(({ index, score, matchedTerms }) => ({
    url: candidates[index].url,
    title: candidates[index].title,
    relevance_score: Number(score.toFixed(4)),
    reason: matchedTerms.length
      ? `Matched query terms: ${matchedTerms.join(", ")}.`
      : "No direct query-term matches; included as a candidate for review."
  }));

  if (input.freshness && input.freshness !== "any") {
    warnings.push({ message: "Freshness was not verified; publication dates are not available from this MVP." });
  }

  res.json({ results, warnings });
});

export default router;
