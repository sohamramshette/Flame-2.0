export default function URLInput({ value, onChange, required = false, disabled = false }) {
  return (
    <label className="field-label" htmlFor="page-url">
      <span>
        Direct webpage URL <span className="field-optional">(optional)</span>
      </span>
      <input
        id="page-url"
        className="text-field"
        type="url"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="https://example.com/docs"
        required={required}
        disabled={disabled}
      />
    </label>
  );
}
