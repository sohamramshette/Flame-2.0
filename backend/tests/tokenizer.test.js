import test from "node:test";
import assert from "node:assert/strict";
import { getEncoding } from "js-tiktoken";
import { countTokens, TOKEN_ENCODING_NAME } from "../src/services/tokenizer.js";

const referenceEncoding = getEncoding(TOKEN_ENCODING_NAME);

test("countTokens handles empty strings and matches cl100k_base exactly", () => {
  assert.equal(countTokens(""), 0);
  assert.equal(countTokens(null), 0);
  assert.equal(countTokens(undefined), 0);

  const samples = [
    "Hello SmartSlice world!",
    "const result = await fetchPage('https://example.com');",
    "| Quarter | Revenue |\n| --- | --- |\n| Q1 | $12 million |",
    "Café résumé Zürich 日本語テスト 🚀"
  ];

  for (const sample of samples) {
    assert.equal(countTokens(sample), referenceEncoding.encode(sample).length);
  }
});

test("countTokens is deterministic across repeated calls and rejects non-strings", () => {
  const text = "Repeated deterministic tokenization check.";
  assert.equal(countTokens(text), countTokens(text));
  assert.throws(() => countTokens(12345), { code: "INVALID_TOKEN_INPUT" });
});
