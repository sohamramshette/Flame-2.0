const ttlMs = 10 * 60 * 1000;
const maxEntries = 50;
const entries = new Map();

export function setPage(url, page) {
  entries.delete(url);
  entries.set(url, { page, expiresAt: Date.now() + ttlMs });
  while (entries.size > maxEntries) {
    entries.delete(entries.keys().next().value);
  }
}

export function getPage(url) {
  const entry = entries.get(url);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    entries.delete(url);
    return undefined;
  }
  entries.delete(url);
  entries.set(url, entry);
  return entry.page;
}

export function clearPages() {
  entries.clear();
}
