export default function TokenStats({ original, returned, reduction }) {
  return (
    <div className="token-stats">
      <div className="token-stats-heading">
        <div>
          <p className="eyebrow">MEASURED TOKEN SAVINGS</p>
          <strong>{reduction}%</strong>
        </div>
        <span className={`target-badge${reduction >= 70 ? " target-met" : ""}`}>
          {reduction >= 70 ? "70% target met" : "Below 70% target"}
        </span>
      </div>
      <div className="token-bar" aria-label={`${reduction}% token reduction`}>
        <span style={{ width: `${Math.max(0, Math.min(100, reduction))}%` }} />
      </div>
      <div className="token-counts">
        <span><strong>{original.toLocaleString()}</strong> original tokens</span>
        <span><strong>{returned.toLocaleString()}</strong> returned tokens</span>
      </div>
    </div>
  );
}