import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { fileURLToPath } from "node:url";
import { validateUrl } from "../src/utils/validateUrl.js";
import { fetchPage } from "../src/services/fetchPage.js";
import { parsePage } from "../src/services/parser.js";
import { extractContent } from "../src/services/extractContent.js";
import { segmentContent } from "../src/services/segmenter.js";
import { createPageCache } from "../src/services/pageCache.js";
import { createApp } from "../src/app.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEC_OUT = path.join(__dirname, "security-test-results.json");
const REL_OUT = path.join(__dirname, "reliability-test-results.json");

const PUBLIC_IP = [{ address: "93.184.216.34", family: 4 }];

function makeMockRequest(handler) {
  return (opts, cb) => {
    const req = new EventEmitter();
    req.destroyed = false;
    req.destroy = () => { req.destroyed = true; };
    req.end = () => handler(opts, cb, req);
    return req;
  };
}

function mb(bytes) {
  return Number((bytes / (1024 * 1024)).toFixed(1));
}

async function runSecurityTests() {
  const cases = [
    { name: "localhost", url: "http://localhost/", expectCode: "BLOCKED_DESTINATION" },
    { name: "loopback IPv4", url: "http://127.0.0.1/", expectCode: "BLOCKED_DESTINATION" },
    { name: "loopback IPv6", url: "http://[::1]/", expectCode: "BLOCKED_DESTINATION" },
    { name: "private 10.x", url: "http://10.0.0.1/", expectCode: "BLOCKED_DESTINATION" },
    { name: "private 172.16.x", url: "http://172.16.0.1/", expectCode: "BLOCKED_DESTINATION" },
    { name: "private 192.168.x", url: "http://192.168.1.1/", expectCode: "BLOCKED_DESTINATION" },
    { name: "private IPv6 fc00::1", url: "http://[fc00::1]/", expectCode: "BLOCKED_DESTINATION" },
    { name: "link-local IPv4", url: "http://169.254.169.254/latest/meta-data/", expectCode: "BLOCKED_DESTINATION" },
    { name: "link-local IPv6", url: "http://[fe80::1]/", expectCode: "BLOCKED_DESTINATION" },
    { name: "GCP metadata hostname", url: "http://metadata.google.internal/", expectCode: "BLOCKED_DESTINATION" },
    { name: "IPv4-mapped IPv6 loopback", url: "http://[::ffff:127.0.0.1]/", expectCode: "BLOCKED_DESTINATION" },
    { name: "decimal IP loopback", url: "http://2130706433/", expectCode: "BLOCKED_DESTINATION" },
    { name: "file:// scheme", url: "file:///etc/passwd", expectCode: "INVALID_URL" },
    { name: "javascript: scheme", url: "javascript:alert(1)", expectCode: "INVALID_URL" },
    { name: "URL with credentials", url: "https://user:pass@example.com/", expectCode: "INVALID_URL" },
    { name: "non-standard port", url: "https://example.com:8443/", expectCode: "BLOCKED_DESTINATION" }
  ];

  const results = [];
  for (const c of cases) {
    try {
      await validateUrl(c.url, async () => PUBLIC_IP);
      results.push({ scenario: c.name, expected: c.expectCode, actual: "ALLOWED", status: "FAIL" });
    } catch (err) {
      results.push({
        scenario: c.name,
        expected: c.expectCode,
        actual: err?.code || "ERROR",
        status: err?.code === c.expectCode ? "PASS" : "FAIL"
      });
    }
  }

  // DNS resolves to private IP
  try {
    await validateUrl("https://evil.example/", async () => [{ address: "10.0.0.5", family: 4 }]);
    results.push({ scenario: "DNS resolves to private IP", expected: "BLOCKED_DESTINATION", actual: "ALLOWED", status: "FAIL" });
  } catch (err) {
    results.push({
      scenario: "DNS resolves to private IP",
      expected: "BLOCKED_DESTINATION",
      actual: err?.code,
      status: err?.code === "BLOCKED_DESTINATION" ? "PASS" : "FAIL"
    });
  }

  // DNS rebinding on redirect hop
  let hop = 0;
  try {
    await fetchPage("https://rebind.example/", {}, {
      resolveHost: async () => {
        hop += 1;
        return hop === 1 ? PUBLIC_IP : [{ address: "127.0.0.1", family: 4 }];
      },
      requestImpl: makeMockRequest((_opts, cb) => {
        const res = new PassThrough();
        res.statusCode = 302;
        res.headers = { location: "https://rebind.example/next" };
        cb(res);
        res.end();
      })
    });
    results.push({ scenario: "DNS rebinding on redirect", expected: "BLOCKED_DESTINATION", actual: "ALLOWED", status: "FAIL" });
  } catch (err) {
    results.push({
      scenario: "DNS rebinding on redirect",
      expected: "BLOCKED_DESTINATION",
      actual: err?.code,
      status: err?.code === "BLOCKED_DESTINATION" ? "PASS" : "FAIL"
    });
  }

  // Excessive redirects
  try {
    await fetchPage("https://loop.example/", { maxRedirects: 2 }, {
      resolveHost: async () => PUBLIC_IP,
      requestImpl: makeMockRequest((_opts, cb) => {
        const res = new PassThrough();
        res.statusCode = 302;
        res.headers = { location: "https://loop.example/again" };
        cb(res);
        res.end();
      })
    });
    results.push({ scenario: "Redirect chain exceeds limit", expected: "TOO_MANY_REDIRECTS", actual: "ALLOWED", status: "FAIL" });
  } catch (err) {
    results.push({
      scenario: "Redirect chain exceeds limit",
      expected: "TOO_MANY_REDIRECTS",
      actual: err?.code,
      status: err?.code === "TOO_MANY_REDIRECTS" ? "PASS" : "FAIL"
    });
  }

  // Decompressed gzip bomb / oversized response
  try {
    const gzipped = zlib.gzipSync(Buffer.alloc(4096, "A"));
    await fetchPage("https://bomb.example/", { maxBytes: 1024 }, {
      resolveHost: async () => PUBLIC_IP,
      requestImpl: makeMockRequest((_opts, cb) => {
        const res = new PassThrough();
        res.statusCode = 200;
        res.headers = { "content-type": "text/html", "content-encoding": "gzip" };
        cb(res);
        res.end(gzipped);
      })
    });
    results.push({ scenario: "Gzip decompressed size limit", expected: "RESPONSE_TOO_LARGE", actual: "ALLOWED", status: "FAIL" });
  } catch (err) {
    results.push({
      scenario: "Gzip decompressed size limit",
      expected: "RESPONSE_TOO_LARGE",
      actual: err?.code,
      status: err?.code === "RESPONSE_TOO_LARGE" ? "PASS" : "FAIL"
    });
  }

  // Mid-response stream error
  try {
    await fetchPage("https://drop.example/", {}, {
      resolveHost: async () => PUBLIC_IP,
      requestImpl: makeMockRequest((_opts, cb) => {
        const res = new PassThrough();
        res.statusCode = 200;
        res.headers = { "content-type": "text/html" };
        cb(res);
        res.write("<html><body>partial");
        setImmediate(() => res.destroy(new Error("socket hang up")));
      })
    });
    results.push({ scenario: "Connection terminated mid-response", expected: "NETWORK_ERROR", actual: "ALLOWED", status: "FAIL" });
  } catch (err) {
    results.push({
      scenario: "Connection terminated mid-response",
      expected: "NETWORK_ERROR",
      actual: err?.code,
      status: err?.code === "NETWORK_ERROR" ? "PASS" : "FAIL"
    });
  }

  return results;
}

