import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createInspectController } from "../src/controllers/inspectController.js";
import { createOpenController } from "../src/controllers/openController.js";
import { createExpandedSliceCache, expandRankedSlices } from "../src/services/sliceExpander.js";
import { rankSlices } from "../src/services/ranker.js";
import { countTokens } from "../src/services/tokenizer.js";

function makeSlice(pos, heading, content, opts = {}) {
  return {
    sliceId: opts.sliceId || `slice-${pos}`,
    sourceUrl: opts.sourceUrl || "https://example.com/doc",
    type: opts.type || "section",
    heading,
    headingPath: opts.headingPath || [heading],
    position: pos,
    content,
    charCount: content.length,
    wordCount: content.split(/\s+/).filter(Boolean).length
  };
}

test("expandRankedSlices merges two adjacent complementary sections for multi-part query", () => {
  const slices = [
    makeSlice(0, "CPU Time", "Workers on the Paid plan allow up to 30 seconds of CPU time."),
    makeSlice(1, "Memory", "Each Worker isolate has a memory limit of 128 MB.")
  ];
  const query = "Cloudflare Workers CPU time limit and memory limit on Paid plan";
  const ranked = rankSlices(query, slices);
  const expanded = expandRankedSlices(query, ranked, slices, {
    sourceUrl: "https://example.com/doc",
    expandedSliceCache: createExpandedSliceCache()
  });

  assert.equal(expanded.length, 1);
  assert.match(expanded[0].slice.content, /30 seconds/);
  assert.match(expanded[0].slice.content, /128 MB/);
});

test("expandRankedSlices skips irrelevant neighbor and merges only complementary section within distance", () => {
  const slices = [
    makeSlice(0, "Network Port", "Orion Database listens on default TCP port 5439."),
    makeSlice(1, "Storage Engine", "Uses WAL segments of 64 MB."),
    makeSlice(2, "Connection Pool", "The maximum connection pool limit is 250 connections per node.")
  ];
  const query = "Orion Database default port and maximum connection pool limit";
  const ranked = rankSlices(query, slices);
  const expanded = expandRankedSlices(query, ranked, slices, {
    sourceUrl: "https://example.com/doc",
    expandedSliceCache: createExpandedSliceCache()
  });

  assert.match(expanded[0].slice.content, /5439/);
  assert.match(expanded[0].slice.content, /250 connections/);
  assert.doesNotMatch(expanded[0].slice.content, /WAL segments/);
});

test("expandRankedSlices includes preceding relevant context (e.g., entity heading before table)", () => {
  const slices = [
    makeSlice(0, "Acme Corp Balance Sheet", "Acme Corp Balance Sheet", { type: "section" }),
    makeSlice(1, "Consolidated Balance Sheets", "| Item | Dec 31, 2024 |\n| --- | --- |\n| Cash | $4,820 million |", { type: "table" })
  ];
  const query = "Acme Corp 2024 cash balance sheet";
  const ranked = rankSlices(query, slices);
  const expanded = expandRankedSlices(query, ranked, slices, {
    sourceUrl: "https://example.com/doc",
    expandedSliceCache: createExpandedSliceCache()
  });

  assert.equal(expanded[0].slice.type, "table");
  assert.match(expanded[0].slice.content, /Acme Corp/);
  assert.match(expanded[0].slice.content, /\$4,820 million/);
});

test("expandRankedSlices respects strict token budgets and leaves oversized neighbors unmerged", () => {
  const bigText = "Memory limit details. ".repeat(300);
  const slices = [
    makeSlice(0, "CPU Time", "Paid plan CPU limit is 30 seconds."),
    makeSlice(1, "Memory", bigText)
  ];
  const query = "CPU time limit and memory limit";
  const ranked = rankSlices(query, slices);
  const expanded = expandRankedSlices(query, ranked, slices, {
    sourceUrl: "https://example.com/doc",
    maxMergedTokens: 200,
    expandedSliceCache: createExpandedSliceCache()
  });

  assert.equal(expanded.length, 2);
  assert.ok(countTokens(expanded[0].slice.content) <= 200);
});

test("expandRankedSlices deduplicates identical paragraphs and handles single-section/empty inputs", () => {
  const slices = [
    makeSlice(0, "Overview", "Shared disclaimer paragraph.\n\nCPU limit is 30 seconds."),
    makeSlice(1, "Limits", "Shared disclaimer paragraph.\n\nMemory limit is 128 MB.")
  ];
  const query = "CPU limit and memory limit";
  const ranked = rankSlices(query, slices);
  const expanded = expandRankedSlices(query, ranked, slices, {
    sourceUrl: "https://example.com/doc",
    expandedSliceCache: createExpandedSliceCache()
  });

  const occurrences = expanded[0].slice.content.match(/Shared disclaimer paragraph\./g) || [];
  assert.equal(occurrences.length, 1);
  assert.deepEqual(expandRankedSlices(query, [], []), []);
  assert.equal(expandRankedSlices("single", [ranked[0]], [slices[0]]).length, 1);
});

test("expandRankedSlices produces deterministic slice IDs and caches expanded slices cleanly", () => {
  const cache = createExpandedSliceCache();
  const slices = [
    makeSlice(0, "CPU Time", "Paid plan allows 30 seconds of CPU time.", { sliceId: "slice-cpu", sourceUrl: "https://example.com/limits" }),
    makeSlice(1, "Memory", "Each isolate has a 128 MB memory limit.", { sliceId: "slice-mem", sourceUrl: "https://example.com/limits" })
  ];
  const query = "CPU time and memory limit";
  const ranked = rankSlices(query, slices);

  const res1 = expandRankedSlices(query, ranked, slices, { sourceUrl: "https://example.com/limits", expandedSliceCache: cache });
  const res2 = expandRankedSlices(query, ranked, slices, { sourceUrl: "https://example.com/limits", expandedSliceCache: cache });

  assert.equal(res1[0].slice.sliceId, res2[0].slice.sliceId);
  const cached = cache.get("https://example.com/limits", res1[0].slice.sliceId);
  assert.ok(cached);
  assert.match(cached.content, /30 seconds/);
  assert.match(cached.content, /128 MB/);
});
