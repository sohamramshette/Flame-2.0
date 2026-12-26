# SmartSlice Phase 8.1 — Frontend Architecture & Integration Plan

**Status:** Planning Complete (no dashboard code implemented; no backend files modified)  
**Runtime:** Node.js `v24.24.0` (LTS) | React `19.0.0` | Vite `6.4.6` | JavaScript (ESM, no TypeScript)

---

## 1. Existing Frontend Architecture Audit

### Dependencies ([frontend/package.json](file:///Users/nishant/Desktop/Flame-2.0/frontend/package.json))
- **Runtime:** `axios` (`^1.7.9`), `react` (`^19.0.0`), `react-dom` (`^19.0.0`)
- **Dev:** `@vitejs/plugin-react` (`^4.3.4`), `vite` (`^6.0.7`)
- **Routing:** None installed (single-page state-driven workflow is sufficient).
- **Styling:** Plain CSS in [index.css](file:///Users/nishant/Desktop/Flame-2.0/frontend/src/index.css) (176 lines covering only the Phase 1 health-check landing page).

### Vite Configuration ([frontend/vite.config.js](file:///Users/nishant/Desktop/Flame-2.0/frontend/vite.config.js))
- Dev server runs on port `5173`.
- Proxies **only `/api`** → `http://127.0.0.1:8787` (`changeOrigin: true`).
- **Gap:** Real `agent-search/1` endpoints are mounted at root `/find`, `/inspect`, and `/open` — NOT under `/api/*` (which still return `501 Not Implemented`). Phase 8.2 must add proxy rules for `/find`, `/inspect`, and `/open` in `vite.config.js` (note: `backend/src/app.js` does not register `cors()`, so proxying through Vite avoids CORS issues in dev without touching backend code).

### Existing Source Files & Key Findings

| File | Current State | Reuse / Action in Phase 8.2 |
|---|---|---|
| [main.jsx](file:///Users/nishant/Desktop/Flame-2.0/frontend/src/main.jsx) | Mounts `App.jsx` + `index.css` | Keep as-is |
| [App.jsx](file:///Users/nishant/Desktop/Flame-2.0/frontend/src/App.jsx) | Phase 1 health-check card; stale `"port 5000"` error text | Replace/refactor in Phase 8.2 to render `Header` + `Home` dashboard + compact health status |
| [index.css](file:///Users/nishant/Desktop/Flame-2.0/frontend/src/index.css) | Styles only for Phase 1 card | Extend with responsive dashboard tokens, grid, states, and mobile breakpoints |
| [api.js](file:///Users/nishant/Desktop/Flame-2.0/frontend/src/services/api.js) | Exports only `checkBackendHealth()` against `/api/health` | Keep `checkBackendHealth()`; add `findSources()`, `inspectPage()`, `openSlice()` calling root `/find`, `/inspect`, `/open` |
| [Home.jsx](file:///Users/nishant/Desktop/Flame-2.0/frontend/src/pages/Home.jsx) | Unused orphan; imports non-existent `findPages`, `inspectPage`, `openSlice` and expects legacy schemas | Refactor to match `agent-search/1` contracts and mount via `App.jsx` |
| [URLInput.jsx](file:///Users/nishant/Desktop/Flame-2.0/frontend/src/components/URLInput.jsx) | Controlled `<input type="url">` | Reuse inside `SearchForm` (optional direct-URL inspect shortcut) |
| [QueryInput.jsx](file:///Users/nishant/Desktop/Flame-2.0/frontend/src/components/QueryInput.jsx) | Controlled `<textarea>` | Reuse inside `SearchForm` |
| [ResultCard.jsx](file:///Users/nishant/Desktop/Flame-2.0/frontend/src/components/ResultCard.jsx) | Expects legacy `content_type`, `relevance_score`, `parent_headings`, `heading`, `reason` | Update into `SliceCard` / align with `/inspect` `outline[]` schema |
| [ContentPreview.jsx](file:///Users/nishant/Desktop/Flame-2.0/frontend/src/components/ContentPreview.jsx) | Expects legacy `surrounding_context`, `source_reference` | Update to render `/open` `{ slice_id, kind, content, date, warnings }` + selected source URL |
| [TokenStats.jsx](file:///Users/nishant/Desktop/Flame-2.0/frontend/src/components/TokenStats.jsx) | Pure display component taking `{ original, returned, reduction }` | Reuse directly with client-computed outline-sum vs. selected-slice totals |

---

## 2. Actual Backend API Contracts (`agent-search/1`)

All three root endpoints validate requests with Zod in [validateContract.js](file:///Users/nishant/Desktop/Flame-2.0/backend/src/utils/validateContract.js) and return standardized errors from [errorHandler.js](file:///Users/nishant/Desktop/Flame-2.0/backend/src/middleware/errorHandler.js):

```json
{ "error": { "code": "unsupported | blocked | not_found | internal", "message": "..." } }
```

### `POST /find` ([findController.js](file:///Users/nishant/Desktop/Flame-2.0/backend/src/controllers/findController.js))
- **Request:**
  ```json
  {
    "contract": "agent-search/1",
    "query": "string (non-empty, trimmed)",
    "role": "string | null",
    "freshness": null | { "max_age_days": 30 },
    "source": { "search_url": "string (optional)" }
  }
  ```
- **Response (`200`, `<= 65,536` bytes):**
  ```json
  {
    "results": [
      {
        "url": "https://example.com/docs",
        "title": "Example Docs",
        "date": "2026-12-20",
        "trust": 0.85,
        "why": "Benchmark search result matching ..."
      }
    ]
  }
  ```
  - `date` is `"YYYY-MM-DD"` or `null`. `trust` is `0.1`–`0.95`. `why` is `<= 300` chars.
  - Note: returns `{ "results": [] }` when no `source.search_url`, no direct URL in query, and no `SEARCH_PROVIDER` / `SEARCH_API_KEY` is configured.

### `POST /inspect` ([inspectController.js](file:///Users/nishant/Desktop/Flame-2.0/backend/src/controllers/inspectController.js))
- **Request:**
  ```json
  {
    "contract": "agent-search/1",
    "url": "https://example.com/docs",
    "query": "string"
  }
  ```
- **Response (`200`, `<= 65,536` bytes, up to `200` slices):**
  ```json
  {
    "outline": [
      {
        "slice_id": "slice-80ebb253362d",
        "kind": "section | table",
        "title": "CPU Time Limits",
        "tokens": 25
      }
    ],
    "warnings": [
      { "code": "other | partial", "detail": "string (<= 300 chars)" }
    ]
  }
  ```
  - `tokens` is the exact `js-tiktoken` (`cl100k_base`) count of the bounded slice content.

### `POST /open` ([openController.js](file:///Users/nishant/Desktop/Flame-2.0/backend/src/controllers/openController.js))
- **Request:**
  ```json
  {
    "contract": "agent-search/1",
    "url": "https://example.com/docs",
    "slice_id": "slice-80ebb253362d"
  }
  ```
- **Response (`200`, `<= 262,144` bytes):**
  ```json
  {
    "slice_id": "slice-80ebb253362d",
    "kind": "section | table",
    "content": "Standard Workers allow 50 ms CPU time...",
    "date": null,
    "warnings": [
      { "code": "other | partial", "detail": "string (<= 300 chars)" }
    ]
  }
  ```
  - Returns `404` (`code: "not_found"`) when `slice_id` does not exist on the page.

### `GET /api/health` ([health.routes.js](file:///Users/nishant/Desktop/Flame-2.0/backend/src/routes/health.routes.js))
- **Response (`200`):** `{ "success": true, "message": "SmartSlice API is running" }`

---

## 3. Proposed Folder Structure

```text
frontend/src/
├── main.jsx
├── App.jsx
├── index.css
├── pages/
│   └── Home.jsx                # Orchestrates Find → Inspect → Open state & layout
├── services/
│   └── api.js                  # checkBackendHealth, findSources, inspectPage, openSlice
├── utils/
│   └── tokenStats.js           # Client-side outline-sum vs. opened-slice savings math
└── components/
    ├── Header.jsx              # Brand bar + live backend health pill
    ├── SearchForm.jsx          # Query, optional role/freshness (max_age_days), optional direct URL
    ├── SourceCard.jsx          # Renders one /find result (title, url, date, trust, why) + Inspect button
    ├── SliceCard.jsx           # (or updated ResultCard.jsx) Renders one /inspect outline entry + Open button
    ├── ContentPreview.jsx      # Renders /open content, kind badge, source link, warnings
    ├── TokenStats.jsx          # Displays reduction %, 70% target badge, progress bar, token counts
    ├── LoadingState.jsx        # Accessible spinner/skeleton per active action (find/inspect/open)
    ├── ErrorMessage.jsx        # Normalized contract error banner with dismiss/retry support
    ├── QueryInput.jsx          # Existing reusable input (kept)
    └── URLInput.jsx            # Existing reusable input (kept)
```

---

## 4. Component Responsibilities

| Component | Key Props | Responsibility |
|---|---|---|
| `Header` | `healthStatus`, `onCheckHealth` | Top bar with SmartSlice branding, short tagline, and backend connectivity badge (`Idle` / `Checking` / `Connected` / `Unavailable`). |
| `SearchForm` | `query`, `url`, `role`, `maxAgeDays`, `searchUrl`, `busy`, `onChange`, `onFind`, `onDirectInspect` | Reuses `QueryInput` and `URLInput`; exposes optional `role` (`null` / `engineering` / `finance` / `security` / `legal`), `freshness` (`null` or integer `max_age_days`), and optional `source.search_url`. Supports either **Find Sources** (`POST /find`) or **Direct Inspect URL** (`POST /inspect`). |
| `SourceCard` | `source`, `active`, `disabled`, `onSelect` | Displays a `/find` result: `title`, `url`, `date` (or `"Undated"`), `trust` badge (`0–100%`), `why` explanation, and **Inspect** action. |
| `ContentPreview` | `opened`, `sourceUrl`, `sliceTitle` | Displays the `/open` result: `kind` badge (`SECTION` / `TABLE`), `slice_id`, exact `content` (preserving whitespace/table lines with `<pre>` or structured table text), `date`, clickable external source link (`rel="noopener noreferrer"`), and `warnings[]`. |
| `TokenStats` | `original`, `returned`, `reduction`, `label` | Displays measured reduction %, 70% hackathon target indicator, progress bar, and formatted `original` vs. `returned` token counts. |
| `LoadingState` | `message` | Accessible (`role="status"`, `aria-live="polite"`) loading indicator tailored to `find`, `inspect`, or `open`. |
| `ErrorMessage` | `error`, `onDismiss` | Displays structured `{ code, message }` API errors (`role="alert"`) with friendly hints for `blocked`, `unsupported`, `not_found`, and network failures. |

---

## 5. API Service Layer & Workflow

### Service Layer (`frontend/src/services/api.js`)
- Keep `healthClient` (`baseURL: "/api"`) for `checkBackendHealth()`.
- Add `contractClient` (`baseURL: "/"`, `timeout: 15000`, `Content-Type: "application/json"`) for:
  - `findSources({ query, role = null, freshness = null, searchUrl = "" })` → `POST /find`
  - `inspectPage({ url, query })` → `POST /inspect`
  - `openSlice({ url, slice_id })` → `POST /open`
- Centralize error normalization helper `normalizeApiError(error)` extracting `error.response.data.error.{ code, message }`, HTTP status fallback, or network unreachable message.

### Complete State & Integration Workflow

```text
User Input (query + optional role / max_age_days / search_url OR direct url)
   │
   ├─► [Find] POST /find  ──► sets sources[] (clears inspection, opened)
   │      └─► Empty []? Show clear hint (general search unconfigured; try direct URL or benchmark search_url)
   │
   ├─► Select SourceCard  ──► sets selectedUrl = source.url
   │
   ▼
[Inspect] POST /inspect { contract, url, query }
   │      └─► sets outline[] + inspectWarnings[] (clears opened)
   │
   ├─► Select SliceCard (outline item)
   │
   ▼
[Open] POST /open { contract, url, slice_id }
   │      └─► sets opened = { slice_id, kind, content, date, warnings }
   │
   ▼
Display ContentPreview + TokenStats (computed from outline[].tokens vs. selected slice.tokens)
```

### Token Savings Calculation (`frontend/src/utils/tokenStats.js`)
Because neither `/inspect` nor `/open` currently returns a full-page raw HTML token count:
- `outlineTokens` = sum of `slice.tokens` across all items in `/inspect`'s `outline[]` (exact `cl100k_base` sum of extracted slices).
- `selectedSliceTokens` = `selectedSlice.tokens` (guaranteed identical to `/open`'s `content` token count).
- `reductionPercent` = `outlineTokens > 0 ? Math.round(((outlineTokens - selectedSliceTokens) / outlineTokens) * 100) : 0`.

> **Important Display Distinction (Required for Phase 8.2):**  
> This metric is an **outline-relative token reduction** — **not** the true reduction compared against the entire raw webpage. `TokenStats` must:
> - Title/label the metric clearly as **"Outline-relative reduction"** (comparing **selected slice tokens** vs. **total extracted outline tokens**).
> - Include a subtle disclaimer note (e.g., *"Measured against extracted outline slices, not full raw webpage HTML."*).
> - Avoid presenting it as the official hackathon full-page `70%` target being met until a reliable full-page token-count measurement is added to the backend.

### React State Management (`Home.jsx`)
Simple `useState` hooks (no Redux/Zustand needed):
- Inputs: `query`, `url`, `role`, `maxAgeDays`, `searchUrl`
- Results: `sources`, `selectedUrl`, `outline`, `inspectWarnings`, `selectedSlice`, `opened`
- Async/UI: `busy` (`"" | "find" | "inspect" | "open"`), `error` (`null | { code, message }`), `health` (`{ status, message }`)

### Responsive Layout
- **Desktop (`>= 960px`):** Two-column CSS Grid (`380px` left input/sources rail, `1fr` right outline + opened preview + token stats).
- **Tablet / Mobile (`< 960px`):** Single-column stacked flow in workflow order (SearchForm → Sources → Outline → ContentPreview → TokenStats).

---

## 6. Dependencies Required

**None.** Existing `react`, `react-dom`, `axios`, and `vite` cover every requirement without introducing TypeScript, routers, or UI frameworks.

---

## 7. Implementation Sequence (Phase 8.2+)

1. **Vite proxy update:** Add `/find`, `/inspect`, and `/open` proxy entries targeting `http://127.0.0.1:8787` in [vite.config.js](file:///Users/nishant/Desktop/Flame-2.0/frontend/vite.config.js).
2. **Service & utils:** Expand [api.js](file:///Users/nishant/Desktop/Flame-2.0/frontend/src/services/api.js) with `findSources`, `inspectPage`, `openSlice`, and error normalization; add `src/utils/tokenStats.js`.
3. **Core UI components:** Create `Header`, `SearchForm`, `SourceCard`, `LoadingState`, `ErrorMessage`; align `ResultCard` (or `SliceCard`), `ContentPreview`, and `TokenStats` to `agent-search/1` fields.
4. **Dashboard page & mount:** Refactor [Home.jsx](file:///Users/nishant/Desktop/Flame-2.0/frontend/src/pages/Home.jsx) to wire the full `Find → Inspect → Open` flow; mount `Home` inside [App.jsx](file:///Users/nishant/Desktop/Flame-2.0/frontend/src/App.jsx) (fixing the stale `"port 5000"` message).
5. **Responsive styling:** Extend [index.css](file:///Users/nishant/Desktop/Flame-2.0/frontend/src/index.css) with clean dashboard layout, cards, badges, and `@media (max-width: 960px)` rules.
6. **Verify:** Run `npm test` (backend stays 82/82), `npm run build --workspace=frontend`, and manual live browser test against `http://localhost:5173`.

---

## 8. Potential Issues & Solutions

| Issue | Impact | Solution |
|---|---|---|
| Vite only proxies `/api` | `/find`, `/inspect`, `/open` return 404 or index.html in dev | Proxy `/find`, `/inspect`, `/open` to `http://127.0.0.1:8787` in `vite.config.js` |
| No CORS middleware on backend | Cross-origin requests fail if frontend hits `:8787` directly | Use relative paths via Vite proxy in dev (and same-origin/reverse proxy in prod) |
| General search unconfigured (`results: []`) | Users clicking Find with plain text see no results | Show helpful empty state explaining `SEARCH_PROVIDER` is unset and offering direct-URL / benchmark `search_url` input |
| Warnings are objects `{ code, detail }`, not strings | React crash (`Objects are not valid as a React child`) | Always render `warning.detail` with optional `warning.code` badge |
| No `original_tokens` in `/open` response | Cannot compute savings vs. raw HTML | Compute exact savings against sum of `/inspect` `outline[].tokens` and label clearly |
| Single-slice pages yield `0%` outline reduction | Misleading "Below 70% target" badge | Handle single-slice/zero-savings case clearly in `TokenStats` |
| Stale opened slice after new search/inspect | Wrong content shown for new query | Clear `opened` on every new `/inspect` and clear `outline` + `opened` on every new `/find` or source switch |

---

## 9. Phase 8.2 Readiness Verdict

**READY FOR PHASE 8.2**

The frontend workspace compiles cleanly on Node.js `v24.24.0`, has all required dependencies (`react`, `react-dom`, `axios`, `vite`), and backend Phases 1–7 expose stable, verified `agent-search/1` contracts. The exact mismatches in the legacy prototype files (`Home.jsx`, `ResultCard.jsx`, `ContentPreview.jsx`, `api.js`, `vite.config.js`) are fully mapped above and can be resolved cleanly in Phase 8.2 without modifying backend code.