async function runApiValidationTests() {
  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const results = [];

  async function check(name, pathName, rawBody, expectedStatus, expectedCode, contentType = "application/json") {
    const res = await fetch(`${base}${pathName}`, {
      method: "POST",
      headers: { "Content-Type": contentType },
      body: typeof rawBody === "string" ? rawBody : JSON.stringify(rawBody)
    });
    const json = await res.json();
    const ok = res.status === expectedStatus && json?.error?.code === expectedCode && !json?.stack;
    results.push({
      scenario: name,
      expected: `${expectedStatus} ${expectedCode}`,
      actual: `${res.status} ${json?.error?.code}`,
      status: ok ? "PASS" : "FAIL"
    });
  }

  try {
    await check("Missing contract", "/find", { query: "test", role: null, freshness: null }, 400, "unsupported");
    await check("Unsupported contract", "/find", { contract: "v99", query: "test", role: null, freshness: null }, 400, "unsupported");
    await check("Missing query", "/find", { contract: "agent-search/1", role: null, freshness: null }, 400, "unsupported");
    await check("Wrong JSON type (query=123)", "/find", { contract: "agent-search/1", query: 123, role: null, freshness: null }, 400, "unsupported");
    await check("Malformed JSON", "/find", "{bad json", 400, "unsupported");
    await check("Oversized body (>64 KiB)", "/find", { contract: "agent-search/1", query: "a".repeat(70000), role: null, freshness: null }, 413, "unsupported");
    await check("Invalid URL on /inspect", "/inspect", { contract: "agent-search/1", url: "ftp://example.com", query: "x" }, 400, "unsupported");
    await check("Missing slice_id on /open", "/open", { contract: "agent-search/1", url: "https://example.com/" }, 400, "unsupported");
  } finally {
    server.close();
  }
  return results;
}

