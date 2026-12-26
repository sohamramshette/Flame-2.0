import * as cheerio from "cheerio";
import { AppError } from "../utils/errors.js";

export function normalizeWhitespace(text) {
  return String(text || "").replace(/\s+/g, " ").trim();
}

export function resolveSafeLink(href, baseUrl) {
  if (typeof href !== "string") return null;
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith("#")) return null;
  if (/^(javascript|mailto|tel|data|blob|vbscript):/i.test(trimmed)) {
    return null;
  }

  try {
    const resolved = new URL(trimmed, baseUrl);
    if (!["http:", "https:"].includes(resolved.protocol)) {
      return null;
    }
    resolved.hash = "";
    return resolved.href;
  } catch {
    return null;
  }
}

/**
 * Parses raw HTML using finalUrl as the base URL, extracting metadata,
 * normalized text fields, and resolved links without executing scripts.
 */
export function parsePage(html, finalUrl) {
  if (typeof html !== "string" || !html.trim()) {
    throw new AppError("HTML content must be a non-empty string.", 422, "EMPTY_PAGE_CONTENT");
  }

  let parsedBaseUrl;
  try {
    parsedBaseUrl = new URL(finalUrl);
  } catch {
    throw new AppError("A valid finalUrl is required to parse the page.", 400, "INVALID_URL");
  }

  if (!["http:", "https:"].includes(parsedBaseUrl.protocol)) {
    throw new AppError("Only HTTP and HTTPS base URLs are supported.", 400, "INVALID_URL");
  }

  const $ = cheerio.load(html);

  const rawTitle =
    $("title").first().text() ||
    $('meta[property="og:title"]').attr("content") ||
    $("h1").first().text() ||
    parsedBaseUrl.href;
  const title = normalizeWhitespace(rawTitle) || parsedBaseUrl.href;

  const rawCanonical = $('link[rel="canonical"]').attr("href");
  const canonicalUrl = rawCanonical ? resolveSafeLink(rawCanonical, parsedBaseUrl.href) : null;

  const rawDescription =
    $('meta[name="description"]').attr("content") ||
    $('meta[property="og:description"]').attr("content") ||
    "";
  const description = normalizeWhitespace(rawDescription);

  const rawLang =
    $("html").attr("lang") ||
    $('meta[http-equiv="content-language"]').attr("content") ||
    "";
  const language = normalizeWhitespace(rawLang).toLowerCase();

  const seenUrls = new Set();
  const links = [];
  $("a[href]").each((_, el) => {
    const resolvedUrl = resolveSafeLink($(el).attr("href"), parsedBaseUrl.href);
    if (!resolvedUrl || seenUrls.has(resolvedUrl)) return;
    seenUrls.add(resolvedUrl);
    links.push({
      text: normalizeWhitespace($(el).text()),
      url: resolvedUrl
    });
  });

  return {
    title,
    finalUrl: parsedBaseUrl.href,
    canonicalUrl,
    description,
    language,
    links,
    html
  };
}
