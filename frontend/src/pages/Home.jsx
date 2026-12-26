import { useState } from "react";
import { checkBackendHealth, findSources, inspectPage, openSlice } from "../services/api.js";
import ContentPreview from "../components/ContentPreview.jsx";
import QueryInput from "../components/QueryInput.jsx";
import ResultCard from "../components/ResultCard.jsx";
import TokenStats from "../components/TokenStats.jsx";
import URLInput from "../components/URLInput.jsx";

function isValidHttpUrl(raw) {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export default function Home() {
  // Backend health check state (preserved from Phase 1)
  const [healthStatus, setHealthStatus] = useState("idle");
  const [healthMessage, setHealthMessage] = useState("Not checked");

  // Step 1: Find state
  const [query, setQuery] = useState("");
  const [searchUrl, setSearchUrl] = useState("");
  const [role, setRole] = useState("");
  const [freshnessDays, setFreshnessDays] = useState("");
  const [findResults, setFindResults] = useState([]);
  const [hasSearched, setHasSearched] = useState(false);

  // Step 2: Inspect state
  const [targetUrl, setTargetUrl] = useState("");
  const [inspection, setInspection] = useState(null); // { url, outline, warnings }

  // Step 3: Open state
  const [selectedSlice, setSelectedSlice] = useState(null);
  const [opened, setOpened] = useState(null);

  // Shared UI state
  const [busy, setBusy] = useState(""); // "" | "find" | "inspect" | "open"
  const [error, setError] = useState("");

  async function handleCheckHealth() {
    setHealthStatus("loading");
    setHealthMessage("Checking...");
    try {
      const data = await checkBackendHealth();
      setHealthStatus("success");
      setHealthMessage(data?.message || "SmartSlice API is running");
    } catch (err) {
      setHealthStatus("error");
      setHealthMessage(
        err.response?.data?.message || "Backend unreachable at 127.0.0.1:8787"
      );
    }
  }

  async function handleFind(event) {
    event.preventDefault();
    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      setError("Please enter a question to search.");
      return;
    }

    const trimmedSearchUrl = searchUrl.trim();
    if (trimmedSearchUrl && !isValidHttpUrl(trimmedSearchUrl)) {
      setError("Optional source search URL must be a valid http:// or https:// URL.");
      return;
    }

    // Clear stale inspection and opened-content data on new search
    setBusy("find");
    setError("");
    setHasSearched(false);
    setFindResults([]);
    setInspection(null);
    setSelectedSlice(null);
    setOpened(null);

    try {
      const freshness = freshnessDays
        ? { max_age_days: Number(freshnessDays) }
        : null;

      const data = await findSources({
        query: trimmedQuery,
        role: role.trim() || null,
        freshness,
        sourceUrl: trimmedSearchUrl
      });
      setFindResults(data.results);
      setHasSearched(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  async function runInspect(urlToInspect) {
    const cleanUrl = urlToInspect.trim();
    if (!isValidHttpUrl(cleanUrl)) {
      setError("Please provide a valid http:// or https:// webpage URL to inspect.");
      return;
    }

    // Clear stale inspection & opened slice before inspecting new URL
    setBusy("inspect");
    setError("");
    setTargetUrl(cleanUrl);
    setInspection(null);
    setSelectedSlice(null);
    setOpened(null);

    try {
      const data = await inspectPage({
        url: cleanUrl,
        query: query.trim()
      });
      setInspection({
        url: cleanUrl,
        outline: data.outline,
        warnings: data.warnings
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  function handleInspectSubmit(event) {
    event.preventDefault();
    runInspect(targetUrl);
  }

  async function handleOpenSlice(slice) {
    if (!inspection?.url || busy === "find" || busy === "inspect") {
      return;
    }

    setBusy("open");
    setError("");
    setSelectedSlice(slice);
    setOpened(null);

    try {
      const data = await openSlice({
        url: inspection.url,
        slice_id: slice.slice_id
      });
      setOpened(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  const totalOutlineTokens = inspection
    ? inspection.outline.reduce((sum, item) => sum + (Number(item.tokens) || 0), 0)
    : 0;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">S</span>
          <div>
            <span className="brand-name">SmartSlice</span>
            <span className="brand-sub">agent-search/1 · Find → Inspect → Open</span>
          </div>
        </div>

        <div className="health-bar">
          <span className={`status-pill status-${healthStatus}`} title={healthMessage}>
            {healthStatus === "idle" && "API: Not checked"}
            {healthStatus === "loading" && "API: Checking..."}
            {healthStatus === "success" && "API: Connected"}
            {healthStatus === "error" && "API: Unavailable"}
          </span>
          <button
            type="button"
            className="health-button"
            onClick={handleCheckHealth}
            disabled={healthStatus === "loading"}
          >
            Check Health
          </button>
        </div>
      </header>

      <main className="dashboard">
        <section className="intro-banner">
          <p className="eyebrow">HACK THE FLAME 2.0 · WEBPAGE EXTRACTION FOR AI AGENTS</p>
          <h1>Retrieve only the section that answers your question.</h1>
          <p className="intro-copy">
            Discover candidate pages, inspect their structured outline with measured{" "}
            <code>cl100k_base</code> token counts, and open only the exact slice you need.
          </p>
        </section>

        {error && (
          <div className="error-banner" role="alert">
            <strong>Error:</strong> {error}
          </div>
        )}

        <TokenStats
          discoveredCount={findResults.length}
          sliceCount={inspection?.outline.length || 0}
          totalOutlineTokens={totalOutlineTokens}
          selectedTokens={opened ? (selectedSlice?.tokens ?? null) : null}
        />

        <div className="workflow-grid">
          {/* STEP 1: FIND */}
          <section className="panel" aria-labelledby="step-find-title">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">STEP 01 · FIND</p>
                <h2 id="step-find-title">Discover Sources</h2>
              </div>
              <span className="step-badge">01</span>
            </div>

            <form className="stack-form" onSubmit={handleFind}>
              <QueryInput value={query} onChange={setQuery} />

              <URLInput
                id="source-search-url"
                label="Source Search URL"
                hint="optional"
                value={searchUrl}
                onChange={setSearchUrl}
                placeholder="https://example.com/search"
                required={false}
              />

              <div className="compact-row">
                <label className="field-label compact-col" htmlFor="role-select">
                  <span>Role</span>
                  <select
                    id="role-select"
                    className="text-field"
                    value={role}
                    onChange={(event) => setRole(event.target.value)}
                  >
                    <option value="">Any (null)</option>
                    <option value="engineering">Engineering</option>
                    <option value="finance">Finance</option>
                    <option value="security">Security</option>
                    <option value="legal">Legal</option>
                  </select>
                </label>

                <label className="field-label compact-col" htmlFor="freshness-select">
                  <span>Freshness</span>
                  <select
                    id="freshness-select"
                    className="text-field"
                    value={freshnessDays}
                    onChange={(event) => setFreshnessDays(event.target.value)}
                  >
                    <option value="">Any (null)</option>
                    <option value="7">Last 7 days</option>
                    <option value="30">Last 30 days</option>
                    <option value="365">Last 365 days</option>
                  </select>
                </label>
              </div>

              <button
                type="submit"
                className="button button-primary"
                disabled={Boolean(busy)}
              >
                {busy === "find" ? "Searching sources..." : "Find Sources"}
              </button>
            </form>

            <div className="panel-results">
              {busy === "find" && (
                <p className="loading-note">Querying /find for ranked sources...</p>
              )}

              {!busy && hasSearched && findResults.length === 0 && (
                <div className="empty-state">
                  <p>No sources returned for this query.</p>
                  <span>
                    Tip: Include a public URL directly in your question (e.g.{" "}
                    <code>https://example.com/</code>), provide a Source Search URL, or inspect a
                    page directly in Step 02.
                  </span>
                </div>
              )}

              {findResults.length > 0 && (
                <div className="candidate-list">
                  <p className="list-caption">
                    Ranked results ({findResults.length}) — click one to inspect:
                  </p>
                  {findResults.map((result) => (
                    <button
                      type="button"
                      key={result.url}
                      className={`candidate-card${
                        inspection?.url === result.url ? " is-selected" : ""
                      }`}
                      onClick={() => runInspect(result.url)}
                      disabled={Boolean(busy)}
                    >
                      <div className="candidate-top">
                        <span className="candidate-title">{result.title}</span>
                        <span className="trust-badge">
                          Trust {Math.round((result.trust || 0) * 100)}%
                        </span>
                      </div>
                      <span className="candidate-url">{result.url}</span>
                      {result.date && <span className="candidate-date">Date: {result.date}</span>}
                      {result.why && <span className="candidate-why">{result.why}</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* STEP 2: INSPECT */}
          <section className="panel" aria-labelledby="step-inspect-title">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">STEP 02 · INSPECT</p>
                <h2 id="step-inspect-title">Page Outline</h2>
              </div>
              <span className="step-badge">02</span>
            </div>

            <form className="inline-url-form" onSubmit={handleInspectSubmit}>
              <URLInput
                id="inspect-url"
                label="Webpage URL to inspect"
                value={targetUrl}
                onChange={setTargetUrl}
                placeholder="https://example.com/"
                required
              />
              <button
                type="submit"
                className="button button-secondary"
                disabled={Boolean(busy)}
              >
                {busy === "inspect" ? "Inspecting..." : "Inspect URL"}
              </button>
            </form>

            <div className="panel-results">
              {busy === "inspect" && (
                <p className="loading-note">Fetching and segmenting webpage via /inspect...</p>
              )}

              {!busy && !inspection && (
                <div className="empty-state">
                  <p>No page inspected yet.</p>
                  <span>
                    Select a search result from Step 01 or enter a public URL above to view its
                    section outline.
                  </span>
                </div>
              )}

              {inspection && (
                <>
                  <p className="inspected-url">
                    Inspected: <span>{inspection.url}</span>
                  </p>

                  {inspection.warnings.length > 0 && (
                    <div className="warnings-list">
                      {inspection.warnings.map((w, idx) => (
                        <p className="warning-message" key={`${w.code}-${idx}`}>
                          <strong>[{w.code}]</strong> {w.detail}
                        </p>
                      ))}
                    </div>
                  )}

                  {inspection.outline.length === 0 ? (
                    <div className="empty-state">
                      <p>No extractable slices found on this page.</p>
                    </div>
                  ) : (
                    <div className="slice-list">
                      {inspection.outline.map((slice) => (
                        <ResultCard
                          key={slice.slice_id}
                          slice={slice}
                          active={selectedSlice?.slice_id === slice.slice_id}
                          disabled={Boolean(busy)}
                          onOpen={() => handleOpenSlice(slice)}
                        />
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </section>

          {/* STEP 3: OPEN */}
          <section className="panel" aria-labelledby="step-open-title">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">STEP 03 · OPEN</p>
                <h2 id="step-open-title">Selected Extract</h2>
              </div>
              <span className="step-badge">03</span>
            </div>

            <div className="panel-results">
              {busy === "open" && (
                <p className="loading-note">Retrieving exact slice via /open...</p>
              )}

              {!busy && !opened && (
                <div className="empty-state">
                  <p>No slice opened yet.</p>
                  <span>
                    {inspection
                      ? "Click “Open slice” on any item in Step 02 to retrieve its content."
                      : "Inspect a page first, then choose a slice to open."}
                  </span>
                </div>
              )}

              {opened && (
                <ContentPreview opened={opened} sourceUrl={inspection?.url || ""} />
              )}
            </div>
          </section>
        </div>
      </main>

      <footer className="footer">
        <span>SmartSlice · Hack the Flame 2.0</span>
        <span>Official agent-search/1 workflow · BM25 ranking · cl100k_base</span>
      </footer>
    </div>
  );
}
