import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import request from "supertest";
import {
  isTraceEnabled,
  sanitizeUrlForTrace,
  writeTrace
} from "../src/utils/traceLogger.js";
import { classifyBenchmarkFailure } from "../src/utils/classifyFailure.js";
import {
  analyzeTraces,
  formatAnalysisMarkdown,
  parseTraceFile
} from "../scripts/analyze-benchmark-traces.js";
import { createApp } from "../src/app.js";
import { createFindController } from "../src/controllers/findController.js";
import { createInspectController } from "../src/controllers/inspectController.js";
import { createOpenController } from "../src/controllers/openController.js";
import { discoverSources } from "../src/services/discoveryService.js";
import { processPage } from "../src/services/pagePipeline.js";
import { createPageCache } from "../src/services/pageCache.js";
import { FetchError } from "../src/utils/errors.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFixture = (name) => fs.readFileSync(path.join(__dirname, "fixtures", "phase11-1", name), "utf8");

test("tracing is disabled by default and does not write files", () => {
  const prev = process.env.SMARTSLICE_TRACE;
  delete process.env.SMARTSLICE_TRACE;
  try {
    assert.equal(isTraceEnabled(), false);
    const tmpFile = path.join(os.tmpdir(), `smartslice-disabled-${Date.now()}.jsonl`);
    const written = writeTrace({ endpoint: "/find" }, { traceFile: tmpFile });
    assert.equal(written, null);
    assert.equal(fs.existsSync(tmpFile), false);
  } finally {
    if (prev !== undefined) process.env.SMARTSLICE_TRACE = prev;
  }
});

