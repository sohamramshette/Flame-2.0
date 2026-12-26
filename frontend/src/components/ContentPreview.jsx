import { useState } from "react";

export default function ContentPreview({ opened, sourceUrl }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    if (!opened?.content || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(opened.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  }

  return (
    <div className="content-preview">
      <div className="content-meta">
        <div className="content-meta-badges">
          <span className={`result-type result-type-${opened.kind || "section"}`}>
            {(opened.kind || "section").toUpperCase()}
          </span>
          <span className="slice-id-label"><code>{opened.slice_id}</code></span>
          {opened.date && <span className="date-badge">Date: {opened.date}</span>}
        </div>
        <button type="button" className="copy-button" onClick={handleCopy}>
          {copied ? "Copied" : "Copy content"}
        </button>
      </div>

      <pre className={`extracted-content${opened.kind === "table" ? " is-table" : ""}`}>
        {opened.content}
      </pre>

      {Array.isArray(opened.warnings) && opened.warnings.length > 0 && (
        <div className="warnings-list">
          {opened.warnings.map((warning, idx) => (
            <p className="warning-message" key={`${warning.code}-${idx}`}>
              <strong>[{warning.code}]</strong> {warning.detail}
            </p>
          ))}
        </div>
      )}

      {sourceUrl && (
        <a className="source-link" href={sourceUrl} target="_blank" rel="noreferrer">
          Source: {sourceUrl} <span aria-hidden="true">↗</span>
        </a>
      )}
    </div>
  );
}
