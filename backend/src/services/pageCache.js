const DEFAULT_TTL_MS = 5 * 60 * 1000; // 5 minutes
const DEFAULT_MAX_ENTRIES = 100;

export function normalizeCacheUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    return "";
  }
  try {
    const parsed = new URL(rawUrl.trim());
    parsed.hash = "";
    if (
      (parsed.protocol === "http:" && parsed.port === "80") ||
      (parsed.protocol === "https:" && parsed.port === "443")
    ) {
      parsed.port = "";
    }
    return parsed.href;
  } catch {
    return rawUrl.trim();
  }
}

function cloneValue(value) {
  return structuredClone(value);
}

/**
 * In-memory LRU + TTL cache for processed webpage results with concurrent
 * in-flight request deduplication and defensive cloning.
 */
export function createPageCache(options = {}) {
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
  const now = options.now ?? (() => Date.now());

  const store = new Map();
  const inFlight = new Map();
  let hits = 0;
  let misses = 0;

  function isExpired(entry) {
    return now() - entry.cachedAt >= ttlMs;
  }

  function get(rawUrl) {
    const key = normalizeCacheUrl(rawUrl);
    if (!key || !store.has(key)) {
      misses += 1;
      return null;
    }

    const entry = store.get(key);
    if (isExpired(entry)) {
      store.delete(key);
      misses += 1;
      return null;
    }

    // Refresh LRU position
    store.delete(key);
    store.set(key, entry);
    hits += 1;
    return cloneValue(entry.value);
  }

  function set(rawUrl, value) {
    const key = normalizeCacheUrl(rawUrl);
    if (!key || maxEntries <= 0) return;

    if (store.has(key)) {
      store.delete(key);
    } else if (store.size >= maxEntries) {
      const oldestKey = store.keys().next().value;
      if (oldestKey !== undefined) {
        store.delete(oldestKey);
      }
    }

    store.set(key, {
      value: cloneValue(value),
      cachedAt: now()
    });
  }

  async function getOrLoad(rawUrl, loader) {
    const cached = get(rawUrl);
    if (cached !== null) {
      return cached;
    }

    const key = normalizeCacheUrl(rawUrl);
    if (key && inFlight.has(key)) {
      const shared = await inFlight.get(key);
      return cloneValue(shared);
    }

    const promise = (async () => {
      const loaded = await loader();
      set(rawUrl, loaded);
      return loaded;
    })();

    if (key) {
      inFlight.set(key, promise);
    }

    try {
      const result = await promise;
      return cloneValue(result);
    } finally {
      if (key) {
        inFlight.delete(key);
      }
    }
  }

  function clear() {
    store.clear();
    inFlight.clear();
    hits = 0;
    misses = 0;
  }

  function stats() {
    return {
      size: store.size,
      maxEntries,
      ttlMs,
      hits,
      misses
    };
  }

  return {
    get,
    set,
    getOrLoad,
    clear,
    stats
  };
}

export const defaultPageCache = createPageCache();

export function clearPageCache() {
  defaultPageCache.clear();
}
