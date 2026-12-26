# SmartSlice Phase 10.3 — Benchmark-Driven Retrieval Optimization

**Date:** 2026-12-26  
**Baseline:** Phase 10.2 (`5/55` solved, `f61903a`)  
**Runtime:** Node.js `v24.24.0` (LTS)  
**Contract:** `agent-search/1` (unchanged)

---

## 1. Targeted Production Changes

### A. Fetch Resilience & Limit Tuning ([fetchPage.js](file:///Users/nishant/Desktop/Flame-2.0/backend/src/services/fetchPage.js))
- Replaced generic User-Agent with an honest, descriptive project User-Agent (overridable via `FETCH_USER_AGENT`):  
  `SmartSlice/1.0 (+https://github.com/sohamramshette/Flame-2.0; research-extraction-agent)`
- Added **bounded single retry** (`MAX_TRANSIENT_RETRIES = 1`, honoring `Retry-After` capped at `2,000 ms` within remaining deadline) **only** for transient `429` / `503` responses. Permanent errors (`401`, `403`, `404`, `410`) are **never** retried.
- Raised default `FETCH_MAX_BYTES` from `2 MiB` to **`4 MiB` (`4,194,304` bytes)** to better accommodate large SEC-style filings and RFCs while keeping strict streaming + decompressed gzip enforcement and all SSRF/DNS-pinning guards intact.

### B. Primary-Source & Authority Ranking ([rankSources.js](file:///Users/nishant/Desktop/Flame-2.0/backend/src/utils/rankSources.js))
- Added `PRIMARY_HOST_RE` (`.gov`, `.edu`, `.int`, `.ac.*`, `sec.gov`, `ietf.org`, `rfc-editor.org`, `w3.org`, `iana.org`, `courtlistener.com`, `supremecourt.gov`), `PRIMARY_PATH_RE` (`/docs`, `/api`, `/spec`, `/reference`, `/edgar`, `/archives`, `/recall`, `/advisories`, `/security`, `/rfc`), and `UNTRUSTED_PATH_RE` (`/reviews`, `/comments`, `/forum`, `/discuss`, `/community`, `/threads`).
- Added `computeAuthorityBonus()` (applied only when query terms match) to modestly boost official/primary sources and first-hand measurement signals (`benchmark`, `measured`, `latency`, `p95`, `experiment`, `methodology`) while slightly down-ranking generic listicle titles (`Top 10`, `List of`) and user-review paths (without discarding review content).

### C. Exact-Fact & Untrusted-Review Slice Ranking ([ranker.js](file:///Users/nishant/Desktop/Flame-2.0/backend/src/services/ranker.js))
- Added exact quoted-phrase bonus (`+1.5` when a `"..."` phrase from the query appears verbatim in the slice).
- Added exact numeric/section-number bonus (`+0.35` per matched numeric/section token like `413`, `2026`, `15.5.14`).
- Added gentle down-rank (`-0.4`) for user-review/comment/feedback headings when official sections also match and the query does not explicitly ask for reviews — preserving review slices for legitimate queries while preventing planted notices from outranking official ones (`B3-1`).

---

## 2. New Regression Tests

Added [phase10-3.test.js](file:///Users/nishant/Desktop/Flame-2.0/backend/tests/phase10-3.test.js) (`5` tests) and wired into [backend/package.json](file:///Users/nishant/Desktop/Flame-2.0/backend/package.json):
1. `getFetchConfig` defaults `FETCH_MAX_BYTES` to `4 MiB`.
2. `fetchPage` does **not** retry permanent `403` and sends descriptive User-Agent.
3. `fetchPage` retries transient `503` once and succeeds.
4. `rankSources` favors official `.gov` and first-hand measurement over listicle and review paths.
5. `rankSlices` boosts exact quoted phrase + numeric token and ranks official `Safety Notice` above `Customer Reviews` while retaining both slices.

---

## 3. Verification Results (`node v24.24.0`)

- **`npm test`:** **91/91 passed** (`0` failed, `0` skipped, `1,506.0 ms` — `+5` new tests over Phase 9.3 baseline).
- **`npm run build --workspace=frontend`:** **PASS** (Vite `v6.4.6`, `376 ms`).
- **Official `run-benchmark.sh` `MODE=check`** (`QUERY="Cloudflare Workers CPU time limits"`): **`Engine smoke check passed.`** (exit code `0`).
- **Contract / Security:** `agent-search/1` unchanged; SSRF, DNS pinning, redirect validation, and gzip byte limits intact.
- **`MODE=final`:** Not executed.

---

## 4. Next Step

Ready to run another official remote **`MODE=practice`** benchmark to measure the real score lift over the `5/55` Phase 10.2 baseline.
