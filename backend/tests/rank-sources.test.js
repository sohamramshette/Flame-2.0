import test from "node:test";
import assert from "node:assert/strict";
import { rankSources } from "../src/utils/rankSources.js";

test("rankSources weights title higher than snippet and breaks ties deterministically", () => {
  const candidates = [
    {
      url: "https://example.com/a",
      title: "General Overview",
      snippet: "Mentions Workers paid plan in passing.",
      date: null,
      sourcePosition: 0
    },
    {
      url: "https://example.com/b",
      title: "Cloudflare Workers Paid Plan",
      snippet: "Details about billing.",
      date: null,
      sourcePosition: 1
    }
  ];

  const ranked = rankSources(candidates, { query: "Workers paid plan" });
  assert.equal(ranked[0].result.url, "https://example.com/b");
  assert.ok(ranked[0].result.trust >= 0 && ranked[0].result.trust <= 1);
  assert.ok(ranked[0].result.why.length <= 300);
});

test("rankSources adjusts ordering by role without failing on unknown roles", () => {
  const candidates = [
    {
      url: "https://example.com/pricing",
      title: "Workers Pricing and Billing",
      snippet: "Paid plan monthly cost and billing terms.",
      date: null,
      sourcePosition: 0
    },
    {
      url: "https://example.com/docs/limits",
      title: "Workers Runtime Configuration and Limits",
      snippet: "Engineering SDK guide for runtime limits.",
      date: null,
      sourcePosition: 1
    }
  ];

  const fin = rankSources(candidates, { query: "Workers", role: "finance" });
  assert.equal(fin[0].result.url, "https://example.com/pricing");

  const eng = rankSources(candidates, { query: "Workers", role: "engineering" });
  assert.equal(eng[0].result.url, "https://example.com/docs/limits");

  const unknownRole = rankSources(candidates, { query: "Workers", role: "astronaut" });
  assert.equal(unknownRole.length, 2);
});

test("rankSources respects freshness max_age_days with injected clock and never fabricates dates", () => {
  const fixedNow = Date.parse("2025-03-01T00:00:00Z");
  const candidates = [
    {
      url: "https://example.com/old",
      title: "Workers Update",
      snippet: "Release notes.",
      date: "2024-01-01",
      sourcePosition: 0
    },
    {
      url: "https://example.com/recent",
      title: "Workers Update",
      snippet: "Release notes.",
      date: "2025-02-20",
      sourcePosition: 1
    },
    {
      url: "https://example.com/undated",
      title: "Workers Update",
      snippet: "Release notes.",
      date: null,
      sourcePosition: 2
    }
  ];

  const ranked = rankSources(candidates, {
    query: "Workers Update",
    freshness: { max_age_days: 30 },
    now: () => fixedNow
  });

  assert.equal(ranked[0].result.url, "https://example.com/recent");
  assert.equal(ranked[0].result.date, "2025-02-20");
  assert.equal(ranked[1].result.url, "https://example.com/undated");
  assert.equal(ranked[1].result.date, null);
  assert.equal(ranked[2].result.url, "https://example.com/old");
});
