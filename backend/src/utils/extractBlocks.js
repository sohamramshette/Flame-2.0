import * as cheerio from "cheerio";
import { normalizeWhitespace, resolveSafeLink } from "../services/parser.js";

const HEADING_RE = /^h([1-6])$/i;
const BLOCK_TAGS = new Set(["p", "ul", "ol", "table", "blockquote", "pre"]);

function extractLinksFromElement($, element, baseUrl) {
  const seen = new Set();
  const links = [];
  $(element)
    .find("a[href]")
    .each((_, anchor) => {
      const url = resolveSafeLink($(anchor).attr("href"), baseUrl);
      if (!url || seen.has(url)) return;
      seen.add(url);
      links.push({
        text: normalizeWhitespace($(anchor).text()),
        url
      });
    });
  return links;
}

function parseTableElement($, tableEl, baseUrl) {
  const table = $(tableEl);
  const caption = normalizeWhitespace(table.find("caption").first().text());
  const rawRows = [];
  const spans = [];
  const grid = [];

  table.find("tr").each((rowIndex, tr) => {
    const rowCells = [];
    let colIndex = 0;
    if (!grid[rowIndex]) grid[rowIndex] = [];

    $(tr)
      .children("th, td")
      .each((_, cell) => {
        while (grid[rowIndex][colIndex] !== undefined) {
          colIndex += 1;
        }
        const $cell = $(cell);
        const text = normalizeWhitespace($cell.text());
        const rowspan = Math.max(1, Number.parseInt($cell.attr("rowspan") || "1", 10) || 1);
        const colspan = Math.max(1, Number.parseInt($cell.attr("colspan") || "1", 10) || 1);
        const isHeader = cell.name.toLowerCase() === "th";

        if (rowspan > 1 || colspan > 1) {
          spans.push({ row: rowIndex, col: colIndex, rowspan, colspan, text, isHeader });
        }

        for (let r = 0; r < rowspan; r += 1) {
          if (!grid[rowIndex + r]) grid[rowIndex + r] = [];
          for (let c = 0; c < colspan; c += 1) {
            // Place text once for colspan; leave spanned slots empty so colspan never duplicates text
            // while genuinely repeated values in separate cells (e.g. 2023=100, 2024=100) stay intact.
            grid[rowIndex + r][colIndex + c] = c === 0 ? text : "";
          }
        }

        rowCells.push({ text, isHeader });
        colIndex += colspan;
      });

    if (rowCells.length > 0) {
      rawRows.push(rowCells);
    }
  });

  const normalizedGrid = grid.filter((row) => row && row.some((cell) => cell !== ""));
  if (normalizedGrid.length === 0) {
    return null;
  }

  // Remove completely empty spacer columns (common in SEC EDGAR filings) to save tokens
  // and prevent single balance sheets from splitting mid-table.
  const maxCols = Math.max(...normalizedGrid.map((row) => row.length));
  const keepColIndices = [];
  for (let c = 0; c < maxCols; c += 1) {
    if (normalizedGrid.some((row) => String(row[c] ?? "").trim() !== "")) {
      keepColIndices.push(c);
    }
  }
  const compactGrid = keepColIndices.length > 0 && keepColIndices.length < maxCols
    ? normalizedGrid.map((row) => keepColIndices.map((c) => row[c] ?? ""))
    : normalizedGrid;

  const hasThead = table.find("thead tr").length > 0;
  const firstRowAllTh = rawRows[0]?.length > 0 && rawRows[0].every((c) => c.isHeader);
  let headers = [];
  let bodyRows = compactGrid;

  if (hasThead || firstRowAllTh) {
    headers = compactGrid[0].map((cell) => cell ?? "");
    bodyRows = compactGrid.slice(1);
  }

  const rowHeaders = [];
  table.find("tbody tr").each((_, tr) => {
    const firstCell = $(tr).children("th, td").first();
    if (firstCell.length && firstCell[0].name.toLowerCase() === "th") {
      const text = normalizeWhitespace(firstCell.text());
      if (text) rowHeaders.push(text);
    }
  });

  const mdLines = [];
  if (caption) mdLines.push(`Table: ${caption}`);
  if (headers.length > 0) {
    mdLines.push(`| ${headers.join(" | ")} |`);
    mdLines.push(`| ${headers.map(() => "---").join(" | ")} |`);
  }
  for (const row of bodyRows) {
    mdLines.push(`| ${row.map((c) => c ?? "").join(" | ")} |`);
  }

  return {
    type: "table",
    caption,
    headers,
    ...(rowHeaders.length > 0 ? { rowHeaders } : {}),
    rows: bodyRows.map((row) => row.map((c) => c ?? "")),
    ...(spans.length > 0 ? { spans } : {}),
    text: mdLines.join("\n"),
    links: extractLinksFromElement($, tableEl, baseUrl)
  };
}

