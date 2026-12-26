# SmartSlice Phase 9.1 — Official Flame Benchmark Validation

**Date:** 2026-12-26  
**Code Changes:** None (no contract violations found)

---

## 1. Environment Information

- **OS:** macOS
- **Node.js:** `v24.24.0` (LTS, via `nvm use 24`)
- **npm:** `11.21.3`
- **Backend:** Express `5.1.0` on `127.0.0.1:8787` (dev server) and `127.0.0.1:8789` (official `MODE=check`)
- **Frontend:** React `19.0.0` + Vite `6.4.6`
- **Contract:** `agent-search/1`

---

## 2. Official Documentation Reviewed

- Reviewed `https://hack.produck.dev/flame/benchmark` (contract `agent-search/1`, endpoints `/find`, `/inspect`, `/open`, response size limits `65536` / `65536` / `262144`, dynamic benchmark domains `*.sites.hack.produck.dev`, Node.js 22+ requirement).
- Reviewed official starter script downloaded from `https://hack.produck.dev/flame/run-benchmark.sh` (`9,739` bytes, `246` lines).

---

## 3. Official Script Inspection Results

- **Present in repository root?** No (downloaded to scratch directory for inspection before running).
- **Dependencies:** Bash and Node.js `22+` (checked explicitly in script line 45).
- **Safety / Execution Mode:** In `MODE=check` (default), the script stays **100% local**, starts `ENGINE_CMD` in a separate process group on a free `PORT`, calls `POST /find`, `POST /inspect`, and `POST /open`, enforces byte limits and JSON schema assertions, and cleanly terminates the server on exit. It never contacts `https://bench.hack.produck.dev` in `check` mode.
- **Official `MODE=check` Execution Result:**
  ```text
  MODE=check PORT=8789 QUERY="https://example.com/" ENGINE_CMD="PORT=8789 node backend/src/server.js" bash run-benchmark.sh
  ```
  Output:
  ```text
  SmartSlice API listening on http://127.0.0.1:8789
  Engine smoke check passed.
  ```
  **Exit code:** `0` (**PASS**).

---

## 4. Compliance Checklist (`agent-search/1`)

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1 | Contract identifier (`agent-search/1`) | PASS | Enforced by `validateContract.js` and accepted by official `run-benchmark.sh` `MODE=check`. |
| 2 | Request schemas (`/find`, `/inspect`, `/open`) | PASS | Validated with Zod; invalid/missing fields rejected with HTTP `400`. |
| 3 | Response schemas (`/find`, `/inspect`, `/open`) | PASS | Verified via live HTTP tests and official `MODE=check`. |
| 4 | Required and optional fields | PASS | `role`, `freshness` nullable; optional `source.search_url` supported. |
| 5 | Field data types | PASS | `slice_id` string, `content` string, `warnings` array, `tokens` integer, `trust` number `0.1`–`0.95`. |
| 6 | Error response format | PASS | Standardized `{ error: { code, message } }` with `unsupported`, `blocked`, `not_found`, `internal`. |
| 7 | HTTP status codes | PASS | `200` valid, `400` invalid/blocked, `404` unknown `slice_id`. |
| 8 | Maximum response sizes (`64 KiB` / `64 KiB` / `256 KiB`) | PASS | Enforced by `discoveryService.js`, `inspectController.js`, `openController.js`, and verified by `run-benchmark.sh`. |
| 9 | Slice ID behavior | PASS | Deterministic SHA-256 IDs; exact lookup on `/open`; `404 not_found` on mismatch. |
| 10 | Token counting | PASS | Exact `js-tiktoken` (`cl100k_base`) matching `/inspect` and `/open`. |
| 11 | URL validation | PASS | Invalid syntax, non-HTTP(S) schemes, credentials, and non-standard ports rejected. |
| 12 | SSRF protection | PASS | Localhost (`127.0.0.1:8787`) and private IP (`10.0.0.1`) rejected with `400 blocked`; DNS pinning & redirect checks pass unit tests. |
| 13 | Benchmark `source.search_url` behavior | PASS | Verified via automated backend tests (no silent fallback on failure). |
| 14 | Live general web search provider | NOT TESTED | `SEARCH_PROVIDER` / `SEARCH_API_KEY` are unset; returns `{"results":[]}` cleanly. |
| 15 | Remote benchmark run (`practice` / `final`) | NOT TESTED | Not executed against `https://bench.hack.produck.dev/v1/runs`. |

---

