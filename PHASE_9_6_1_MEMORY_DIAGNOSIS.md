# SmartSlice Phase 9.6.1 — Memory Retention Diagnosis

**Date:** 2026-12-26  
**Runtime:** Node.js `v24.24.0` (LTS)  
**Diagnosis Script:** [diagnose-memory.js](file:///Users/nishant/Desktop/Flame-2.0/backend/scripts/diagnose-memory.js)  
**Raw JSON Data:** [memory-diagnosis-results.json](file:///Users/nishant/Desktop/Flame-2.0/backend/scripts/memory-diagnosis-results.json)  
**Production Code Changes:** None (no lifecycle leak found)

---

## 1. Object Lifecycle & Cleanup Verification

Reviewed `extractContent.js`, `extractBlocks.js`, `segmenter.js`, `pagePipeline.js`, and `pageCache.js`:
- `dom.window.close()` runs unconditionally inside a `finally` block in [extractContent.js](file:///Users/nishant/Desktop/Flame-2.0/backend/src/services/extractContent.js).
- Readability's HTML string is immediately parsed into plain JavaScript block objects via `extractBlocks()` — **no DOM nodes, `window`, or `document` references are stored in slices or cache entries**.
- `pageCache.js` stores defensive `structuredClone()` copies of plain JSON-serializable objects only and deletes `inFlight` entries in `finally`.
- Failed extractions propagate out through `finally` without populating the cache.

---

## 2. Three-Trial Controlled Experiment (`node --expose-gc`)

Each trial processed `20` medium cached pages + `100` transient large pages → `cache.clear()` → `100` transient large pages → `cache.clear()` (`220` pages/trial, **`660` total pages**). Each snapshot settled the event loop and ran `3` forced `global.gc()` cycles (`setImmediate` + `gc()` × 3).

| Trial | Baseline Heap (MB) | After Clear 1 Heap (MB) | Final Heap (MB) | Baseline RSS (MB) | After Clear 1 RSS (MB) | Final RSS (MB) |
|---|---:|---:|---:|---:|---:|---:|
| **Trial 1** | `34.2` | `41.4` | **`41.6`** | `137.4` | `545.8` | `550.2` |
| **Trial 2** | `41.4` | `41.6` | **`39.9`** | `550.2` | `552.5` | `552.3` |
| **Trial 3** | `39.7` | `38.7` | **`38.8`** | `552.3` | `553.8` | **`540.6`** |

**Result:** Live `heapUsed` **did not grow** — it plateaued completely flat (`38.8–41.6 MB`) across `660` pages and actually decreased slightly between Trial 1 (`41.6 MB`) and Trial 3 (`38.8 MB`).

---

## 3. Controlled Isolation (`100` Large Pages Each)

| Isolation Test | Heap Delta (MB) | RSS Delta (MB) |
|---|---:|---:|
| Without JSDOM (`cleanHtml` + `extractBlocks` + `segmentContent`) | `+0.2` | `+0.1` |
| JSDOM + `dom.window.close()` only | `+2.3` | `+0.3` |

Both paths are clean and bounded once the event loop settles and GC completes.

---

## 4. Why Phase 9.5 (`1.19 GB` RSS) and Phase 9.6 (`287 MB` Heap) Looked Elevated

1. **Phase 9.6 (`287.3 MB` heapUsed):** Phase 9.6 called a **single synchronous `global.gc()`** immediately after `100` transient large pages without yielding to the event loop (`setImmediate`). With proper settling + 3 GC cycles, heap drops right back to **`~39 MB`**.
2. **Phase 9.5 (`1,187 MB` RSS):** **Peak allocator high-water mark**, not a leak. Parsing 12 massive real webpages (including 100k-token RFC 9110 and Node.js HTTP API docs) in a single process spiked peak RSS; V8/libuv/macOS malloc retains freed pages as warm allocator reserve even after live heap returns to `~39 MB`. Notice in Trial 1 → 3 above, RSS jumped from `137 MB` → `550 MB` once during Trial 1 and then stayed completely flat (`540–553 MB`) across Trials 2 and 3.

---

## 5. Root-Cause Confidence & Decision

- **Root-cause confidence:** **High** — confirmed across `3` trials (`660` pages) + `200` isolated pages.
- **Unbounded memory leak present?** **No.**
- **Production code change / `linkedom` migration needed?** **No.** Prematurely replacing `jsdom@31.3.0` is unnecessary and would add compatibility risk without solving a leak.

## 6. Reproducible Command

```bash
nvm use 24
node --expose-gc backend/scripts/diagnose-memory.js
```

## 7. Recommendations

- Keep the existing `jsdom` + Readability implementation unchanged for the hackathon.
- In production deployments with tight container memory limits, cap Node heap (`--max-old-space-size`) or run behind a standard process supervisor if handling many concurrent multi-megabyte documents.
