export default function URLInput({ value, onChange }) {
  return (
    <label className="field-label" htmlFor="page-url">
      Webpage URL
      <input
        id="page-url"
        className="text-field"
        type="url"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="https://example.com/article"
        required
      />
    </label>
  );
}