const CODE_HINTS = {
  blocked: "This destination is blocked by SSRF protections (only public HTTP/HTTPS hosts on ports 80/443 are allowed).",
  unsupported: "Check that the URL uses http:// or https:// and points to a static HTML page.",
  not_found: "The requested page or slice could not be found. Try re-inspecting the URL.",
  network: "Make sure the Express backend is running on http://127.0.0.1:8787.",
  timeout: "The upstream server did not respond in time."
};

export default function ErrorMessage({ error, onDismiss }) {
  if (!error) return null;
  const hint = error.code ? CODE_HINTS[error.code] : null;

  return (
    <div className="error-banner" role="alert">
      <div className="error-banner-body">
        <div className="error-banner-head">
          <span className="error-code">{error.code || "error"}</span>
          <strong>{error.message || "Something went wrong."}</strong>
        </div>
        {hint && <p className="error-hint">{hint}</p>}
      </div>
      {onDismiss && (
        <button
          type="button"
          className="error-dismiss"
          onClick={onDismiss}
          aria-label="Dismiss error"
        >
          ×
        </button>
      )}
    </div>
  );
}
