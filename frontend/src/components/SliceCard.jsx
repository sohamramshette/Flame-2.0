export default function SliceCard({ slice, active = false, disabled = false, onOpen }) {
  const isTable = slice.kind === "table";

  return (
    <article className={`slice-card${active ? " is-active" : ""}`}>
      <div className="card-meta-row">
        <span className={`badge ${isTable ? "badge-table" : "badge-section"}`}>
          {isTable ? "TABLE" : "SECTION"}
        </span>
        <span className="badge badge-tokens">
          {Number(slice.tokens || 0).toLocaleString()} tokens
        </span>
      </div>

      <h3 className="slice-title">{slice.title || slice.slice_id}</h3>
      <p className="slice-id-preview">
        <code>{slice.slice_id}</code>
      </p>

      <button
        type="button"
        className={`button ${active ? "button-accent" : "button-secondary"} button-sm`}
        onClick={onOpen}
        disabled={disabled}
        aria-pressed={active}
      >
        {active ? "Opened" : "Open"}
      </button>
    </article>
  );
}
