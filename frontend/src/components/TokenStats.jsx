export default function TokenStats({
  outlineTokens,
  selectedSliceTokens,
  savedTokens,
  reductionPercent,
  sliceCount
}) {
  const clampedPercent = Math.max(0, Math.min(100, reductionPercent));
  const isSingleSlice = sliceCount <= 1;

  return (
    <section className="token-stats" aria-label="Token statistics">
      <div className="token-stats-top">
        <div>
          <p className="eyebrow">Reduction vs. extracted page outline</p>
          <strong className="token-percent">{clampedPercent}%</strong>
        </div>
        <span className={`badge ${isSingleSlice ? "badge-date" : "badge-trust"}`}>
          {isSingleSlice
            ? "Single-slice outline"
            : `${savedTokens.toLocaleString()} tokens omitted`}
        </span>
      </div>

      <div
        className="token-bar"
        role="progressbar"
        aria-valuenow={clampedPercent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${clampedPercent}% reduction vs. extracted page outline`}
      >
        <span style={{ width: `${clampedPercent}%` }} />
      </div>

      <div className="token-counts">
        <div className="token-count-box">
          <span className="token-count-label">Outline total</span>
          <strong>{outlineTokens.toLocaleString()} tokens</strong>
        </div>
        <div className="token-count-box">
          <span className="token-count-label">Selected slice</span>
          <strong>{selectedSliceTokens.toLocaleString()} tokens</strong>
        </div>
      </div>

      <p className="token-disclaimer">
        Outline-relative metric computed from exact <code>cl100k_base</code> counts returned by{" "}
        <code>/inspect</code> ({sliceCount} extracted {sliceCount === 1 ? "slice" : "slices"}).
        This is not a full-page raw HTML reduction measurement.
      </p>
    </section>
  );
}
