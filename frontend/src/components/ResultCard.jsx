export default function ResultCard({ slice, active, disabled, onOpen }) {
  return (
    <article className={`result-card${active ? " is-active" : ""}`}>
      <div className="result-card-top">
        <span className="result-type">{slice.content_type === "table" ? "TABLE" : "SECTION"}</span>
        <span className="relevance-score">BM25 {slice.relevance_score}</span>
      </div>
      {slice.parent_headings.length > 0 && (
        <p className="parent-heading">{slice.parent_headings.join(" / ")}</p>
      )}
      <h3>{slice.heading}</h3>
      <p className="result-reason">{slice.reason}</p>
      <button className="text-button" onClick={onOpen} disabled={disabled}>
        {active ? "Opened" : "Open this section"} <span aria-hidden="true">→</span>
      </button>
    </article>
  );
}