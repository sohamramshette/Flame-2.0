import QueryInput from "./QueryInput.jsx";
import URLInput from "./URLInput.jsx";

export default function SearchForm({
  query,
  url,
  role,
  freshnessDays,
  searchUrl,
  busy,
  onQueryChange,
  onUrlChange,
  onRoleChange,
  onFreshnessChange,
  onSearchUrlChange,
  onFind,
  onDirectInspect
}) {
  const isBusy = Boolean(busy);
  const canFind = !isBusy && query.trim().length > 0;
  const canInspect = !isBusy && url.trim().length > 0;

  function handleSubmit(event) {
    event.preventDefault();
    if (canFind) {
      onFind();
    }
  }

  return (
    <form className="search-form" onSubmit={handleSubmit} noValidate>
      <QueryInput value={query} onChange={onQueryChange} disabled={isBusy} />

      <div className="form-row-grid">
        <label className="field-label" htmlFor="role-select">
          <span>
            Role <span className="field-optional">(optional)</span>
          </span>
          <select
            id="role-select"
            className="text-field select-field"
            value={role}
            onChange={(event) => onRoleChange(event.target.value)}
            disabled={isBusy}
          >
            <option value="">Any role</option>
            <option value="engineering">Engineering</option>
            <option value="finance">Finance</option>
            <option value="security">Security</option>
            <option value="legal">Legal</option>
          </select>
        </label>

        <label className="field-label" htmlFor="freshness-select">
          <span>
            Freshness <span className="field-optional">(optional)</span>
          </span>
          <select
            id="freshness-select"
            className="text-field select-field"
            value={freshnessDays}
            onChange={(event) => onFreshnessChange(event.target.value)}
            disabled={isBusy}
          >
            <option value="">Any age</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="365">Last 1 year</option>
          </select>
        </label>
      </div>

      <button
        type="submit"
        className="button button-primary full-width"
        disabled={!canFind}
      >
        {busy === "find" ? "Finding sources…" : "Find Sources"}
      </button>

      <div className="divider">
        <span>OR INSPECT A URL DIRECTLY</span>
      </div>

      <URLInput value={url} onChange={onUrlChange} disabled={isBusy} />

      <button
        type="button"
        className="button button-secondary full-width"
        onClick={onDirectInspect}
        disabled={!canInspect}
      >
        {busy === "inspect" ? "Inspecting page…" : "Direct Inspect URL"}
      </button>

      <details className="advanced-options">
        <summary>Advanced: benchmark search URL</summary>
        <label className="field-label" htmlFor="search-url">
          <span>
            <code>source.search_url</code> <span className="field-optional">(optional)</span>
          </span>
          <input
            id="search-url"
            className="text-field"
            type="url"
            value={searchUrl}
            onChange={(event) => onSearchUrlChange(event.target.value)}
            placeholder="https://site-token.sites.hack.produck.dev/search"
            disabled={isBusy}
          />
        </label>
      </details>
    </form>
  );
}
