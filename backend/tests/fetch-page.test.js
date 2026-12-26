import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import zlib from "node:zlib";
import { fetchPage, createPinnedLookup } from "../src/services/fetchPage.js";

function createMockTransport(handler) {
  const calls = [];
  const requestImpl = (options, onResponse) => {
    calls.push(options);
    const req = new EventEmitter();
    req.destroyed = false;
    req.destroy = () => {
      req.destroyed = true;
    };
    req.end = () => {
      queueMicrotask(() => handler(options, req, onResponse));
    };
    return req;
  };
  return { requestImpl, calls };
}

function sendMockResponse(onResponse, { statusCode = 200, headers = {}, body = "" }) {
  const res = new PassThrough();
  res.statusCode = statusCode;
  res.headers = headers;
  onResponse(res);
  if (Buffer.isBuffer(body)) {
    res.end(body);
  } else {
    res.end(Buffer.from(body, "utf8"));
  }
  return res;
}

const publicDns = async () => [{ address: "93.184.216.34", family: 4 }];

test("fetches a valid HTML page and returns expected metadata", async () => {
  const html = "<!doctype html><html><body><h1>Hello SmartSlice</h1></body></html>";
  const { requestImpl, calls } = createMockTransport((_opts, _req, onResponse) => {
    sendMockResponse(onResponse, {
      statusCode: 200,
      headers: { "content-type": "text/html; charset=utf-8" },
      body: html
    });
  });

  const result = await fetchPage(
    "https://example.com/article",
    { timeoutMs: 2000, maxBytes: 1024 * 1024, maxRedirects: 3 },
    { resolveHost: publicDns, requestImpl }
  );

  assert.equal(result.requestedUrl, "https://example.com/article");
  assert.equal(result.finalUrl, "https://example.com/article");
  assert.equal(result.statusCode, 200);
  assert.equal(result.contentType, "text/html");
  assert.equal(result.html, html);
  assert.ok(!Number.isNaN(Date.parse(result.fetchedAt)));

  assert.equal(calls.length, 1);
  assert.equal(calls[0].servername, "example.com");
  assert.equal(calls[0].headers.Host, "example.com");
  assert.equal(calls[0].headers["Accept-Encoding"], "identity");
});

test("pins the actual connection lookup to the validated IP address", async () => {
  const lookup = createPinnedLookup([{ address: "93.184.216.34", family: 4 }]);

  await new Promise((resolve, reject) => {
    lookup("example.com", {}, (err, address, family) => {
      if (err) return reject(err);
      assert.equal(address, "93.184.216.34");
      assert.equal(family, 4);
      resolve();
    });
  });

  await new Promise((resolve, reject) => {
    lookup("example.com", { all: true }, (err, records) => {
      if (err) return reject(err);
      assert.deepEqual(records, [{ address: "93.184.216.34", family: 4 }]);
      resolve();
    });
  });

  await new Promise((resolve) => {
    lookup("example.com", { family: 6 }, (err) => {
      assert.equal(err.code, "EAI_ADDRFAMILY");
      resolve();
    });
  });
});

test("prevents DNS rebinding by calling resolveHost once per hop and pinning its result", async () => {
  let dnsCalls = 0;
  const rebindingDns = async () => {
    dnsCalls += 1;
    if (dnsCalls === 1) {
      return [{ address: "93.184.216.34", family: 4 }];
    }
    return [{ address: "127.0.0.1", family: 4 }];
  };

  const { requestImpl, calls } = createMockTransport((options, _req, onResponse) => {
    options.lookup(options.hostname, {}, (err, address, family) => {
      assert.ifError(err);
      assert.equal(address, "93.184.216.34");
      assert.equal(family, 4);
      sendMockResponse(onResponse, {
        statusCode: 200,
        headers: { "content-type": "text/html" },
        body: "<p>Pinned IP used</p>"
      });
    });
  });

  const result = await fetchPage(
    "https://rebinding.example.com/",
    {},
    { resolveHost: rebindingDns, requestImpl }
  );

  assert.equal(dnsCalls, 1);
  assert.equal(calls.length, 1);
  assert.equal(result.html, "<p>Pinned IP used</p>");
});

