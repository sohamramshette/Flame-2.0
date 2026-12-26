export default function URLInput({
  id = "page-url",
  label = "Webpage URL",
  hint = "",
  value,
  onChange,
  placeholder = "https://example.com/article",
  required = false
}) {
  return (
    <label className="field-label" htmlFor={id}>
      <span className="field-label-row">
        <span>{label}</span>
        {hint && <span className="field-hint">{hint}</span>}
      </span>
      <input
        id={id}
        className="text-field"
        type="url"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        required={required}
      />
    </label>
  );
}
