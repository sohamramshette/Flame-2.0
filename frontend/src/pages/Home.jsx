import { useState } from "react";
import { findSources, inspectPage, openSlice } from "../services/api.js";
import { calculateOutlineTokenStats } from "../utils/tokenStats.js";
import SearchForm from "../components/SearchForm.jsx";
import SourceCard from "../components/SourceCard.jsx";
import SliceCard from "../components/SliceCard.jsx";
import ContentPreview from "../components/ContentPreview.jsx";
import TokenStats from "../components/TokenStats.jsx";
import LoadingState from "../components/LoadingState.jsx";
import ErrorMessage from "../components/ErrorMessage.jsx";

export default function Home() {
  const [query, setQuery] = useState("");
  const [url, setUrl] = useState("");
  const [role, setRole] = useState("");
  const [freshnessDays, setFreshnessDays] = useState("");
  const [searchUrl, setSearchUrl] = useState("");

  const [sources, setSources] = useState([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [selectedUrl, setSelectedUrl] = useState("");

  const [outline, setOutline] = useState([]);
  const [inspectWarnings, setInspectWarnings] = useState([]);
  const [hasInspected, setHasInspected] = useState(false);

  const [selectedSlice, setSelectedSlice] = useState(null);
  const [opened, setOpened] = useState(null);

  const [busy, setBusy] = useState("");
  const [error, setError] = useState(null);
  const [successNote, setSuccessNote] = useState("");

  const tokenStats = selectedSlice
    ? calculateOutlineTokenStats(outline, selectedSlice)
    : null;

  async function handleFind() {
    if (busy) return;
    setBusy("find");
    setError(null);
    setSuccessNote("");
    // Clear downstream stale state on new search
    setSources([]);
    setSelectedUrl("");
    setOutline([]);
    setInspectWarnings([]);
    setHasInspected(false);
    setSelectedSlice(null);
    setOpened(null);

    try {
      const parsedDays = freshnessDays ? Number(freshnessDays) : null;
      const data = await findSources({
        query,
        role: role || null,
        freshness:
          parsedDays && Number.isInteger(parsedDays) && parsedDays > 0
            ? { max_age_days: parsedDays }
            : null,
        searchUrl
      });
      const nextResults = Array.isArray(data?.results) ? data.results : [];
      setSources(nextResults);
      setHasSearched(true);
      if (nextResults.length > 0) {
        setSuccessNote(
          `Found ${nextResults.length} candidate ${nextResults.length === 1 ? "source" : "sources"}. Select one to inspect.`
        );
      }
    } catch (err) {
      setError(err);
    } finally {
      setBusy("");
    }
  }

  async function handleInspect(targetUrl) {
    if (busy) return;
    const cleanUrl = String(targetUrl || "").trim();
    if (!cleanUrl) return;

    setBusy("inspect");
    setError(null);
    setSuccessNote("");
    setSelectedUrl(cleanUrl);
    setUrl(cleanUrl);
    // Clear downstream stale slice data
    setOutline([]);
    setInspectWarnings([]);
    setHasInspected(false);
    setSelectedSlice(null);
    setOpened(null);

    try {
      const data = await inspectPage({ url: cleanUrl, query });
      const nextOutline = Array.isArray(data?.outline) ? data.outline : [];
      const nextWarnings = Array.isArray(data?.warnings) ? data.warnings : [];
      setOutline(nextOutline);
      setInspectWarnings(nextWarnings);
      setHasInspected(true);
      if (nextOutline.length > 0) {
        setSuccessNote(
          `Inspected page into ${nextOutline.length} ${nextOutline.length === 1 ? "slice" : "slices"}. Select a slice to open.`
        );
      }
    } catch (err) {
      setError(err);
    } finally {
      setBusy("");
    }
  }

  async function handleOpen(slice) {
    if (busy || !selectedUrl || !slice?.slice_id) return;

    setBusy("open");
    setError(null);
    setSuccessNote("");
    setOpened(null);
    setSelectedSlice(slice);

    try {
      const data = await openSlice({
        url: selectedUrl,
        slice_id: slice.slice_id
      });
      setOpened(data);
      setSuccessNote("Slice extracted successfully.");
    } catch (err) {
      setSelectedSlice(null);
      setError(err);
    } finally {
      setBusy("");
    }
  }

  return (
    <main className="dashboard">
      <div className="dashboard-grid">
        {/* Left rail: Step 01 Find / Direct URL + Source Results */}
        <div className="dashboard-col">
          <section className="panel" aria-labelledby="search-heading">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Step 01 · Find</p>
                <h1 id="search-heading" className="panel-title">
                  Discover or Inspect
                </h1>
              </div>
              <span className="step-pill">01</span>
            </div>

            <SearchForm
              query={query}
              url={url}
              role={role}
              freshnessDays={freshnessDays}
              searchUrl={searchUrl}
              busy={busy}
              onQueryChange={setQuery}
              onUrlChange={setUrl}
              onRoleChange={setRole}
              onFreshnessChange={setFreshnessDays}
              onSearchUrlChange={setSearchUrl}
              onFind={handleFind}
              onDirectInspect={() => handleInspect(url)}
            />

            <ErrorMessage error={error} onDismiss={() => setError(null)} />

            {successNote && !error && !busy && (
              <p className="success-banner" role="status">
                {successNote}
              </p>
            )}
          </section>

          <section className="panel" aria-labelledby="sources-heading" aria-busy={busy === "find"}>
            <div className="panel-header">
              <div>
                <p className="eyebrow">Candidate Sources</p>
                <h2 id="sources-heading" className="panel-title">
                  Search Results
                  {sources.length > 0 && (
                    <span className="count-chip">{sources.length}</span>
                  )}
                </h2>
              </div>
            </div>

            {busy === "find" && <LoadingState message="Searching candidate sources…" />}

            {busy !== "find" && sources.length > 0 && (
              <div className="card-stack">
                {sources.map((source) => (
                  <SourceCard
                    key={source.url}
                    source={source}
                    active={selectedUrl === source.url}
                    disabled={Boolean(busy)}
                    onInspect={() => handleInspect(source.url)}
                  />
                ))}
              </div>
            )}

            {busy !== "find" && sources.length === 0 && hasSearched && (
              <div className="empty-state">
                <p className="empty-title">No sources returned</p>
                <p className="empty-body">
                  If general web search (<code>SEARCH_PROVIDER</code> /{" "}
                  <code>SEARCH_API_KEY</code>) is not configured, try pasting a direct
                  public URL above or supplying a benchmark <code>source.search_url</code>.
                </p>
              </div>
            )}

            {busy !== "find" && sources.length === 0 && !hasSearched && (
              <div className="empty-state">
                <p className="empty-title">Ready to search</p>
                <p className="empty-body">
                  Enter a question and click <strong>Find Sources</strong>, or paste a
                  webpage URL to jump straight to <strong>Inspect</strong>.
                </p>
              </div>
            )}
          </section>
        </div>

        {/* Right workspace: Step 02 Outline + Step 03 Extracted Content & Token Stats */}
        <div className="dashboard-col">
          <section className="panel" aria-labelledby="outline-heading" aria-busy={busy === "inspect"}>
            <div className="panel-header">
              <div>
                <p className="eyebrow">Step 02 · Inspect</p>
                <h2 id="outline-heading" className="panel-title">
                  Page Outline
                  {outline.length > 0 && (
                    <span className="count-chip">{outline.length}</span>
                  )}
                </h2>
              </div>
              <span className="step-pill">02</span>
            </div>

            {selectedUrl && (
              <p className="active-url" title={selectedUrl}>
                {selectedUrl}
              </p>
            )}

            {inspectWarnings.length > 0 && (
              <div className="warnings-list" role="note" aria-label="Inspect warnings">
                {inspectWarnings.map((warning, index) => (
                  <p className="warning-item" key={`${warning?.code || "warn"}-${index}`}>
                    <span className="warning-code">{warning?.code || "other"}</span>
                    <span>
                      {typeof warning === "string"
                        ? warning
                        : warning?.detail || "Warning reported."}
                    </span>
                  </p>
                ))}
              </div>
            )}

            {busy === "inspect" && (
              <LoadingState message="Fetching, cleaning, and ranking page slices…" />
            )}

            {busy !== "inspect" && outline.length > 0 && (
              <div className="outline-grid">
                {outline.map((slice) => (
                  <SliceCard
                    key={slice.slice_id}
                    slice={slice}
                    active={selectedSlice?.slice_id === slice.slice_id}
                    disabled={Boolean(busy)}
                    onOpen={() => handleOpen(slice)}
                  />
                ))}
              </div>
            )}

            {busy !== "inspect" && outline.length === 0 && hasInspected && (
              <div className="empty-state">
                <p className="empty-title">No slices extracted</p>
                <p className="empty-body">
                  The page did not yield extractable static HTML slices. Try another URL.
                </p>
              </div>
            )}

            {busy !== "inspect" && outline.length === 0 && !hasInspected && (
              <div className="empty-state">
                <p className="empty-title">No page inspected yet</p>
                <p className="empty-body">
                  Select <strong>Inspect</strong> on a source card or run{" "}
                  <strong>Direct Inspect URL</strong> to view its ranked section outline.
                </p>
              </div>
            )}
          </section>

          <section className="panel" aria-labelledby="open-heading" aria-busy={busy === "open"}>
            <div className="panel-header">
              <div>
                <p className="eyebrow">Step 03 · Open</p>
                <h2 id="open-heading" className="panel-title">
                  Extracted Slice &amp; Token Analytics
                </h2>
              </div>
              <span className="step-pill">03</span>
            </div>

            {busy === "open" && <LoadingState message="Opening selected slice…" />}

            {busy !== "open" && opened && (
              <div className="open-workspace">
                <ContentPreview
                  opened={opened}
                  sourceUrl={selectedUrl}
                  sliceTitle={selectedSlice?.title}
                />
                {tokenStats && <TokenStats {...tokenStats} />}
              </div>
            )}

            {busy !== "open" && !opened && (
              <div className="empty-state">
                <p className="empty-title">No slice opened</p>
                <p className="empty-body">
                  Click <strong>Open</strong> on any slice in the outline to retrieve only
                  that exact content and see its outline-relative token reduction.
                </p>
              </div>
            )}
          </section>
        </div>
      </div>

      <footer className="footer">
        <span>SmartSlice · agent-search/1</span>
        <span>Lexical BM25 ranking · cl100k_base token counts</span>
      </footer>
    </main>
  );
}
