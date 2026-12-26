import { Readability } from "@mozilla/readability";
import { JSDOM } from "jsdom";
import * as cheerio from "cheerio";
import { cleanHtml } from "../utils/cleanHtml.js";
import { extractBlocks } from "../utils/extractBlocks.js";
import { AppError } from "../utils/errors.js";

const FALLBACK_ROOT_SELECTORS = [
  "main",
  "article",
  '[role="main"]',
  "#content",
  ".content",
  ".docs-content",
  "body"
];

function selectFallbackHtml(cleanedHtml) {
  const $ = cheerio.load(cleanedHtml);
  for (const selector of FALLBACK_ROOT_SELECTORS) {
    const match = $(selector).first();
    if (match.length && match.text().replace(/\s+/g, " ").trim().length > 0) {
      return $.html(match);
    }
  }
  return cleanedHtml;
}

function totalTextLength(blocks) {
  return blocks.reduce((sum, block) => sum + (block.text ? block.text.length : 0), 0);
}

/**
 * Extracts main structured content using Mozilla Readability (with JSDOM, scripts disabled)
 * and a deterministic structured DOM fallback when Readability is unsuitable or returns null.
 */
export function extractContent(parsedPage, deps = {}) {
  if (!parsedPage || typeof parsedPage.html !== "string" || !parsedPage.finalUrl) {
    throw new AppError("Parsed page input with html and finalUrl is required.", 400, "INVALID_PAGE_INPUT");
  }

  const warnings = [];
  const cleanedHtml = cleanHtml(parsedPage.html);

  let readabilityArticle = null;
  if (deps.readabilityParse) {
    readabilityArticle = deps.readabilityParse(cleanedHtml, parsedPage.finalUrl);
  } else {
    const dom = new JSDOM(cleanedHtml, {
      url: parsedPage.finalUrl
    });

    try {
      readabilityArticle = new Readability(dom.window.document).parse();
    } finally {
      dom.window.close();
    }
  }

  const readabilityBlocks = readabilityArticle?.content
    ? extractBlocks(readabilityArticle.content, parsedPage.finalUrl)
    : [];

  const fallbackHtml = selectFallbackHtml(cleanedHtml);
  const fallbackBlocks = extractBlocks(fallbackHtml, parsedPage.finalUrl);

  let extractionMethod = "readability";
  let selectedBlocks = readabilityBlocks;

  if (readabilityBlocks.length === 0) {
    extractionMethod = "dom-fallback";
    selectedBlocks = fallbackBlocks;
    warnings.push("Readability returned no extractable blocks; used structured DOM fallback.");
  } else {
    const readabilityChars = totalTextLength(readabilityBlocks);
    const fallbackChars = totalTextLength(fallbackBlocks);
    const readabilityTables = readabilityBlocks.filter((b) => b.type === "table").length;
    const fallbackTables = fallbackBlocks.filter((b) => b.type === "table").length;
    const readabilityHeadings = readabilityBlocks.filter((b) => b.type === "heading").length;
    const fallbackHeadings = fallbackBlocks.filter((b) => b.type === "heading").length;
    const fallbackCode = fallbackBlocks.filter((b) => b.type === "code" && b.language).length;
    const readabilityCode = readabilityBlocks.filter((b) => b.type === "code" && b.language).length;

    const readabilityDroppedTables = fallbackTables > readabilityTables && fallbackChars > readabilityChars;
    const readabilityDroppedDocsStructure =
      (fallbackHeadings > readabilityHeadings && fallbackCode > readabilityCode) ||
      (fallbackCode > readabilityCode && fallbackChars >= readabilityChars);
    const readabilityDroppedHeadings =
      readabilityHeadings === 0 && fallbackHeadings >= 3;
    const readabilityTooSparse =
      fallbackChars > 0 && readabilityChars < fallbackChars * 0.35 && fallbackBlocks.length > readabilityBlocks.length;

    if (
      readabilityDroppedTables ||
      readabilityDroppedDocsStructure ||
      readabilityDroppedHeadings ||
      readabilityTooSparse
    ) {
      extractionMethod = "dom-fallback";
      selectedBlocks = fallbackBlocks;
      warnings.push("Used structured DOM fallback to preserve structured tables or documentation sections.");
    }
  }

  if (selectedBlocks.length === 0) {
    throw new AppError("No readable content could be extracted from this page.", 422, "NO_READABLE_CONTENT");
  }

  return {
    title: readabilityArticle?.title?.trim() || parsedPage.title,
    finalUrl: parsedPage.finalUrl,
    canonicalUrl: parsedPage.canonicalUrl || null,
    description: parsedPage.description || "",
    language: parsedPage.language || "",
    extractionMethod,
    blocks: selectedBlocks,
    warnings
  };
}
