import * as cheerio from "cheerio";

const blockTags = new Set(["p", "ul", "ol", "blockquote", "pre", "table"]);
const headingPattern = /^h[1-6]$/;
const maxWordsPerSlice = 650;

function cleanText(text) {
  return text.replace(/\s+/g, " ").trim();
}

function renderTable(table, $) {
  const rows = [];
  table.find("tr").each((_, row) => {
    const cells = [];
    $(row).find("th, td").each((__, cell) => {
      cells.push(cleanText($(cell).text()));
    });
    if (cells.some(Boolean)) rows.push(cells);
  });
  if (!rows.length) return "";

  const headerIndex = rows.findIndex((row) => row.length > 0);
  const headers = rows[headerIndex];
  const bodyRows = rows.filter((_, index) => index !== headerIndex);
  const separator = headers.map(() => "---");
  return [headers, separator, ...bodyRows]
    .map((row) => `| ${row.join(" | ")} |`)
    .join("\n");
}

function collectBlocks(node, onHeading, onBlock, $) {
  for (const child of node.children || []) {
    if (child.type !== "tag") continue;
    const tag = child.name.toLowerCase();
    const element = $(child);
    if (headingPattern.test(tag)) {
      const text = cleanText(element.text());
      if (text) onHeading(Number(tag[1]), text);
      continue;
    }
    if (blockTags.has(tag)) {
      const text = tag === "table" ? renderTable(element, $) : cleanText(element.text());
      if (text) onBlock(text, tag === "table" ? "table" : "text");
      continue;
    }
    collectBlocks(child, onHeading, onBlock, $);
  }
}

function splitSection(section, pageTitle, index) {
  const chunks = [];
  let units = [];
  let wordCount = 0;
  for (const unit of section.units) {
    const unitWords = unit.text.split(/\s+/).length;
    if (units.length && wordCount + unitWords > maxWordsPerSlice) {
      chunks.push(units);
      units = [];
      wordCount = 0;
    }
    units.push(unit);
    wordCount += unitWords;
  }
  if (units.length) chunks.push(units);

  return chunks.map((chunk, chunkIndex) => {
    const content = chunk.map(({ text }) => text).join("\n\n");
    const context = [
      ...section.parentHeadings,
      ...(section.previousText ? [section.previousText.slice(0, 300)] : [])
    ].join("\n");
    return {
      slice_id: `slice_${String(index + chunkIndex).padStart(3, "0")}`,
      heading: section.heading || pageTitle,
      parent_headings: section.parentHeadings,
      content,
      content_type: chunk.some(({ type }) => type === "table") ? "table" : "text",
      context
    };
  });
}

export function segmentContent(contentHtml, pageTitle) {
  const $ = cheerio.load(contentHtml);
  const sections = [];
  let headingStack = [];
  let currentSection = { heading: pageTitle, parentHeadings: [], units: [], previousText: "" };

  const finishSection = () => {
    if (currentSection.units.length) sections.push(currentSection);
  };

  collectBlocks(
    $.root()[0],
    (level, heading) => {
      const previousText = currentSection.units.at(-1)?.text || "";
      finishSection();
      headingStack = headingStack.filter((entry) => entry.level < level);
      const parentHeadings = headingStack.map((entry) => entry.text);
      headingStack.push({ level, text: heading });
      currentSection = {
        heading,
        parentHeadings,
        units: [],
        previousText
      };
    },
    (text, type) => {
      currentSection.units.push({ text, type });
    },
    $
  );
  finishSection();

  let sliceIndex = 1;
  return sections.flatMap((section) => {
    const slices = splitSection(section, pageTitle, sliceIndex);
    sliceIndex += slices.length;
    return slices;
  });
}
