export default function Header({ healthStatus, healthMessage, onCheckHealth }) {
  const statusLabel = {
    idle: "Not checked",
    loading: "Checking…",
    success: "API connected",
    error: "API unavailable"
  }[healthStatus] || "Not checked";

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <a className="brand" href="/" aria-label="SmartSlice home">
          <span className="brand-mark" aria-hidden="true">S</span>
          <span className="brand-text">
            <strong>SmartSlice</strong>
            <span className="brand-tagline">Extract what matters — Find, Inspect &amp; Open</span>
          </span>
        </a>

        <div className="topbar-actions">
          <button
            type="button"
            className={`health-pill health-${healthStatus}`}
            onClick={onCheckHealth}
            disabled={healthStatus === "loading"}
            title={healthMessage || "Click to check backend connection"}
            aria-label={`Backend status: ${statusLabel}. Click to re-check.`}
          >
            <span className="health-dot" aria-hidden="true" />
            <span>{statusLabel}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
