import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { extractPdfContent } from "../src/services/extractPdf.js";
import { fetchPage } from "../src/services/fetchPage.js";
import { processPage } from "../src/services/pagePipeline.js";
import { clearPageCache } from "../src/services/pageCache.js";
import { AppError } from "../src/utils/errors.js";

/**
 * Generates a minimal valid single-page PDF containing the given ASCII text.
 */
function buildMinimalPdfBuffer(text = "SmartSlice PDF Test 2024 Revenue $4,820M") {
  const safeText = text.replace(/[()\\]/g, "\\$&");
  const streamContent = `BT\n/F1 12 Tf\n72 720 Td\n(${safeText}) Tj\nET`;
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, "ascii")} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n"
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "ascii"));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, "ascii");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "ascii");
}

function createMockRequestImpl(responses) {
  let callIndex = 0;
  return (_opts, onResponse) => {
    const req = new EventEmitter();
    req.destroyed = false;
    req.destroy = () => { req.destroyed = true; };
    req.end = () => {
      const spec = responses[callIndex++];
      const res = new EventEmitter();
      res.statusCode = spec.statusCode;
      res.headers = spec.headers || {};
      res.destroyed = false;
      res.destroy = () => { res.destroyed = true; };
      res.resume = () => {};
      onResponse(res);
      queueMicrotask(() => {
        if (spec.body) res.emit("data", spec.body);
        res.emit("end");
      });
    };
    return req;
  };
}

test("extractPdfContent extracts text from a real text-based PDF buffer", async () => {
  const pdfBuf = buildMinimalPdfBuffer("SmartSlice PDF Test 2024 Revenue $4820M");
  const result = await extractPdfContent(pdfBuf, "https://example.com/annual-report.pdf");

  assert.equal(result.extractionMethod, "pdf-unpdf");
  assert.equal(result.totalPages, 1);
  assert.ok(result.blocks.length >= 1);
  assert.equal(result.blocks[0].heading, "Page 1");
  assert.match(result.blocks[0].text, /SmartSlice PDF Test 2024 Revenue \$4820M/);
});

test("extractPdfContent preserves multi-page provenance", async () => {
  const fakeMultiPage = async () => ({
    totalPages: 2,
    text: ["First page summary.\n\nRevenue was $100M.", "Second page details.\n\nNet income was $25M."]
  });
  const result = await extractPdfContent(Buffer.from("%PDF-1.7 dummy"), "https://example.com/report.pdf", {
    extractTextFn: fakeMultiPage
  });

  assert.equal(result.totalPages, 2);
  assert.equal(result.blocks[0].heading, "Page 1");
  assert.equal(result.blocks[2].heading, "Page 2");
  assert.match(result.blocks[3].text, /\$25M/);
});

test("extractPdfContent rejects empty, corrupt, and invalid-header PDFs", async () => {
  await assert.rejects(
    () => extractPdfContent(Buffer.alloc(0), "https://example.com/empty.pdf"),
    (err) => err instanceof AppError && err.code === "UNSUPPORTED_CONTENT_TYPE"
  );

  await assert.rejects(
    () => extractPdfContent(Buffer.from("not a pdf"), "https://example.com/fake.pdf"),
    (err) => err instanceof AppError && err.code === "UNSUPPORTED_CONTENT_TYPE"
  );

  await assert.rejects(
    () => extractPdfContent(Buffer.from("%PDF-1.7 corrupt bytes"), "https://example.com/corrupt.pdf"),
    (err) => err instanceof AppError && err.code === "UNSUPPORTED_CONTENT_TYPE"
  );
});

test("extractPdfContent rejects image-only PDFs without fabricating OCR output", async () => {
  const fakeImageOnly = async () => ({ totalPages: 2, text: ["   ", "\n"] });
  await assert.rejects(
    () => extractPdfContent(Buffer.from("%PDF-1.7 scanned"), "https://example.com/scan.pdf", {
      extractTextFn: fakeImageOnly
    }),
    (err) => err instanceof AppError && err.code === "NO_READABLE_CONTENT"
  );
});

test("extractPdfContent handles password-protected errors and extraction timeouts", async () => {
  await assert.rejects(
    () => extractPdfContent(Buffer.from("%PDF-1.7 enc"), "https://example.com/enc.pdf", {
      extractTextFn: async () => { throw new Error("PasswordException: No password given"); }
    }),
    (err) => err instanceof AppError && err.code === "UNSUPPORTED_CONTENT_TYPE"
  );

  await assert.rejects(
    () => extractPdfContent(Buffer.from("%PDF-1.7 slow"), "https://example.com/slow.pdf", {
      extractionTimeoutMs: 15,
      extractTextFn: () => new Promise((resolve) => setTimeout(() => resolve({ text: ["late"] }), 100))
    }),
    (err) => err instanceof AppError && err.code === "UPSTREAM_TIMEOUT"
  );
});

test("fetchPage supports PDFs only when allowPdf is enabled and enforces redirects, size limits, and content types", async () => {
  const publicDns = async () => [{ address: "93.184.216.34", family: 4 }];
  const pdfBuf = buildMinimalPdfBuffer("Redirected PDF content");

  const fetched = await fetchPage(
    "https://example.com/start",
    { allowPdf: true, maxBytes: 100000 },
    {
      resolveHost: publicDns,
      requestImpl: createMockRequestImpl([
        { statusCode: 302, headers: { location: "https://example.com/final.pdf" } },
        { statusCode: 200, headers: { "content-type": "application/pdf" }, body: pdfBuf }
      ])
    }
  );
  assert.equal(fetched.contentType, "application/pdf");
  assert.ok(Buffer.isBuffer(fetched.pdfBuffer));

  await assert.rejects(
    () => fetchPage(
      "https://example.com/huge.pdf",
      { allowPdf: true, maxBytes: 50 },
      {
        resolveHost: publicDns,
        requestImpl: createMockRequestImpl([
          { statusCode: 200, headers: { "content-type": "application/pdf" }, body: pdfBuf }
        ])
      }
    ),
    (err) => err.code === "RESPONSE_TOO_LARGE"
  );

  await assert.rejects(
    () => fetchPage(
      "https://example.com/data.json",
      { allowPdf: true },
      {
        resolveHost: publicDns,
        requestImpl: createMockRequestImpl([
          { statusCode: 200, headers: { "content-type": "application/json" }, body: Buffer.from("{}") }
        ])
      }
    ),
    (err) => err.code === "UNSUPPORTED_CONTENT_TYPE"
  );
});

test("processPage segments PDF buffers into deterministic slices", async () => {
  clearPageCache();
  const pdfBuf = buildMinimalPdfBuffer("Acme Corp FY2024 Cash and cash equivalents $4820M");
  const result = await processPage("https://example.com/acme.pdf", {}, {
    fetchPage: async (url) => ({
      requestedUrl: url,
      finalUrl: url,
      statusCode: 200,
      contentType: "application/pdf",
      pdfBuffer: pdfBuf,
      fetchedAt: "2026-12-27T00:00:00.000Z"
    })
  });

  assert.equal(result.extractionMethod, "pdf-unpdf");
  assert.ok(result.slices.length >= 1);
  assert.match(result.slices[0].sliceId, /^slice-[a-f0-9]{12}$/);
  assert.match(result.slices[0].content, /\$4820M/);
});
