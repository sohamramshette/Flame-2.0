import crypto from "node:crypto";
import { truncateUtf8Safe } from "../utils/truncateUtf8.js";
import { normalizeCacheUrl } from "./pageCache.js";

const DEFAULT_OPTIONS = {
  targetSliceChars: 4000,
  maxSliceChars: 8000,
  overlapChars: 200,
  maxOpenBytes: 200000
};

function createSliceId(sourceUrl, headingPath, position, content) {
  const digest = crypto
    .createHash("sha256")
    .update(`${sourceUrl}|${headingPath.join(" > ")}|${position}|${content}`)
    .digest("hex")
    .slice(0, 12);
  return `slice-${digest}`;
}

function formatBlockText(block) {
  if (block.type === "code") {
    const lang = block.language || "";
    return `\`\`\`${lang}\n${block.text}\n\`\`\``;
  }
  if (block.type === "quote") {
    return `> ${block.text}`;
  }
  return block.text;
}

function splitTableByRows(block, maxChars) {
  const rows = Array.isArray(block.rows) ? block.rows : [];
  if (rows.length <= 1) {
    return [{ ...block, formatted: block.text }];
  }

  const headerLines = [];
  if (block.caption) {
    headerLines.push(`Table: ${block.caption}`);
  }
  if (Array.isArray(block.headers) && block.headers.length > 0) {
    headerLines.push(`| ${block.headers.join(" | ")} |`);
    headerLines.push(`| ${block.headers.map(() => "---").join(" | ")} |`);
  }
  const headerText = headerLines.join("\n");
  const headerLen = headerText ? headerText.length + 1 : 0;

  const chunks = [];
  let currentRows = [];
  let currentLen = headerLen;

  for (const row of rows) {
    const rowLine = `| ${row.map((c) => c ?? "").join(" | ")} |`;
    if (currentRows.length > 0 && currentLen + rowLine.length + 1 > maxChars) {
      const text = headerText
        ? `${headerText}\n${currentRows.map((r) => `| ${r.map((c) => c ?? "").join(" | ")} |`).join("\n")}`
        : currentRows.map((r) => `| ${r.map((c) => c ?? "").join(" | ")} |`).join("\n");
      chunks.push({
        ...block,
        rows: currentRows,
        text,
        formatted: text
      });
      currentRows = [];
      currentLen = headerLen;
    }
    currentRows.push(row);
    currentLen += rowLine.length + 1;
  }

  if (currentRows.length > 0) {
    const text = headerText
      ? `${headerText}\n${currentRows.map((r) => `| ${r.map((c) => c ?? "").join(" | ")} |`).join("\n")}`
      : currentRows.map((r) => `| ${r.map((c) => c ?? "").join(" | ")} |`).join("\n");
    chunks.push({
      ...block,
      rows: currentRows,
      text,
      formatted: text
    });
  }

  return chunks;
}

function splitBySentenceBoundary(text, maxChars) {
  if (text.length <= maxChars) return [text];
  const sentences = text.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) || [text];
  const parts = [];
  let current = "";

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;
    if (current && current.length + 1 + trimmed.length > maxChars) {
      parts.push(current);
      current = trimmed;
    } else if (!current && trimmed.length > maxChars) {
      const words = trimmed.split(/\s+/);
      let line = "";
      for (const word of words) {
        if (line && line.length + 1 + word.length > maxChars) {
          parts.push(line);
          line = word;
        } else {
          line = line ? `${line} ${word}` : word;
        }
      }
      if (line) current = line;
    } else {
      current = current ? `${current} ${trimmed}` : trimmed;
    }
  }
  if (current) parts.push(current);
  return parts;
}

function mergeLinks(blocks) {
  const seen = new Set();
  const links = [];
  for (const block of blocks) {
    for (const link of block.links || []) {
      if (!link?.url || seen.has(link.url)) continue;
      seen.add(link.url);
      links.push(link);
    }
  }
  return links;
}

function splitLinesByLimit(text, maxChars, wrapper = (s) => s) {
  const lines = String(text || "").split("\n");
  const parts = [];
  let current = "";
  for (const line of lines) {
    if (current && current.length + 1 + line.length > maxChars) {
      parts.push(wrapper(current));
      current = line;
    } else {
      current = current ? `${current}\n${line}` : line;
    }
  }
  if (current) parts.push(wrapper(current));
  return parts;
}

