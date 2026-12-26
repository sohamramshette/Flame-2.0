import { Readability } from "@mozilla/readability";
import { JSDOM } from "jsdom";
import * as cheerio from "cheerio";
import { AppError } from "../utils/errors.js";

const irrelevantSelectors = [
  "script",
  "style",
  "noscript",
  "nav",
  "footer",
  "body > header",
  "[role=banner]",
  "aside",
  "form",
  "button",
  "svg",
  "canvas",
  "[role=navigation]",
  "[role=advertisement]"
];

export function parsePage(html, pageUrl) {
  const $ = cheerio.load(html);
  $(irrelevantSelectors.join(",")).remove();
  const cleanedHtml = $.html();
  const dom = new JSDOM(cleanedHtml, { url: pageUrl });
  let article;
  try {
    article = new Readability(dom.window.document).parse();
  } finally {
    dom.window.close();
  }

  if (!article?.content) {
    throw new AppError("Readable main content could not be extracted from this page.", 422, "NO_READABLE_CONTENT");
  }

  const content = cheerio.load(article.content).root().text().replace(/\s+/g, " ").trim();
  if (!content) {
    throw new AppError("The page did not contain readable text.", 422, "EMPTY_PAGE_CONTENT");
  }

  return {
    title: article.title?.trim() || pageUrl,
    contentHtml: article.content,
    text: content,
    warnings: article.excerpt ? [] : ["The page did not provide a readable summary."]
  };
}
