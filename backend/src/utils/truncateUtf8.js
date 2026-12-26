/**
 * Truncates a string to at most maxBytes of valid UTF-8 without splitting
 * multi-byte characters, preferring a newline boundary when practical.
 */
export function truncateUtf8Safe(text, maxBytes) {
  const input = String(text || "");
  const buf = Buffer.from(input, "utf8");
  if (buf.byteLength <= maxBytes) {
    return { text: input, truncated: false };
  }

  let end = maxBytes;
  // Step back over any UTF-8 continuation bytes (10xxxxxx)
  while (end > 0 && (buf[end] & 0xc0) === 0x80) {
    end -= 1;
  }

  let sliced = buf.subarray(0, end).toString("utf8");
  const lastNewline = sliced.lastIndexOf("\n");
  if (lastNewline > sliced.length * 0.5) {
    sliced = sliced.slice(0, lastNewline);
  }

  return { text: sliced, truncated: true };
}
