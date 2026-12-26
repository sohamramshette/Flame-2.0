import { extractText } from "unpdf";
import { AppError } from "../utils/errors.js";

const DEFAULT_PDF_EXTRACTION_TIMEOUT_MS = 5000;
const MAX_PDF_PAGES = 120;

function deriveTitleFromUrl(finalUrl) {
  try {
    const parsed = new URL(finalUrl);
    const segment = parsed.pathname.split("/").filter(Boolean).pop() || parsed.hostname;
    return decodeURIComponent(segment).replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").trim() || parsed.hostname;
  } catch {
    return "PDF Document";
  }
}

function splitPageIntoParagraphBlocks(pageText, pageNumber, title) {
  const normalized = String(pageText || "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
  if (!normalized) return [];

  const heading = `Page ${pageNumber}`;
  const headingPath = [title, heading];
  const rawParagraphs = normalized.split(/\n{2,}/);
  const blocks = [];

  for (const para of rawParagraphs) {
    const cleaned = para.replace(/\s+/g, " ").trim();
    if (!cleaned) continue;
    blocks.push({
      type: "paragraph",
      heading,
      headingPath,
      text: cleaned,
      links: []
    });
  }

  return blocks;
}

/**
 * Extracts page-provenance text blocks from a bounded PDF buffer.
 * Rejects empty, malformed, encrypted, or image-only PDFs without fabricating OCR.
 */
export async function extractPdfContent(pdfBuffer, finalUrl, options = {}) {
  if (!Buffer.isBuffer(pdfBuffer) && !(pdfBuffer instanceof Uint8Array)) {
    throw new AppError("The PDF payload is invalid.", 415, "UNSUPPORTED_CONTENT_TYPE");
  }
  if (pdfBuffer.length < 5) {
    throw new AppError("The PDF document is empty or truncated.", 415, "UNSUPPORTED_CONTENT_TYPE");
  }

  const header = Buffer.from(pdfBuffer.subarray(0, 5)).toString("ascii");
  if (!header.startsWith("%PDF-")) {
    throw new AppError("The response did not contain a valid PDF header.", 415, "UNSUPPORTED_CONTENT_TYPE");
  }

  const timeoutMs = options.extractionTimeoutMs ?? DEFAULT_PDF_EXTRACTION_TIMEOUT_MS;
  const extractFn = options.extractTextFn || extractText;
  let timerId = null;

  let extracted;
  try {
    const extractionPromise = extractFn(new Uint8Array(pdfBuffer), { mergePages: false });
    const timeoutPromise = new Promise((_, reject) => {
      timerId = setTimeout(() => {
        reject(new AppError("PDF text extraction timed out.", 504, "UPSTREAM_TIMEOUT"));
      }, timeoutMs);
    });
    extracted = await Promise.race([extractionPromise, timeoutPromise]);
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(
      "Unable to extract text from malformed or password-protected PDF.",
      415,
      "UNSUPPORTED_CONTENT_TYPE"
    );
  } finally {
    if (timerId !== null) clearTimeout(timerId);
  }

  const pages = Array.isArray(extracted?.text)
    ? extracted.text
    : typeof extracted?.text === "string"
      ? [extracted.text]
      : [];

  const title = options.title || deriveTitleFromUrl(finalUrl);
  const warnings = [];
  const totalPages = pages.length;
  const pagesToProcess = pages.slice(0, MAX_PDF_PAGES);
  if (totalPages > MAX_PDF_PAGES) {
    warnings.push(`PDF truncated to first ${MAX_PDF_PAGES} of ${totalPages} pages.`);
  }

  const blocks = [];
  for (let idx = 0; idx < pagesToProcess.length; idx += 1) {
    const pageBlocks = splitPageIntoParagraphBlocks(pagesToProcess[idx], idx + 1, title);
    blocks.push(...pageBlocks);
  }

  if (blocks.length === 0) {
    throw new AppError(
      "PDF contains no extractable text (possibly image-only or empty).",
      422,
      "NO_READABLE_CONTENT"
    );
  }

  return {
    title,
    finalUrl,
    description: "",
    language: "en",
    extractionMethod: "pdf-unpdf",
    totalPages,
    blocks,
    warnings
  };
}
