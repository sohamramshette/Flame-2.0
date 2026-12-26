# SmartSlice Phase 10.14 — Retrieval Recovery Report

## Authentication gate and baseline

- Requested baseline commit: `f85613e` (`f85613e58368f690def19eb38ca62a6a86d2e23a`); the commit object remains available.
- Current HEAD is `bd7be93b4e56e6288ff3423eb34a9e89840c3cde`. The worktree is **not clean relative to HEAD** because the prior checkpoint was undone at the user's request. Tracked changes match the requested baseline; seven files that were added by that commit are present as untracked files and their content hashes match the baseline. No changes were reset or discarded.
- Root `.env` is Git-ignored and untracked.
- The adapter selects `TAVILY_API_KEY` first, with `SEARCH_API_KEY` as a backward-compatible fallback. The root `.env` defines only the legacy variable; neither variable was inherited from the process environment. The effective variable was `SEARCH_API_KEY`.

Exactly one minimal Tavily request was made:

| Effective variable | HTTP status | Latency | Valid JSON | Results |
|---|---:|---:|---|---:|
| `SEARCH_API_KEY` | 200 | 898 ms | Yes | 1 |

## 15-query search matrix

All requests used the original Phase 10.10 queries through local `/find`. All returned HTTP 200 and non-empty result lists. No search request was empty or failed. The provider diagnostics reported HTTP category `2xx` for all 15. Mean result count was **9.8** (147 total); mean `/find` latency was **1,413 ms**, median **1,491 ms**. This compares with the prior **0/15** baseline.

The source assessment below is based on result titles/domains and top-five position, not a full-page relevance judgment. “Partial/weak” indicates topical results with indirect, low-authority, mirror, or mismatched-product sources.

| # | Query | Results | ms | Top-five source evidence and title-level assessment |
|---:|---|---:|---:|---|
| 1 | `Node.js fetch API documentation` | 9 | 1786 | Node.js fetch tutorials/guides appeared; topical, but mostly third-party sources. |
| 2 | `Saskatchewan population change 2016 Canadian census` | 10 | 1452 | Statistics Canada provincial census material appeared in the top five; relevant official source. |
| 3 | `France bronze medals Barcelona 1992 Olympics` | 10 | 1618 | Official Olympics medal table appeared at rank 5; relevant source, not top-ranked. |
| 4 | `Ukraine total medals Sydney 2000 Olympics` | 10 | 1491 | Ukraine Olympic pages appeared, including a task-specific third-party article; relevant but authority varies. |
| 5 | `Microsoft 2023 10-K goodwill` | 10 | 1677 | SEC 2023 10-K appeared at rank 1; relevant primary source. |
| 6 | `Statistics Canada 2016 census population Saskatchewan official table` | 10 | 1514 | Saskatchewan government and Statistics Canada sources appeared; relevant official sources. |
| 7 | `Wikipedia 2016 Canadian census Saskatchewan` | 10 | 1268 | Top results were Saskatchewan locality articles, not the requested census subject; poor match. |
| 8 | `W3C HTML table specification header cells` | 10 | 1583 | W3C table tutorial/specification material appeared at ranks 2–5; relevant official sources. |
| 9 | `Cloudflare Workers CPU time limits` | 10 | 969 | Cloudflare Workflows limits ranked first (product mismatch); a Workers CPU changelog appeared at rank 5. Partial match. |
| 10 | `RFC 9110: HTTP Semantics` | 10 | 1035 | IETF Datatracker result ranked first with the RFC title; relevant official protocol material. |
| 11 | `Tavily search API` | 10 | 967 | Tavily Help appeared at rank 5; relevant official result, but lower-ranked than third-party pages. |
| 12 | `What was the percentage population change in Saskatchewan between the 2011 and 2016 Canadian censuses according to official Statistics Canada data?` | 10 | 2360 | Saskatchewan government and Statistics Canada sources appeared; relevant official sources. |
| 13 | `Cloudflare Workers limits` | 10 | 311 | A Cloudflare docs repository mirror and Workflows/preview results appeared; partial, mixed-quality match. |
| 14 | `2023 Microsoft Corporation Form 10-K annual report` | 10 | 1275 | Third-party/mirrored filing copies appeared; no SEC result in the top five. Relevant topic, weaker provenance. |
| 15 | `MDN HTTP 429 Too Many Requests` | 8 | 1888 | MDN pages appeared, including Japanese-locale official pages; topical, but English official result placement was weak. |