## 5. API Endpoint Verification Results (`http://127.0.0.1:8787`)

| Endpoint & Case | HTTP | Bytes | Actual Response Body |
|---|---|---|---|
| `GET /api/health` | `200` | `54` | `{"success":true,"message":"SmartSlice API is running"}` |
| `POST /find` (valid query, unconfigured provider) | `200` | `14` | `{"results":[]}` |
| `POST /find` (empty query `""`) | `400` | `93` | `{"error":{"code":"unsupported","message":"Invalid query: query must be a non-empty string."}}` |
| `POST /find` (direct URL `https://example.com/`) | `200` | `171` | `{"results":[{"url":"https://example.com/","title":"example.com","date":null,"trust":0.65,"why":"Direct public URL from query matching https, example.com, example, com."}]}` |
| `POST /inspect` (valid `https://example.com/`) | `200` | `115` | `{"outline":[{"slice_id":"slice-dc8d80d920ff","kind":"section","title":"Example Domain","tokens":28}],"warnings":[]}` |
| `POST /inspect` (invalid URL `not-a-url`) | `400` | `83` | `{"error":{"code":"unsupported","message":"A valid HTTP or HTTPS URL is required."}}` |
| `POST /inspect` (localhost `http://127.0.0.1:8787/`) | `400` | `108` | `{"error":{"code":"blocked","message":"Only standard public HTTP (80) and HTTPS (443) ports are permitted."}}` |
| `POST /inspect` (private IP `http://10.0.0.1/`) | `400` | `84` | `{"error":{"code":"blocked","message":"The URL address is not publicly accessible."}}` |
| `POST /inspect` (missing `query`) | `400` | `110` | `{"error":{"code":"unsupported","message":"Invalid query: Invalid input: expected string, received undefined"}}` |
| `POST /open` (valid `slice-dc8d80d920ff`) | `200` | `245` | `{"slice_id":"slice-dc8d80d920ff","kind":"section","content":"This domain is for use in documentation examples without needing permission. This is not a service; avoid relying on it for testing and monitoring purposes.","date":null,"warnings":[]}` |
| `POST /open` (invalid `slice-invalid-999`) | `404` | `57` | `{"error":{"code":"not_found","message":"No such slice."}}` |
| `POST /open` (missing `slice_id`) | `400` | `113` | `{"error":{"code":"unsupported","message":"Invalid slice_id: Invalid input: expected string, received undefined"}}` |

---

## 6. Security Verification Results

- Localhost (`http://127.0.0.1:8787/`): Blocked (`400`, `code: "blocked"`).
- Private IP (`http://10.0.0.1/`): Blocked (`400`, `code: "blocked"`).
- Invalid URL (`not-a-url`): Rejected (`400`, `code: "unsupported"`).
- DNS pinning, redirect blocking, streaming byte limits, and gzip byte limits: All verified passing in `tests/validate-url.test.js` and `tests/fetch-page.test.js`.

---

## 7. Existing Test Results

Executed with `node v24.24.0`:
- **Baseline:** 82 passing tests.
- **Current Run (`npm test`):** **82 tests — 82 passed, 0 failed, 0 skipped** (`1221.4 ms`). Matches baseline cleanly.

---

## 8. Frontend Build Results

Executed with `node v24.24.0`:
- **`npm run build --workspace=frontend`:** **PASS** (Vite `v6.4.6`, 101 modules transformed)
  - `dist/index.html`: `0.48 kB` (gzip `0.32 kB`)
  - `dist/assets/index-DWFqYfJB.css`: `11.63 kB` (gzip `2.98 kB`)
  - `dist/assets/index-CyvDiAog.js`: `309.01 kB` (gzip `99.08 kB`)
  - Built in `371 ms`

---

## 9. Code Changes

None. Zero confirmed contract violations were found.

---

## 10. Remaining Issues

- Live general web search (`SEARCH_PROVIDER=tavily` + `SEARCH_API_KEY`) is not configured in this environment.
- Official `MODE=practice` / `MODE=final` runs against `https://bench.hack.produck.dev/v1/runs` were not executed.

---

## 11. Final Verdict

**PARTIALLY PASS**

SmartSlice passed **all** local `agent-search/1` contract checks, all 82/82 backend tests, the frontend production build, SSRF checks, and the **official `run-benchmark.sh` `MODE=check`** (`Engine smoke check passed.`). It is marked `PARTIALLY PASS` solely because live general search provider queries (unconfigured) and remote `practice`/`final` benchmark runs were not tested.