function buildSectionChunks(section, options) {
  const { targetSliceChars, maxSliceChars, overlapChars, maxOpenBytes } = options;
  const units = [];

  for (const block of section.blocks) {
    const formatted = formatBlockText(block);
    if (block.type === "table" && formatted.length > Math.min(maxSliceChars, 2500)) {
      const tableParts = splitTableByRows(block, Math.min(targetSliceChars, 1800));
      for (const part of tableParts) {
        units.push({ ...part, _isSplitTablePart: true });
      }
    } else if (block.type === "code" && formatted.length > maxSliceChars) {
      const lang = block.language || "";
      const codeParts = splitLinesByLimit(
        block.text,
        targetSliceChars,
        (chunk) => `\`\`\`${lang}\n${chunk}\n\`\`\``
      );
      for (const part of codeParts) {
        units.push({ ...block, formatted: part });
      }
    } else if (block.type === "list" && formatted.length > maxSliceChars) {
      const listParts = splitLinesByLimit(formatted, targetSliceChars);
      for (const part of listParts) {
        units.push({ ...block, formatted: part });
      }
    } else if ((block.type === "paragraph" || block.type === "quote") && formatted.length > maxSliceChars) {
      const sentenceParts = splitBySentenceBoundary(formatted, targetSliceChars);
      for (const part of sentenceParts) {
        units.push({ ...block, formatted: part });
      }
    } else {
      units.push({ ...block, formatted });
    }
  }

  const chunks = [];
  let currentUnits = [];
  let currentChars = 0;

  for (const unit of units) {
    const unitLen = unit.formatted.length;
    const wouldExceedTarget = currentUnits.length > 0 && currentChars + 2 + unitLen > targetSliceChars;
    const wouldExceedMax = currentUnits.length > 0 && currentChars + 2 + unitLen > maxSliceChars;

    const splitTableBoundary =
      currentUnits.length > 0 &&
      (unit._isSplitTablePart || currentUnits[currentUnits.length - 1]._isSplitTablePart);

    if (splitTableBoundary || wouldExceedMax || (wouldExceedTarget && currentChars >= targetSliceChars * 0.6)) {
      chunks.push(currentUnits);
      currentUnits = [];
      currentChars = 0;
    }
    currentUnits.push(unit);
    currentChars += (currentUnits.length > 1 ? 2 : 0) + unitLen;
  }

  if (currentUnits.length > 0) {
    chunks.push(currentUnits);
  }

  return chunks.map((chunkUnits, chunkIdx) => {
    let content = chunkUnits.map((u) => u.formatted).join("\n\n");
    if (chunkIdx > 0 && overlapChars > 0) {
      const prevText = chunks[chunkIdx - 1].map((u) => u.formatted).join("\n\n");
      const tail = prevText.slice(-overlapChars).trim();
      if (tail) {
        content = `[...${tail}]\n\n${content}`;
      }
    }

    const safe = truncateUtf8Safe(content, maxOpenBytes);
    content = safe.text;
    const truncated = safe.truncated;

    const blockTypes = Array.from(new Set(chunkUnits.map((u) => u.type)));
    const sliceType = blockTypes.length === 1 && blockTypes[0] === "table"
      ? "table"
      : blockTypes.includes("table")
        ? "mixed"
        : "section";

    const preservedBlocks = chunkUnits.map(({ formatted, ...rest }) => rest);

    return {
      heading: section.heading,
      headingPath: section.headingPath,
      type: sliceType,
      content,
      blocks: preservedBlocks,
      links: mergeLinks(chunkUnits),
      blockTypes,
      truncated
    };
  });
}

/**
 * Segments extracted content blocks into deterministic, heading-aware slices
 * with URL-scoped deterministic slice IDs and preserved structured blocks.
 */
export function segmentContent(extractedPage, options = {}) {
  const config = { ...DEFAULT_OPTIONS, ...options };
  const blocks = Array.isArray(extractedPage?.blocks) ? extractedPage.blocks : [];
  if (blocks.length === 0) {
    return [];
  }

  const sourceUrl = normalizeCacheUrl(extractedPage.finalUrl || "");
  const fallbackTitle = extractedPage.title || "Main Content";
  const sections = [];
  let headingStack = [];
  let currentSection = {
    heading: fallbackTitle,
    headingPath: [],
    blocks: []
  };

  for (const block of blocks) {
    if (block.type === "heading") {
      if (currentSection.blocks.length > 0) {
        sections.push(currentSection);
      }
      headingStack = headingStack.filter((entry) => entry.level < block.level);
      headingStack.push({ level: block.level, text: block.text });
      currentSection = {
        heading: block.text,
        headingPath: headingStack.map((entry) => entry.text),
        blocks: []
      };
      continue;
    }

    currentSection.blocks.push(block);
  }

  if (currentSection.blocks.length > 0) {
    sections.push(currentSection);
  }

  const rawSlices = sections.flatMap((section) => buildSectionChunks(section, config));

  // Deduplicate exact duplicate slice contents (length >= 40) deterministically
  const seenContent = new Set();
  const uniqueSlices = [];
  for (const slice of rawSlices) {
    const key = (slice.content || "").trim();
    if (key.length >= 40) {
      if (seenContent.has(key)) continue;
      seenContent.add(key);
    }
    uniqueSlices.push(slice);
  }

  return uniqueSlices.map((slice, index) => {
    const position = index + 1;
    return {
      sliceId: createSliceId(sourceUrl, slice.headingPath, position, slice.content),
      ...slice,
      position
    };
  });
}