test("follows redirects to public destinations and updates finalUrl", async () => {
  let hop = 0;
  const { requestImpl } = createMockTransport((_opts, _req, onResponse) => {
    hop += 1;
    if (hop === 1) {
      sendMockResponse(onResponse, {
        statusCode: 302,
        headers: { location: "https://docs.example.com/guide" }
      });
      return;
    }
    sendMockResponse(onResponse, {
      statusCode: 200,
      headers: { "content-type": "text/html" },
      body: "<p>Redirected page</p>"
    });
  });

  const result = await fetchPage(
    "https://example.com/start",
    {},
    { resolveHost: publicDns, requestImpl }
  );

  assert.equal(result.requestedUrl, "https://example.com/start");
  assert.equal(result.finalUrl, "https://docs.example.com/guide");
  assert.equal(result.html, "<p>Redirected page</p>");
});

test("blocks redirects to private destinations", async () => {
  const { requestImpl } = createMockTransport((_opts, _req, onResponse) => {
    sendMockResponse(onResponse, {
      statusCode: 302,
      headers: { location: "http://127.0.0.1/admin" }
    });
  });

  await assert.rejects(
    fetchPage("https://example.com/start", {}, { resolveHost: publicDns, requestImpl }),
    { code: "BLOCKED_DESTINATION" }
  );
});

test("rejects excessive redirects beyond maxRedirects", async () => {
  const { requestImpl } = createMockTransport((_opts, _req, onResponse) => {
    sendMockResponse(onResponse, {
      statusCode: 301,
      headers: { location: "https://example.com/loop" }
    });
  });

  await assert.rejects(
    fetchPage("https://example.com/loop", { maxRedirects: 3 }, { resolveHost: publicDns, requestImpl }),
    { code: "TOO_MANY_REDIRECTS" }
  );
});

test("rejects unsupported content types such as JSON and PDF", async () => {
  const { requestImpl } = createMockTransport((_opts, _req, onResponse) => {
    sendMockResponse(onResponse, {
      statusCode: 200,
      headers: { "content-type": "application/json" },
      body: '{"ok":true}'
    });
  });

  await assert.rejects(
    fetchPage("https://example.com/data.json", {}, { resolveHost: publicDns, requestImpl }),
    { code: "UNSUPPORTED_CONTENT_TYPE" }
  );
});

test("rejects upstream HTTP errors", async () => {
  const { requestImpl } = createMockTransport((_opts, _req, onResponse) => {
    sendMockResponse(onResponse, {
      statusCode: 503,
      headers: { "content-type": "text/html" },
      body: "<h1>Unavailable</h1>"
    });
  });

  await assert.rejects(
    fetchPage("https://example.com/down", {}, { resolveHost: publicDns, requestImpl }),
    { code: "UPSTREAM_HTTP_ERROR" }
  );
});

test("preserves HTTP status for permanent and exhausted transient upstream failures", async () => {
  for (const statusCode of [401, 403, 404, 410, 429, 503]) {
    const { requestImpl, calls } = createMockTransport((_opts, _req, onResponse) => {
      sendMockResponse(onResponse, {
        statusCode,
        headers: { "retry-after": "0" }
      });
    });

    await assert.rejects(
      fetchPage(
        `https://example.com/status-${statusCode}`,
        {},
        { resolveHost: publicDns, requestImpl }
      ),
      (error) => error.code === "UPSTREAM_HTTP_ERROR" && error.upstreamStatus === statusCode
    );
    assert.equal(calls.length, statusCode === 429 || statusCode === 503 ? 2 : 1);
  }
});

test("diagnostics distinguish an upstream HTTP status without logging the URL", async () => {
  const originalFlag = process.env.SMARTSLICE_DIAGNOSTICS;
  const originalInfo = console.info;
  const lines = [];
  console.info = (line) => lines.push(line);
  process.env.SMARTSLICE_DIAGNOSTICS = "true";

  const { requestImpl } = createMockTransport((_opts, _req, onResponse) => {
    sendMockResponse(onResponse, {
      statusCode: 403,
      headers: { "content-type": "text/html" },
      body: "<h1>Forbidden</h1>"
    });
  });

  try {
    await assert.rejects(
      fetchPage(
        "https://private-query.example/article?token=hidden",
        {},
        { resolveHost: publicDns, requestImpl, diagnostics: { requestId: "fetch-test" } }
      ),
      (error) => error.code === "UPSTREAM_HTTP_ERROR" && error.upstreamStatus === 403
    );

    assert.equal(lines.length, 1);
    const { elapsedMs, ...diagnostic } = JSON.parse(lines[0]);
    assert.deepEqual(diagnostic, {
      event: "fetch.result",
      requestId: "fetch-test",
      provider: "webpage",
      resultCount: 0,
      httpStatusCategory: "4xx",
      errorCategory: "upstream_http_403"
    });
    assert.ok(Number.isSafeInteger(elapsedMs));
    assert.doesNotMatch(lines[0], /private-query|token=hidden/);
  } finally {
    console.info = originalInfo;
    if (originalFlag === undefined) delete process.env.SMARTSLICE_DIAGNOSTICS;
    else process.env.SMARTSLICE_DIAGNOSTICS = originalFlag;
  }
});

