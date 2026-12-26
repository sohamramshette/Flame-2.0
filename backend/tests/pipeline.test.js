import test from "node:test";
import assert from "node:assert/strict";
import { parsePage } from "../src/services/parser.js";
import { segmentContent } from "../src/services/segmenter.js";
import { rankDocuments } from "../src/services/ranker.js";
import { countTokens, measureReduction } from "../src/services/tokenizer.js";

const filler = "This general background explains the history, common terminology, and broad overview of the subject for readers. ";
const html = `<!doctype html><html><head><title>Product handbook</title></head><body>
<nav>Navigation unrelated links</nav><script>ignore this code</script>
<main><article><h1>Product handbook</h1>
${Array.from({ length: 24 }, (_, index) => `<section><h2>Background topic ${index}</h2><p>${filler.repeat(8)}</p></section>`).join("")}
<section><h2>Minimum memory requirement</h2><p>The product requires 8 GB of RAM for installation.</p></section>
<section><h2>Supported configurations</h2><table><thead><tr><th>Edition</th><th>Memory</th></tr></thead><tbody><tr><td>Standard</td><td>8 GB RAM</td></tr></tbody></table></section>
</article></main><footer>Footer clutter should not appear</footer></body></html>`;

test("extraction removes clutter, keeps table headers, ranks the answer, and measures reduction", () => {
  const page = parsePage(html, "https://example.com/handbook");
  const slices = segmentContent(page.contentHtml, page.title);
  const ranked = rankDocuments("minimum memory RAM requirement", slices.map((slice) => `${slice.heading} ${slice.content}`));
  const selected = slices[ranked[0].index];

  assert.equal(selected.heading, "Minimum memory requirement");
  assert.match(selected.content, /8 GB of RAM/);
  assert.doesNotMatch(page.text, /Footer clutter|Navigation unrelated|ignore this code/);

  const tableSlice = slices.find((slice) => slice.content_type === "table");
  assert.match(tableSlice.content, /\| Edition \| Memory \|/);
  assert.match(tableSlice.content, /Standard/);

  const originalTokens = countTokens(page.text);
  const returnedTokens = countTokens(JSON.stringify({
    url: "https://example.com/handbook",
    heading: selected.heading,
    content: selected.content,
    source_reference: { url: "https://example.com/handbook", section: selected.heading }
  }));
  const reduction = measureReduction(originalTokens, returnedTokens);
  assert.ok(reduction >= 70, `Expected >=70% reduction, measured ${reduction.toFixed(2)}%`);
});
