import * as cheerio from "cheerio";

const ALWAYS_REMOVE_SELECTORS = [
  "script",
  "style",
  "noscript",
  "iframe",
  "svg",
  "template",
  "canvas",
  "object",
  "embed",
  ".navbox",
  ".vertical-navbox",
  ".sistersitebox",
  ".catlinks",
  ".mw-editsection",
  ".mw-jump-link",
  ".noprint",
  ".interlanguage-link",
  "#p-lang",
  "#p-lang-btn",
  ".mw-portlet-lang",
  ".mw-portlet",
  ".vector-header-container",
  ".vector-column-start",
  ".vector-column-end",
  ".vector-page-toolbar",
  ".vector-dropdown",
  ".vector-pinnable-element",
  ".vector-toc",
  "#siteNotice",
  "#mw-navigation",
  "#mw-panel",
  "#mw-head",
  "#footer",
  ".mw-references-wrap",
  ".reflist"
];

const BOILERPLATE_SELECTORS = [
  "nav",
  "footer",
  "body > header",
  '[role="navigation"]',
  '[role="banner"]',
  '[role="contentinfo"]',
  '[role="advertisement"]',
  "[hidden]",
  '[aria-hidden="true"]',
  ".cookie-banner",
  "#cookie-banner",
  ".cookie-notice",
  ".advertisement",
  ".ad-banner"
];

function isSubstantialContent($, el) {
  const node = $(el);
  if (node.find("article, main, table, pre").length > 0) {
    return true;
  }
  const paragraphs = node.find("p");
  if (paragraphs.length >= 2) {
    const textLen = paragraphs.text().replace(/\s+/g, " ").trim().length;
    if (textLen >= 250) {
      return true;
    }
  }
  return false;
}

/**
 * Conservatively removes scripts, unsafe elements, and obvious boilerplate
 * while preserving main article content, headings, tables, quotes, and code.
 */
export function cleanHtml(html) {
  if (typeof html !== "string" || !html.trim()) {
    return "";
  }

  const $ = cheerio.load(html);

  // Remove executable, style, and non-textual elements unconditionally.
  $(ALWAYS_REMOVE_SELECTORS.join(",")).remove();

  // Strip inline event-handler attributes (e.g., onclick, onload) and javascript: hrefs.
  $("*").each((_, el) => {
    const attribs = el.attribs;
    if (!attribs) return;
    for (const attr of Object.keys(attribs)) {
      if (attr.toLowerCase().startsWith("on")) {
        $(el).removeAttr(attr);
      }
    }
    if (typeof attribs.href === "string" && /^\s*javascript:/i.test(attribs.href)) {
      $(el).removeAttr("href");
    }
  });

  // Conservatively remove boilerplate containers unless they hold substantial content.
  for (const selector of BOILERPLATE_SELECTORS) {
    $(selector).each((_, el) => {
      if (!isSubstantialContent($, el)) {
        $(el).remove();
      }
    });
  }

  // Conservatively handle <aside> and <form>: only remove if they lack substantial article/table content.
  $("aside, form").each((_, el) => {
    if (!isSubstantialContent($, el)) {
      $(el).remove();
    }
  });

  return $.html();
}
