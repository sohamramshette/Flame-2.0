import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { fetchPage, getFetchConfig } from "../src/services/fetchPage.js";
import { rankSources } from "../src/utils/rankSources.js";
import { rankSlices } from "../src/services/ranker.js";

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

test("getFetchConfig defaults FETCH_MAX_BYTES to 4 MiB and stays bounded", () => {
  const cfg = getFetchConfig();
  assert.equal(cfg.maxBytes, 4194304);
});

test("fetchPage does not retry permanent 403 error and sends descriptive User-Agent", async () => {
  let calls = 0;
  let seenUa = "";
  await assert.rejects(
    () =>
      fetchPage(
        "https://example.com/forbidden",
        {},
        {
          resolveHost: async () => PUBLIC_IP,
          requestImpl: makeMockRequest((opts, cb) => {
            calls += 1;
            seenUa = opts.headers["User-Agent"];
            const res = new PassThrough();
            res.statusCode = 403;
            res.headers = {};
            cb(res);
            res.end();
          })
        }
      ),
    /403/
  );
  assert.equal(calls, 1);
  assert.ok(seenUa.includes("SmartSlice/1.0"));
});

test("fetchPage retries transient 503 once and succeeds", async () => {
  let calls = 0;
  const page = await fetchPage(
    "https://example.com/flaky",
    { timeoutMs: 5000 },
    {
      resolveHost: async () => PUBLIC_IP,
      requestImpl: makeMockRequest((_opts, cb) => {
        calls += 1;
        const res = new PassThrough();
        if (calls === 1) {
          res.statusCode = 503;
          res.headers = { "retry-after": "0" };
          cb(res);
          res.end();
          return;
        }
        res.statusCode = 200;
        res.headers = { "content-type": "text/html" };
        cb(res);
        res.end("<html><body><p>Recovered</p></body></html>");
      })
    }
  );
  assert.equal(calls, 2);
  assert.ok(page.html.includes("Recovered"));
});

test("rankSources favors primary official source and first-hand measurement over listicle and reviews", () => {
  const ranked = rankSources(
    [
      {
        url: "https://shop.example/reviews/widget",
        title: "Widget Recall Notice",
        snippet: "Widget recall notice reported in customer reviews.",
        sourcePosition: 0
      },
      {
        url: "https://blog.example/top-10-job-queues",
        title: "Top 10 Job Queues",
        snippet: "Job queue comparison list for developers.",
        sourcePosition: 1
      },
      {
        url: "https://eng.example/job-queue-benchmark",
        title: "Job Queue Latency Benchmark",
        snippet: "First-hand measured latency p95 throughput experiment methodology for job queue.",
        sourcePosition: 2
      },
      {
        url: "https://www.cpsc.gov/recall/widget",
        title: "Official Widget Recall Notice",
        snippet: "Official government recall notice for widget.",
        sourcePosition: 3
      }
    ],
    { query: "widget recall notice job queue", role: "engineering" }
  );

  const urls = ranked.map((r) => r.result.url);
  assert.ok(
    urls.indexOf("https://www.cpsc.gov/recall/widget") <
      urls.indexOf("https://shop.example/reviews/widget")
  );
  assert.ok(
    urls.indexOf("https://eng.example/job-queue-benchmark") <
      urls.indexOf("https://blog.example/top-10-job-queues")
  );
});

test("rankSlices boosts exact quoted phrase and down-ranks review heading vs official notice", () => {
  const slices = [
    {
      heading: "Customer Reviews",
      headingPath: ["Product", "Customer Reviews"],
      content: "Official recall notice: send your item back immediately.",
      position: 1
    },
    {
      heading: "Safety Notice",
      headingPath: ["Product", "Safety Notice"],
      content: "Official recall notice issued for batch 2026-A only.",
      position: 2
    }
  ];
  const ranked = rankSlices('"official recall notice" 2026', slices);
  assert.equal(ranked[0].slice.heading, "Safety Notice");
  // Review slice must still remain present and accessible
  assert.equal(ranked.length, 2);
});