test("sanitizeUrlForTrace redacts credentials, fragments, and sensitive query parameters", () => {
  const sanitized = sanitizeUrlForTrace(
    "https://alice:s3cr3t@example.org/search?q=ram&token=abc123&api_key=xyz&page=2#top"
  );
  assert.equal(
    sanitized,
    "https://example.org/search?q=ram&token=%5BREDACTED%5D&api_key=%5BREDACTED%5D&page=2"
  );
  assert.doesNotMatch(sanitized, /alice|s3cr3t|abc123|xyz|#top/);
});

test("writeTrace rotates file when exceeding SMARTSLICE_TRACE_MAX_BYTES", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "smartslice-trace-rot-"));
  const traceFile = path.join(dir, "traces.jsonl");

  try {
    writeTrace({ endpoint: "/find", payload: "a".repeat(120) }, { force: true, traceFile, maxBytes: 250 });
    writeTrace({ endpoint: "/inspect", payload: "b".repeat(120) }, { force: true, traceFile, maxBytes: 250 });
    writeTrace({ endpoint: "/open", payload: "c".repeat(120) }, { force: true, traceFile, maxBytes: 250 });

    assert.equal(fs.existsSync(traceFile), true);
    assert.equal(fs.existsSync(`${traceFile}.1`), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("controllers emit traces when enabled without altering agent-search/1 responses", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "smartslice-trace-e2e-"));
  const traceFile = path.join(dir, "e2e.jsonl");
  const cache = createPageCache();

  const evidenceHtml = readFixture("accessible-evidence.html");
  const inaccessible = JSON.parse(readFixture("inaccessible-upstream.json"));
  const missingSlice = JSON.parse(readFixture("missing-slice-id.json"));

  const mockFetchPage = async (url) => {
    if (url.includes("blocked-upstream")) {
      const err = new FetchError(
        inaccessible.simulatedError.code,
        inaccessible.simulatedError.message,
        inaccessible.simulatedError.statusCode
      );
      err.upstreamStatus = inaccessible.simulatedError.upstreamStatus;
      throw err;
    }
    return {
      requestedUrl: url,
      finalUrl: url,
      statusCode: 200,
      contentType: "text/html",
      html: evidenceHtml,
      fetchedAt: "2026-12-26T18:00:00.000Z"
    };
  };

  const traceWriter = (rec) => writeTrace(rec, { force: true, traceFile });
  const traceEnabledFn = () => true;
  const mockProcessPage = (url, opts) => processPage(url, opts, { cache, fetchPage: mockFetchPage });

  const app = createApp({
    findHandler: createFindController({
      discoverSourcesFn: (req, deps) =>
        discoverSources(req, {
          ...deps,
          resolveHost: async () => [{ address: "93.184.216.34", family: 4 }],
          searchConfiguredProvider: async () => []
        }),
      traceWriter,
      traceEnabledFn
    }),
    inspectHandler: createInspectController({
      processPageFn: mockProcessPage,
      traceWriter,
      traceEnabledFn
    }),
    openHandler: createOpenController({
      processPageFn: mockProcessPage,
      traceWriter,
      traceEnabledFn
    })
  });

  try {
    const findRes = await request(app).post("/find").send({
      contract: "agent-search/1",
      query: "https://example.org/runtime?token=secret123",
      role: "engineering",
      freshness: null
    });
    assert.equal(findRes.status, 200);
    assert.equal(findRes.body.results.length, 1);

    const inspectRes = await request(app).post("/inspect").send({
      contract: "agent-search/1",
      url: "https://example.org/runtime?token=secret123",
      query: "maximum heap allocation"
    });
    assert.equal(inspectRes.status, 200);
    const sliceId = inspectRes.body.outline[0].slice_id;

    const openRes = await request(app).post("/open").send({
      contract: "agent-search/1",
      url: "https://example.org/runtime?token=secret123",
      slice_id: sliceId
    });
    assert.equal(openRes.status, 200);
    assert.match(openRes.body.content, /128 MB/);

    const missingRes = await request(app).post("/open").send({
      contract: "agent-search/1",
      url: "https://example.org/runtime",
      slice_id: missingSlice.requestedSliceId
    });
    assert.equal(missingRes.status, 404);
    assert.equal(missingRes.body.error.code, "not_found");

    const blockedRes = await request(app).post("/inspect").send({
      contract: "agent-search/1",
      url: inaccessible.url,
      query: "report"
    });
    assert.equal(blockedRes.status, 502);

    const records = parseTraceFile(traceFile);
    assert.equal(records.length, 5);
    assert.equal(JSON.stringify(records).includes("secret123"), false);

    const summary = analyzeTraces(records);
    assert.equal(summary.totalRequests, 5);
    assert.equal(summary.requestsByEndpoint["/find"], 1);
    assert.equal(summary.requestsByEndpoint["/inspect"], 2);
    assert.equal(summary.requestsByEndpoint["/open"], 2);
    assert.equal(summary.missingSliceIds, 1);
    assert.equal(summary.topFailingDomains[0].domain, "blocked-upstream.example.org");

    const md = formatAnalysisMarkdown(summary);
    assert.match(md, /SmartSlice Benchmark Trace Analysis/);
    assert.match(md, /blocked-upstream\.example\.org/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("classifyBenchmarkFailure requires trace evidence and never guesses from missing_fact alone", () => {
  const noTrace = classifyBenchmarkFailure({ outcome: "missing_fact" }, []);
  assert.equal(noTrace.category, "unknown");
  assert.equal(noTrace.confidence, "insufficient_evidence");

  const accessFail = classifyBenchmarkFailure(
    { outcome: "missing_fact" },
    [
      { endpoint: "/find", selectedUrls: ["https://sec.gov/10k"] },
      { endpoint: "/inspect", errorCategory: "upstream_http_error", fetchStatus: 403 }
    ]
  );
  assert.equal(accessFail.category, "source_access_failure");

  const discoveryFail = classifyBenchmarkFailure(
    { outcome: "missing_fact" },
    [{ endpoint: "/find", selectedUrls: [] }]
  );
  assert.equal(discoveryFail.category, "discovery_failure");

  const sliceFail = classifyBenchmarkFailure(
    { outcome: "missing_fact" },
    [
      { endpoint: "/inspect", sliceCount: 3 },
      { endpoint: "/open", sliceFound: false, requestedSliceId: "slice-bad" }
    ]
  );
  assert.equal(sliceFail.category, "slice_selection_failure");

  const tokenFail = classifyBenchmarkFailure(
    { outcome: "too_much_text" },
    [{ endpoint: "/open", sliceFound: true, truncated: false }]
  );
  assert.equal(tokenFail.category, "token_budget_failure");
});

test("writeTrace fails silently and never crashes endpoints on filesystem errors", () => {
  // Using a path under an existing regular file causes ENOTDIR/EEXIST on mkdirSync
  const invalidPath = path.join(fileURLToPath(import.meta.url), "nested", "trace.jsonl");
  const result = writeTrace({ endpoint: "/find" }, { force: true, traceFile: invalidPath });
  assert.equal(result, null);
});
