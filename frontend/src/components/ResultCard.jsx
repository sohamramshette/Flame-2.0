export default function ResultCard({ slice, active, disabled, onOpen }) {
  const kindLabel = (slice.kind || "section").toUpperCase();

  return (
    <article className={`result-card${active ? " is-active" : ""}`}>
      <div className="result-card-top">
        <span className={`result-type result-type-${slice.kind || "section"}`}>{kindLabel}</span>
        <span className="token-pill">{slice.tokens.toLocaleString()} tokens</span>
      </div>
      <h3 className="result-title">{slice.title}</h3>
      <p className="slice-id-label">ID: <code>{slice.slice_id}</code></p>
      <button
        type="button"
        className="text-button"
        onClick={onOpen}
        disabled={disabled}
      >
        {active ? "Selected" : "Open slice"} <span aria-hidden="true">→</span>
      </button>
    </article>
  );
}
