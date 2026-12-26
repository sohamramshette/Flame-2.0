# SmartSlice Phase 10.12 — Retrieval Recovery Report

## Authentication outcome

- Baseline HEAD: `bd7be93b4e56e6288ff3423eb34a9e89840c3cde`.
- The worktree was already dirty at preflight from earlier Phase 10.10/10.11 work and reports. The root `.env` is ignored and is not tracked.
- Backend startup uses `dotenv/config`; when started from the repository root, dotenv loads the root `.env`. No `backend/.env` or process-level `TAVILY_API_KEY` was present.
- Before this phase's correction, the provider read only `SEARCH_API_KEY`. The root `.env` had that legacy variable but no `TAVILY_API_KEY`.
- One minimal Tavily request using the existing effective local configuration returned **HTTP 401**, valid JSON, **0** results, in **723 ms**. The credential value was neither displayed nor logged. A 401 confirms rejection but cannot distinguish revoked, expired, or otherwise invalid credentials.
- Because authentication failed, live search/retrieval checks were stopped after that request.

## Search matrix and end-to-end retrieval

| Measurement | Phase 10.10 historical baseline | Phase 10.12 |
|---|---:|---:|
| Usable queries | 0/15 | NOT RUN — authentication rejected |
| Average result count | 0 | NOT MEASURED |
| Relevant result in top five | NOT JUDGED | NOT MEASURED |
| Average query latency | NOT RECORDED here | NOT MEASURED |
| Provider error distribution | Tavily 401 observed; 15/15 empty `/find` results | One minimal request: 401 |
| Source rejection distribution | NOT RECORDED | NOT MEASURED |

The exact Phase 10.10 15-query matrix was not repeated. No representative `/find → /inspect → /open` calls were made, so source correctness, answer coverage, token counts, fetch failures, and context quality are **NOT MEASURED** for this phase. No domains or result URLs were collected.

## Confirmed findings and correction

- **Confirmed configuration mismatch:** the provider did not read the requested `TAVILY_API_KEY` variable.
- Updated provider configuration to prefer `TAVILY_API_KEY` and fall back to the existing `SEARCH_API_KEY` name for backward compatibility.
- Added a deterministic test for precedence and fallback. Updated the sample environment and README accordingly.
- The root `.env` was not edited, displayed, or tracked. The existing credential remains rejected; the code change therefore does **not** restore authenticated search by itself.
- No BM25, ranking, table segmentation, tokenization, SSRF, DNS pinning, redirect, or fetch-limit behavior was changed.

## Regression verification

- `npm test`: **110/110 passed**, including the new environment-variable precedence/fallback test.
- `npm run build --workspace=frontend`: **passed**.
- Direct-URL and natural-language official `MODE=check`: **not run** in this phase because the authentication failure triggered the instruction to stop live retrieval testing. Phase 10.11 previously reported direct-URL check passed and natural-language check failed with `invalid_credentials`; those are prior-phase results, not a Phase 10.12 retest.
- `MODE=practice`: **not run**; authenticated discovery and end-to-end retrieval gates were not met.
- `MODE=final`: **not run**.
- No commit was created. The worktree contained unrelated-to-this-phase uncommitted Phase 10.10/10.11 work at preflight, so staging or committing broadly would have swept in prior changes.

## Remaining blocker and next step

Search cannot be validated until a valid Tavily credential is configured locally. Update the ignored root `.env` with a newly issued key under `TAVILY_API_KEY` (the legacy `SEARCH_API_KEY` remains supported as fallback); do not paste the key into chat. Then rerun the minimal authentication check first. Only after HTTP 200 and a usable result should the 15-query matrix and representative retrieval flow proceed. The practice benchmark remains gated on those results and the required committed checkpoint.
