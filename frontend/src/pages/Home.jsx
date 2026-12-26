import { useState } from "react";
import { findPages, inspectPage, openSlice } from "../services/api.js";
import ContentPreview from "../components/ContentPreview.jsx";
import QueryInput from "../components/QueryInput.jsx";
import ResultCard from "../components/ResultCard.jsx";
import TokenStats from "../components/TokenStats.jsx";
import URLInput from "../components/URLInput.jsx";

export default function Home() {
  const [url, setUrl] = useState("");
  const [query, setQuery] = useState("");
  const [candidateUrls, setCandidateUrls] = useState("");
  const [role, setRole] = useState("technical");
  const [freshness, setFreshness] = useState("any");
  const [findResults, setFindResults] = useState([]);
  const [findWarnings, setFindWarnings] = useState([]);
  const [inspection, setInspection] = useState(null);
  const [opened, setOpened] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  async function run(action, task) {
    setBusy(action);
    setError("");
    try {
      await task();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  }

  function inspectCurrentUrl() {
    return run("inspect", async () => {
      const result = await inspectPage({ url: url.trim(), query: query.trim() });
      setInspection(result);
      setOpened(null);
    });
  }

  function findCandidates(event) {
    event.preventDefault();
    return run("find", async () => {
      const urls = candidateUrls.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
      const result = await findPages({
        query: query.trim(),
        role: role.trim() || undefined,
        freshness,
        candidateUrls: urls.length ? urls : undefined
      });
      setFindResults(result.results);
      setFindWarnings(result.warnings);
    });
  }

  function openSelected(slice) {
    return run("open", async () => {
      const result = await openSlice({ url: inspection.url, slice_id: slice.slice_id });
      setOpened(result);
    });
  }

  function chooseResult(result) {
    setUrl(result.url);
    setInspection(null);
    setOpened(null);
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="SmartSlice home">
          <span className="brand-mark">S</span>
          <span>SmartSlice</span>
        </a>
        <span className="topbar-note">Webpage extraction for AI agents</span>
      </header>

      <section className="hero">
        <p className="eyebrow">LESS PAGE. MORE ANSWER.</p>
        <h1>Get to the part<br />that matters.</h1>
        <p className="hero-copy">
          Find a public page, ask a question, and open only its most relevant section —
          with context, a source, and measured token savings.
        </p>
      </section>

      <div className="workspace">
        <section className="panel input-panel" aria-labelledby="extract-title">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">START HERE</p>
              <h2 id="extract-title">What are you looking for?</h2>
            </div>
            <span className="step-number">01</span>
          </div>
          <form onSubmit={(event) => { event.preventDefault(); inspectCurrentUrl(); }}>
            <QueryInput value={query} onChange={setQuery} />
            <URLInput value={url} onChange={setUrl} />
            <button className="button button-primary full-width" type="submit" disabled={Boolean(busy)}>
              {busy === "inspect" ? "Inspecting page…" : "Inspect this page"}
            </button>
          </form>

          {error && <p className="error-message" role="alert">{error}</p>}

          <div className="divider"><span>OR FIND A CANDIDATE PAGE</span></div>
          <form onSubmit={findCandidates}>
            <label className="field-label" htmlFor="candidate-urls">Candidate URLs <span>optional · one per line</span></label>
            <textarea
              id="candidate-urls"
              className="text-field candidate-field"
              value={candidateUrls}
              onChange={(event) => setCandidateUrls(event.target.value)}
              placeholder={"https://example.com/docs\nhttps://example.org/guide"}
              rows={2}
            />
            <div className="find-options">
              <label className="compact-field">
                <span>Role</span>
                <input value={role} onChange={(event) => setRole(event.target.value)} maxLength={100} />
              </label>
              <label className="compact-field">
                <span>Freshness preference</span>
                <select value={freshness} onChange={(event) => setFreshness(event.target.value)}>
                  <option value="any">Any</option>
                  <option value="recent">Recent</option>
                  <option value="latest">Latest</option>
                </select>
              </label>
            </div>
            <button className="button button-secondary full-width" type="submit" disabled={Boolean(busy)}>
              {busy === "find" ? "Checking candidate pages…" : "Find relevant pages"}
            </button>
          </form>
          {findWarnings.map((warning, index) => (
            <p className="warning-message" key={`${warning.url || "warning"}-${index}`}>
              {warning.url ? `${warning.url}: ` : ""}{warning.message}
            </p>
          ))}
          {findResults.length > 0 && (
            <div className="candidate-results">
              <h3>Ranked candidate pages</h3>
              {findResults.map((result) => (
                <button className="candidate-result" key={result.url} onClick={() => chooseResult(result)}>
                  <span className="candidate-title">{result.title}</span>
                  <span className="candidate-url">{result.url}</span>
                  <span className="candidate-reason">{result.reason} Score {result.relevance_score}</span>
                </button>
              ))}
            </div>
          )}
          <p className="privacy-note">Only publicly accessible HTML pages are supported. Protected pages and private network addresses are blocked.</p>
        </section>

        <section className="panel results-panel" aria-labelledby="results-title">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">RELEVANT SECTIONS</p>
              <h2 id="results-title">{inspection?.title || "Your results will appear here"}</h2>
            </div>
            <span className="step-number">02</span>
          </div>
          {inspection ? (
            <>
              <p className="page-address">{inspection.url}</p>
              {inspection.warnings.map((warning) => <p className="warning-message" key={warning}>{warning}</p>)}
              <div className="slice-list">
                {inspection.slices.map((slice) => (
                  <ResultCard
                    key={slice.slice_id}
                    slice={slice}
                    active={opened?.slice_id === slice.slice_id}
                    disabled={Boolean(busy)}
                    onOpen={() => openSelected(slice)}
                  />
                ))}
              </div>
            </>
          ) : (
            <div className="empty-state">
              <span className="empty-icon" aria-hidden="true">⌕</span>
              <p>Enter a page URL and question to see the most relevant sections.</p>
              <span>SmartSlice returns section previews, not the whole page.</span>
            </div>
          )}
          {opened && (
            <div className="opened-section">
              <div className="opened-heading">
                <div>
                  <p className="eyebrow">SELECTED EXTRACT</p>
                  <h3>{opened.heading}</h3>
                </div>
                <span className="step-number">03</span>
              </div>
              <ContentPreview content={opened} />
              <TokenStats
                original={opened.original_tokens}
                returned={opened.returned_tokens}
                reduction={opened.reduction_percent}
              />
              {opened.warnings.map((warning) => <p className="warning-message" key={warning}>{warning}</p>)}
            </div>
          )}
        </section>
      </div>
      <footer className="footer">
        <span>SmartSlice</span>
        <span>Lexical BM25 ranking · cl100k_base token measurement</span>
      </footer>
    </main>
  );
}