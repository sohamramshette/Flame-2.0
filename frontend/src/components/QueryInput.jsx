export default function QueryInput({ value, onChange, disabled = false }) {
  return (
    <label className="field-label" htmlFor="query">
      <span>Research question</span>
      <textarea
        id="query"
        className="text-field"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="e.g. What are the CPU time limits on Cloudflare Workers?"
        required
        minLength={1}
        maxLength={1000}
        rows={3}
        disabled={disabled}
      />
    </label>
  );
}
