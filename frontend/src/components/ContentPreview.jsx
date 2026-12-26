export default function ContentPreview({ opened, sourceUrl, sliceTitle }) {
  if (!opened) return null;
  const warnings = Array.isArray(opened.warnings) ? opened.warnings : [];

  return (
    <section className="content-preview" aria-label="Extracted slice content">
      <div className="preview-header">
        <div>
          <span className="eyebrow">Extracted Content</span>
          <h3 className="preview-title">{sliceTitle || opened.slice_id}</h3>
        </div>
        <span className={`badge ${opened.kind === "table" ? "badge-table" : "badge-section"}`}>
          {opened.kind === "table" ? "TABLE" : "SECTION"}
        </span>
      </div>

      <div className="preview-meta">
        <span>
          Slice ID: <code>{opened.slice_id}</code>
        </span>
        {opened.date && <span>Date: {opened.date}</span>}
      </div>

      <pre className="extracted-content">{opened.content}</pre>

      {warnings.length > 0 && (
        <div className="warnings-list" role="note" aria-label="Extraction warnings">
          {warnings.map((warning, index) => (
            <p className="warning-item" key={`${warning?.code || "warn"}-${index}`}>
              <span className="warning-code">{warning?.code || "other"}</span>
              <span>{typeof warning === "string" ? warning : warning?.detail || "Warning reported."}</span>
            </p>
          ))}
        </div>
      )}

      {sourceUrl && (
        <a
          className="source-link"
          href={sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          View source page <span aria-hidden="true">↗</span>
        </a>
      )}
    </section>
  );
}
