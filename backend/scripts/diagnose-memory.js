import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { parsePage } from "../src/services/parser.js";
import { extractContent } from "../src/services/extractContent.js";
import { segmentContent } from "../src/services/segmenter.js";
import { cleanHtml } from "../src/utils/cleanHtml.js";
import { extractBlocks } from "../src/utils/extractBlocks.js";
import { createPageCache } from "../src/services/pageCache.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_PATH = path.join(__dirname, "memory-diagnosis-results.json");

const mb = (b) => Number((b / (1024 * 1024)).toFixed(1));

async function settleAndGc() {
  for (let i = 0; i < 3; i += 1) {
    await new Promise((r) => setImmediate(r));
    if (typeof global.gc === "function") global.gc();
  }
  const m = process.memoryUsage();
  return {
    rssMb: mb(m.rss),
    heapUsedMb: mb(m.heapUsed),
    heapTotalMb: mb(m.heapTotal),
    externalMb: mb(m.external),
    arrayBuffersMb: mb(m.arrayBuffers)
  };
}

const sampleMedium = `<!doctype html><html><head><title>Medium</title></head><body><main><h1>Medium</h1>${Array.from(
  { length: 15 },
  (_, i) => `<h2>Section ${i}</h2><p>Paragraph ${i}: ${"smartslice extraction test ".repeat(15)}</p>`
).join("")}</main></body></html>`;

const sampleLarge = `<!doctype html><html><head><title>Large</title></head><body><main><h1>Large</h1>${Array.from(
  { length: 80 },
  (_, i) => `<h2>Section ${i}</h2><p>Paragraph ${i}: ${"lorem ipsum dolor sit amet ".repeat(30)}</p>`
).join("")}</main></body></html>`;

async function runFullLifecycleTrial(trialNum) {
  const cache = createPageCache({ maxEntries: 100 });
  const snapshots = [];
  let processed = 0;

  const snap = async (label) => {
    const mem = await settleAndGc();
    snapshots.push({ label, processed, cacheEntries: cache.stats().size, ...mem });
  };

  await snap("baseline");

  for (let i = 0; i < 20; i += 1) {
    const url = `https://diag.example/med-${trialNum}-${i}`;
    const parsed = parsePage(sampleMedium, url);
    const extracted = extractContent(parsed);
    const slices = segmentContent(extracted);
    cache.set(url, { extracted, slices });
    processed += 1;
  }
  await snap("after_20_medium_cached");

  for (let i = 0; i < 100; i += 1) {
    const url = `https://diag.example/lg1-${trialNum}-${i}`;
    const parsed = parsePage(sampleLarge, url);
    const extracted = extractContent(parsed);
    segmentContent(extracted);
    processed += 1;
  }
  await snap("after_100_transient_large_1");

  cache.clear();
  await snap("after_clear_1");

  for (let i = 0; i < 100; i += 1) {
    const url = `https://diag.example/lg2-${trialNum}-${i}`;
    const parsed = parsePage(sampleLarge, url);
    const extracted = extractContent(parsed);
    segmentContent(extracted);
    processed += 1;
  }
  await snap("after_100_transient_large_2");

  cache.clear();
  await snap("final_after_clear_2");

  return { trial: trialNum, snapshots };
}

async function runControlledIsolation() {
  // Component A: Cheerio/cleanHtml/extractBlocks/segmentContent (NO JSDOM)
  const noJsdomStart = await settleAndGc();
  for (let i = 0; i < 100; i += 1) {
    const cleaned = cleanHtml(sampleLarge);
    const blocks = extractBlocks(cleaned, `https://iso.example/n-${i}`);
    segmentContent({ finalUrl: `https://iso.example/n-${i}`, title: "Large", blocks });
  }
  const noJsdomEnd = await settleAndGc();

  // Component B: JSDOM + dom.window.close() ONLY (NO Readability, NO Cheerio)
  const jsdomOnlyStart = await settleAndGc();
  for (let i = 0; i < 100; i += 1) {
    const dom = new JSDOM(sampleLarge, { url: `https://iso.example/j-${i}` });
    dom.window.close();
  }
  const jsdomOnlyEnd = await settleAndGc();

  return {
    withoutJsdom100Large: {
      start: noJsdomStart,
      end: noJsdomEnd,
      heapDeltaMb: Number((noJsdomEnd.heapUsedMb - noJsdomStart.heapUsedMb).toFixed(1)),
      rssDeltaMb: Number((noJsdomEnd.rssMb - noJsdomStart.rssMb).toFixed(1))
    },
    jsdomOnly100Large: {
      start: jsdomOnlyStart,
      end: jsdomOnlyEnd,
      heapDeltaMb: Number((jsdomOnlyEnd.heapUsedMb - jsdomOnlyStart.heapUsedMb).toFixed(1)),
      rssDeltaMb: Number((jsdomOnlyEnd.rssMb - jsdomOnlyStart.rssMb).toFixed(1))
    }
  };
}

async function main() {
  const trials = [];
  for (let t = 1; t <= 3; t += 1) {
    trials.push(await runFullLifecycleTrial(t));
  }
  const isolation = await runControlledIsolation();

  const report = {
    generatedAt: new Date().toISOString(),
    nodeVersion: process.version,
    trials,
    isolation
  };

  await fs.writeFile(OUT_PATH, JSON.stringify(report, null, 2), "utf8");
  console.log("=== TRIAL SUMMARIES ===");
  for (const tr of trials) {
    const first = tr.snapshots[0];
    const clear1 = tr.snapshots[3];
    const final = tr.snapshots[5];
    console.log(
      `Trial ${tr.trial}: baseline(rss=${first.rssMb}, heap=${first.heapUsedMb}) -> after_clear_1(rss=${clear1.rssMb}, heap=${clear1.heapUsedMb}) -> final(rss=${final.rssMb}, heap=${final.heapUsedMb})`
    );
  }
  console.log("\n=== CONTROLLED ISOLATION (100 large pages each) ===");
  console.log(JSON.stringify(isolation, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
