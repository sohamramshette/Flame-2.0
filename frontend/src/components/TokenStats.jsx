export default function TokenStats({
  discoveredCount = 0,
  sliceCount = 0,
  totalOutlineTokens = 0,
  selectedTokens = null
}) {
  const outlineShare =
    selectedTokens !== null && totalOutlineTokens > 0
      ? Math.round((selectedTokens / totalOutlineTokens) * 100)
      : null;

  return (
    <section className="token-stats" aria-label="Token efficiency summary">
      <div className="token-stats-header">
        <p className="eyebrow">MEASURED METRICS (cl100k_base)</p>
        {outlineShare !== null && (
          <span className="share-badge">
            Selected slice is {outlineShare}% of outline tokens
          </span>
        )}
      </div>

      <div className="stats-grid">
        <div className="stat-box">
          <span className="stat-label">Discovered sources</span>
          <strong className="stat-value">{discoveredCount}</strong>
        </div>
        <div className="stat-box">
          <span className="stat-label">Extracted slices</span>
          <strong className="stat-value">{sliceCount}</strong>
        </div>
        <div className="stat-box">
          <span className="stat-label">Total outline tokens</span>
          <strong className="stat-value">{totalOutlineTokens.toLocaleString()}</strong>
        </div>
        <div className="stat-box stat-box-highlight">
          <span className="stat-label">Selected slice tokens</span>
          <strong className="stat-value">
            {selectedTokens !== null ? selectedTokens.toLocaleString() : "—"}
          </strong>
        </div>
      </div>
    </section>
  );
}
