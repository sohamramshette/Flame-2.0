import { Router } from "express";
import { z } from "zod";
import { getPage } from "../services/cache.js";
import { countTokens, measureReduction } from "../services/tokenizer.js";
import { validateUrl } from "../utils/validateUrl.js";
import { AppError } from "../utils/errors.js";

const requestSchema = z.object({
  url: z.string().url(),
  slice_id: z.string().trim().min(1).max(100)
});

const router = Router();

router.post("/", async (req, res) => {
  const input = requestSchema.parse(req.body);
  const { url } = await validateUrl(input.url);
  const page = getPage(url.href);
  if (!page) {
    throw new AppError("Inspect this URL before opening one of its slices.", 404, "SLICE_NOT_FOUND");
  }

  const slice = page.slices.find(({ slice_id }) => slice_id === input.slice_id);
  if (!slice) {
    throw new AppError("The requested slice was not found. Inspect the URL again.", 404, "SLICE_NOT_FOUND");
  }

  const sourceReference = { url: page.url, section: slice.heading };
  const countablePayload = {
    url: page.url,
    slice_id: slice.slice_id,
    heading: slice.heading,
    content: slice.content,
    surrounding_context: slice.context,
    source_reference: sourceReference,
    warnings: []
  };
  let returnedTokens = countTokens(JSON.stringify(countablePayload));
  let reductionPercent = measureReduction(page.originalTokens, returnedTokens);
  if (reductionPercent < 70) {
    countablePayload.warnings.push("This slice did not reach the 70% token-reduction target.");
    returnedTokens = countTokens(JSON.stringify(countablePayload));
    reductionPercent = measureReduction(page.originalTokens, returnedTokens);
  }

  res.json({
    ...countablePayload,
    original_tokens: page.originalTokens,
    returned_tokens: returnedTokens,
    reduction_percent: Number(reductionPercent.toFixed(2))
  });
});

export default router;
