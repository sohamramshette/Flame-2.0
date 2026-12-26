import test from "node:test";
import assert from "node:assert/strict";
import { buildSearchDocument, tokenizeText } from "../src/utils/buildSearchDocument.js";

test("tokenizeText preserves technical identifiers, versions, dates, and Unicode", () => {
  const tokens = tokenizeText("Release v2.4.1 fixes CVE-2025-12345 for model-X100 on 2025-02-14 (RFC 9110, café)");

  assert.ok(tokens.includes("v2.4.1"));
  assert.ok(tokens.includes("cve-2025-12345"));
  assert.ok(tokens.includes("model-x100"));
  assert.ok(tokens.includes("2025-02-14"));
  assert.ok(tokens.includes("9110"));
  assert.ok(tokens.includes("café"));
});

test("buildSearchDocument applies field weights without mutating the slice", () => {
  const slice = {
    heading: "Configuration",
    headingPath: ["Docs", "Configuration"],
    content: "Network timeout setting.",
    blocks: [
      { type: "table", caption: "Timeouts", headers: ["Variable", "Default"], rows: [] }
    ]
  };
  const snapshot = JSON.stringify(slice);

  const doc = buildSearchDocument(slice, { pageTitle: "SmartSlice Manual" });
  assert.equal(JSON.stringify(slice), snapshot);
  // headingWeight (3) + headingPathWeight (2) = 5 for "configuration"
  assert.equal(doc.frequencies.get("configuration"), 5);
  // tableHeaderWeight (2) for "variable"
  assert.equal(doc.frequencies.get("variable"), 2);
  // pageTitleWeight (1) for "manual"
  assert.equal(doc.frequencies.get("manual"), 1);
});
