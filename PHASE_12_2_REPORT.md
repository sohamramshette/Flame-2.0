# SmartSlice Phase 12.2 — Evidence Packaging & Adaptive Source Recovery Report

**Date:** 2026-12-27  
**Baseline Production Checkpoint:** `b4bbb2f` (`10/55` official `MODE=practice`)  
**Experimental Practice Run ID:** `ab5af0a6-8715-45b6-a195-2ee71703bdbf` *(rolled back)*

---

## 1. First-Slice Failure Diagnosis (42-Task Corpus)

- Out of `38` answerable tasks: `27` had complete required evidence in rank 1 (`r1Complete: 27`), `5` had evidence split across adjacent short sections (`T12`, `T13`, `T14`, `H11`, `H12`), `0` had complete answer in ranks 2–5 with `0` in rank 1 (`r2to5HasAnswer: 0`), and `1` had a `0`-score rank-1 slice (`T10`).

---

## 2. Independent Ablations (22 Dev + 26 Held-Out Tasks)

Added 6 difficult held-out cases in `backend/tests/fixtures/phase12-2/difficultHeldOutCorpus.js` (`D01`–`D06`) and evaluated `backend/scripts/ablate-phase12-2.js`:

| Variant | Dev (22) | Held-Out (26) | First-Slice Cov (Held-Out) | Source Access (Held-Out) | Avg Tokens |
| --- | ---: | ---: | ---: | ---: | ---: |
| **A. Baseline (`b4bbb2f`)** | `18/22 (0.8182)` | `22/26 (0.8462)` | `0.8333` | `0.8611` | `51` |
| **B. Adjacent Section Merge (`<=180` tok)** | `21/22 (0.9545)` | `25/26 (0.9615)` | `0.8986` | `0.8611` | `57` |
| **C. Adaptive Preflight (`9..12` on `0` accessible)** | `18/22 (0.8182)` | `23/26 (0.8846)` | `0.8768` | `0.8889` | `52` |
| **D. Combined (B + C)** | `21/22 (0.9545)` | `26/26 (1.0000)` | `0.9420` | `0.8889` | `58` |

- **Segmenter check:** Merging consecutive sections in `segmenter.js` broke 5 existing regression tests (`segmenter.test.js`, `phase9-3-quality.test.js`, `e2e-flow.test.js`, `phase11-5-evidence.test.js`) that require distinct heading slices, so `segmenter.js` was kept at `b4bbb2f`.
- **Adaptive recovery check:** Adaptive preflight (`9..12` when initial 8 yield `0` accessible HTML) passed `138/138` backend tests and all offline evaluations.

---

## 3. Official `MODE=practice` Comparison & Rollback

| Metric | Phase 12.0 (`b4bbb2f`, `4fdc49b9...`) | Phase 12.2 (`ab5af0a6...`) | Delta |
| --- | ---: | ---: | ---: |
| **Solved Tasks** | **`10 / 55`** | `7 / 55` | **`-3` (Regression)** |
| **Inspect HTTP 200 / Total** | `220 / 250` (`233` app-ok) | `217 / 250` (`232` app-ok) | `-3` |
| **Unsupported Content Failures** | `8` | `6` | `-2` |
| **Upstream HTTP / DNS Failures** | `8` / `0` | `11` / `1` | `+3` / `+1` |
| **Per-Slice `/open` Tokens** | Median `313` / Avg `388.42` | Median `313` / Avg `383.32` | `-5.1` avg |
| **`/find` Avg Latency** | **`3338.31 ms`** | `4082.76 ms` | **`+744.45 ms`** |
| **Contract Violations / Crashes** | `0` | `0` | Clean |

**Decision:** Because the live `MODE=practice` run regressed (`10/55 -> 7/55`) and increased `/find` latency (`+744.45 ms`), `discoveryService.js` was **rolled back to `b4bbb2f`**, preserving the `10/55` production implementation. Verified `137 / 137` backend tests pass after rollback.