The provider filtered **three credential-bearing result URLs** across the matrix; no invalid-syntax, unsupported-scheme, or duplicate rejections were recorded. Those rejected URLs were not included in results.

## Authenticated `/find → /inspect → /open` measurements

For each case, the selected source was an actual returned result. Rank is its `/find` position. The top-ranked inspected slice was opened first. Fetch status details came from opt-in diagnostics; no protection was bypassed.

| Case | Selected source (rank) | `/inspect` outcome | `/open` and tokens | Evidence / diagnosis |
|---|---|---|---|---|
| A1-18 — Saskatchewan census table | Statistics Canada, Province of Saskatchewan page (3) | HTTP 502; diagnostics identify upstream HTTP 403 | No slice opened | Fetch was denied by the source; extraction/fact coverage unavailable. |
| A1-20 — France, Barcelona 1992 | Olympics.com medal table (5) | HTTP 504; diagnostic timeout after about 10 s | No slice opened | Source fetch timed out; no fact coverage available. |
| A1-21 — Ukraine, Sydney 2000 | Grokipedia task-specific page (3) | HTTP 200; 33 slices | Rank 1 `Weightlifting`: 558 tokens; expected total absent. Rank 5 `Bronze`: 547 tokens; expected total of 23 present. Also opened rank 19 `Medal Highlights` (166 tokens), rank 8 `Gold` (390), and rank 12 `Silver` (744). | The fact was extracted, but the top slice missed it; opening the lower-ranked Bronze slice recovered it. This is evidence of a ranking/selection miss on this page, not a table-slicing diagnosis. The source is not primary. |
| W3C table headers | W3C WAI Tables Tutorial (2) | HTTP 200; 2 slices | Rank 1 `Tables Tutorial`: 395 tokens; opened successfully | Expected `<th>` header-cell guidance appeared in the opened content. Successful official-source retrieval. |
| Microsoft 2023 10-K | SEC filing (1) | HTTP 502; diagnostics identify upstream HTTP 403 | No slice opened | Fetch was denied by the source; extraction/fact coverage unavailable. |
| Cloudflare Workers limits (ambiguous) | Cloudflare preview-host limits page (5) | HTTP 502; diagnostics identify DNS resolution failure | No slice opened | Returned preview hostname did not resolve; no fact coverage available. |

Across these six cases, all six preferred sources were present in `/find` results, at ranks 1–5. Four fetches failed (two upstream 403s, one timeout, one DNS failure). Two pages were inspected successfully. The first opened slice contained the expected evidence in one of those two flows (W3C); Ukraine required opening a lower-ranked slice. Across successful opens, token counts matched `/inspect`; no truncation warnings or excessive-context failures were observed. Benchmark-wide missing-fact or excessive-context rates were not measured.

## Official checks and regression verification

- Official direct-URL `MODE=check` with `https://example.com/`: **passed**.
- Official natural-language `MODE=check` with `W3C WAI tables tutorial header cells`: **passed**.
- `npm test`: **111/111 passed**.
- `npm run build --workspace=frontend`: **passed**.
- `git diff --check` against the requested baseline: **passed**.
- `MODE=practice`: **not run**. The official runner requires participant details or a private resume handle. No resume handle was configured, and private contact information was not sent to the benchmark service.
- `MODE=final`: **not run**.

Phase 10.8 remains the latest practice benchmark result: **5/55 solved**, including **37 `missing_fact`** failures. No Phase 10.14 practice score or failure distribution is available, and no performance improvement is claimed.

## Evidence-supported next priority

Search authentication is restored through the existing legacy variable, and discovery returned results for all 15 probes. Remaining failures are now separable: specific upstream 403/timeouts/DNS errors, mixed source authority/relevance, and a demonstrated slice-ranking miss on A1-21. Preserve current BM25 and segmentation settings. The next targeted engineering step should be a deterministic replay fixture for the Ukraine page/query showing the Bronze slice at rank 5 despite an aggregate-medal query; evaluate a narrowly scoped relevance correction only against that replay. Separately, retain source-fetch failures as observed upstream outcomes rather than weakening fetch or SSRF protections.

No commit was created.