test("diagnostics classify rejected content separately from upstream HTTP errors", async () => {
  const originalFlag = process.env.SMARTSLICE_DIAGNOSTICS;
  const originalInfo = console.info;
  const lines = [];
  console.info = (line) => lines.push(line);
  process.env.SMARTSLICE_DIAGNOSTICS = "true";

  const { requestImpl } = createMockTransport((_opts, _req, onResponse) => {
    sendMockResponse(onResponse, {
      statusCode: 200,
      headers: { "content-type": "application/pdf" },
      body: "%PDF"
    });
  });

  try {
    await assert.rejects(
      fetchPage(
        "https://example.com/report.pdf",
        {},
        { resolveHost: publicDns, requestImpl, diagnostics: { requestId: "content-type-test" } }
      ),
      { code: "UNSUPPORTED_CONTENT_TYPE" }
    );

    assert.equal(lines.length, 1);
    const diagnostic = JSON.parse(lines[0]);
    assert.equal(diagnostic.httpStatusCategory, "2xx");
    assert.equal(diagnostic.errorCategory, "unsupported_content_type");
  } finally {
    console.info = originalInfo;
    if (originalFlag === undefined) delete process.env.SMARTSLICE_DIAGNOSTICS;
    else process.env.SMARTSLICE_DIAGNOSTICS = originalFlag;
  }
});

test("aborts and rejects on timeout", async () => {
  const { requestImpl } = createMockTransport(() => {
    // Intentionally never respond
  });

  await assert.rejects(
    fetchPage("https://example.com/slow", { timeoutMs: 30 }, { resolveHost: publicDns, requestImpl }),
    { code: "UPSTREAM_TIMEOUT" }
  );
});

test("rejects oversized responses declared via Content-Length", async () => {
  const { requestImpl } = createMockTransport((_opts, _req, onResponse) => {
    sendMockResponse(onResponse, {
      statusCode: 200,
      headers: { "content-type": "text/html", "content-length": "5000" },
      body: "hello"
    });
  });

  await assert.rejects(
    fetchPage("https://example.com/big", { maxBytes: 1024 }, { resolveHost: publicDns, requestImpl }),
    { code: "RESPONSE_TOO_LARGE" }
  );
});

test("enforces streaming byte limit when Content-Length is missing", async () => {
  const { requestImpl } = createMockTransport((_opts, _req, onResponse) => {
    const res = new PassThrough();
    res.statusCode = 200;
    res.headers = { "content-type": "text/html" };
    onResponse(res);
    res.write("a".repeat(600));
    res.write("b".repeat(600));
    res.end();
  });

  await assert.rejects(
    fetchPage("https://example.com/stream", { maxBytes: 1000 }, { resolveHost: publicDns, requestImpl }),
    { code: "RESPONSE_TOO_LARGE" }
  );
});

test("enforces byte limit on decompressed gzip responses", async () => {
  const compressed = zlib.gzipSync(Buffer.from("x".repeat(2000), "utf8"));
  assert.ok(compressed.byteLength < 200, "Compressed payload should be small");

  const { requestImpl } = createMockTransport((_opts, _req, onResponse) => {
    sendMockResponse(onResponse, {
      statusCode: 200,
      headers: { "content-type": "text/html", "content-encoding": "gzip" },
      body: compressed
    });
  });

  await assert.rejects(
    fetchPage("https://example.com/zip-bomb", { maxBytes: 500 }, { resolveHost: publicDns, requestImpl }),
    { code: "RESPONSE_TOO_LARGE" }
  );
});

test("surfaces DNS resolution failure", async () => {
  await assert.rejects(
    fetchPage("https://missing.example.com", {}, {
      resolveHost: async () => {
        const err = new Error("ENOTFOUND");
        err.code = "ENOTFOUND";
        throw err;
      }
    }),
    { code: "DNS_RESOLUTION_FAILED" }
  );
});
