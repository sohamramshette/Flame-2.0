export default function QueryInput({ value, onChange }) {
  return (
    <label className="field-label" htmlFor="query">
      Your question
      <textarea
        id="query"
        className="text-field"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="e.g. What is the minimum memory requirement?"
        required
        minLength={1}
        maxLength={1000}
        rows={3}
      />
    </label>
  );
}