function cleanHeadingPermalinks(text) {
  return text
    .replace(/\s*¶+\s*$/g, "")
    .replace(/(?<=\S{2})#$/g, (match) => (/^(?:C|F)#$/i.test(text.trim()) ? match : ""))
    .replace(/\s+#+$/g, "")
    .trim();
}

function hasBlockDescendants($, el) {
  return $(el).find("h1, h2, h3, h4, h5, h6, p, ul, ol, table, blockquote, pre").length > 0;
}

/**
 * Converts a selected HTML fragment into an ordered array of semantic content blocks.
 */
export function extractBlocks(contentHtml, finalUrl) {
  if (typeof contentHtml !== "string" || !contentHtml.trim()) {
    return [];
  }

  const $ = cheerio.load(contentHtml);
  const blocks = [];

  function pushBlock(block) {
    blocks.push({
      ...block,
      position: blocks.length + 1
    });
  }

  function walk(node) {
    const children = node.children || [];
    for (const child of children) {
      if (child.type !== "tag") continue;
      const tag = child.name.toLowerCase();
      const $el = $(child);

      const headingMatch = tag.match(HEADING_RE);
      if (headingMatch) {
        const text = cleanHeadingPermalinks(normalizeWhitespace($el.text()));
        if (text) {
          pushBlock({
            type: "heading",
            level: Number(headingMatch[1]),
            text,
            links: extractLinksFromElement($, child, finalUrl)
          });
        }
        continue;
      }

      if (tag === "table") {
        const tableBlock = parseTableElement($, child, finalUrl);
        if (tableBlock) {
          pushBlock(tableBlock);
        }
        continue;
      }

      if (tag === "pre") {
        const codeEl = $el.find("code").first();
        const rawCode = (codeEl.length ? codeEl.text() : $el.text()).replace(/\r\n/g, "\n").trim();
        if (rawCode) {
          const classAttr = codeEl.attr("class") || $el.attr("class") || "";
          const langMatch = classAttr.match(/language-([a-z0-9_-]+)/i);
          pushBlock({
            type: "code",
            language: langMatch ? langMatch[1].toLowerCase() : "",
            text: rawCode,
            links: []
          });
        }
        continue;
      }

      if (tag === "blockquote") {
        const text = normalizeWhitespace($el.text());
        if (text) {
          pushBlock({
            type: "quote",
            text,
            links: extractLinksFromElement($, child, finalUrl)
          });
        }
        continue;
      }

      if (tag === "ul" || tag === "ol") {
        const ordered = tag === "ol";
        const items = [];
        $el.children("li").each((_, li) => {
          const itemText = normalizeWhitespace($(li).text());
          if (itemText) items.push(itemText);
        });
        if (items.length > 0) {
          const text = items
            .map((item, idx) => (ordered ? `${idx + 1}. ${item}` : `- ${item}`))
            .join("\n");
          pushBlock({
            type: "list",
            ordered,
            items,
            text,
            links: extractLinksFromElement($, child, finalUrl)
          });
        }
        continue;
      }

      if (tag === "p") {
        const text = normalizeWhitespace($el.text());
        if (text) {
          pushBlock({
            type: "paragraph",
            text,
            links: extractLinksFromElement($, child, finalUrl)
          });
        }
        continue;
      }

      // If a generic container has no block-level descendants, capture its text as a paragraph.
      if (!BLOCK_TAGS.has(tag) && !hasBlockDescendants($, child)) {
        const text = normalizeWhitespace($el.text());
        if (text) {
          pushBlock({
            type: "paragraph",
            text,
            links: extractLinksFromElement($, child, finalUrl)
          });
        }
        continue;
      }

      walk(child);
    }
  }

  walk($.root()[0]);
  return blocks;
}