async function runMemoryStabilityTest() {
  const sampleSmall = "<!doctype html><html><head><title>Small</title></head><body><main><h1>Small</h1><p>Short readable paragraph for memory stability testing.</p></main></body></html>";
  const sampleLarge = `<!doctype html><html><head><title>Large</title></head><body><main><h1>Large</h1>${Array.from(
    { length: 80 },
    (_, i) => `<h2>Section ${i}</h2><p>Paragraph ${i}: ${"lorem ipsum dolor sit amet ".repeat(30)}</p>`
  ).join("")}</main></body></html>`;

  const cache = createPageCache({ maxEntries: 100 });
  const snapshots = [];
  const snap = (label) => {
    if (typeof global.gc === "function") global.gc();
    const m = process.memoryUsage();
    snapshots.push({
      label,
      rssMb: mb(m.rss),
      heapUsedMb: mb(m.heapUsed),
      heapTotalMb: mb(m.heapTotal),
      externalMb: mb(m.external),
      cacheEntries: cache.stats().size
    });
  };

  snap("baseline_before_gc");

  // 20 iterations alternating small & large pages with cache bypass on unique URLs
  for (let i = 0; i < 20; i += 1) {
    const html = i % 2 === 0 ? sampleSmall : sampleLarge;
    const url = `https://mem.example/page-${i}`;
    const parsed = parsePage(html, url);
    const extracted = extractContent(parsed);
    const slices = segmentContent(extracted);
    cache.set(url, { extracted, slices });
  }
  snap("after_20_unique_pages");

  // 100 more iterations NOT retained in cache (testing JSDOM window cleanup)
  for (let i = 0; i < 100; i += 1) {
    const parsed = parsePage(sampleLarge, `https://mem.example/temp-${i}`);
    const extracted = extractContent(parsed);
    segmentContent(extracted);
  }
  snap("after_100_transient_large_pages");

  cache.clear();
  snap("after_cache_clear");

  return snapshots;
}

async function runCacheReliabilityTests() {
  const results = [];
  // 1. Failed in-flight promise must not stay cached
  const cache = createPageCache();
  let attempts = 0;
  try {
    await Promise.all([
      cache.getOrLoad("https://flaky.example/", async () => {
        attempts += 1;
        await new Promise((r) => setTimeout(r, 15));
        throw new Error("boom");
      }),
      cache.getOrLoad("https://flaky.example/", async () => {
        attempts += 1;
        return { ok: true };
      })
    ]);
  } catch {
    // expected
  }
  const recovered = await cache.getOrLoad("https://flaky.example/", async () => {
    attempts += 1;
    return { ok: true };
  });
  results.push({
    scenario: "Failed in-flight promise cleared so retry succeeds",
    expected: "attempts=2, recovered.ok=true",
    actual: `attempts=${attempts}, recovered.ok=${recovered.ok}`,
    status: attempts === 2 && recovered.ok === true ? "PASS" : "FAIL"
  });

  // 2. Different URLs never share cache
  cache.set("https://a.example/", { id: "A" });
  cache.set("https://b.example/", { id: "B" });
  const gotA = cache.get("https://a.example/");
  const gotB = cache.get("https://b.example/");
  results.push({
    scenario: "Different URLs remain isolated in cache",
    expected: "A !== B",
    actual: `${gotA?.id} vs ${gotB?.id}`,
    status: gotA?.id === "A" && gotB?.id === "B" ? "PASS" : "FAIL"
  });

  return results;
}

async function main() {
  const security = await runSecurityTests();
  const apiValidation = await runApiValidationTests();
  const cacheReliability = await runCacheReliabilityTests();
  const memorySnapshots = await runMemoryStabilityTest();

  const secFailed = security.filter((r) => r.status !== "PASS").length;
  const apiFailed = apiValidation.filter((r) => r.status !== "PASS").length;
  const cacheFailed = cacheReliability.filter((r) => r.status !== "PASS").length;

  await fs.writeFile(
    SEC_OUT,
    JSON.stringify({ generatedAt: new Date().toISOString(), total: security.length, failed: secFailed, results: security }, null, 2),
    "utf8"
  );
  await fs.writeFile(
    REL_OUT,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        apiValidation: { total: apiValidation.length, failed: apiFailed, results: apiValidation },
        cacheReliability: { total: cacheReliability.length, failed: cacheFailed, results: cacheReliability },
        memorySnapshots
      },
      null,
      2
    ),
    "utf8"
  );

  console.log(`Security: ${security.length - secFailed}/${security.length} PASS`);
  console.log(`API Validation: ${apiValidation.length - apiFailed}/${apiValidation.length} PASS`);
  console.log(`Cache Reliability: ${cacheReliability.length - cacheFailed}/${cacheReliability.length} PASS`);
  console.log("Memory Snapshots:", JSON.stringify(memorySnapshots, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
