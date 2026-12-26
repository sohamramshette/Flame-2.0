export default function SourceCard({ source, active = false, disabled = false, onInspect }) {
  const trustPercent =
    typeof source.trust === "number" ? Math.round(source.trust * 100) : null;

  return (
    <article className={`source-card${active ? " is-active" : ""}`}>
      <div className="card-meta-row">
        <span className="badge badge-date">{source.date || "Undated"}</span>
        {trustPercent !== null && (
          <span className="badge badge-trust" title={`Reported trust score: ${source.trust}`}>
            Trust {trustPercent}%
          </span>
        )}
      </div>

      <h3 className="source-title">{source.title || source.url}</h3>
      <a
        className="source-url-link"
        href={source.url}
        target="_blank"
        rel="noopener noreferrer"
      >
        {source.url}
      </a>

      {source.why && <p className="source-why">{source.why}</p>}

      <button
        type="button"
        className={`button ${active ? "button-accent" : "button-secondary"} button-sm`}
        onClick={onInspect}
        disabled={disabled}
        aria-pressed={active}
      >
        {active ? "Inspected" : "Inspect"}
      </button>
    </article>
  );
}
