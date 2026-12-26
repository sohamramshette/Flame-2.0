import test from "node:test";
import assert from "node:assert/strict";
import { createPageCache, normalizeCacheUrl } from "../src/services/pageCache.js";

test("normalizeCacheUrl strips fragments and default ports", () => {
  assert.equal(normalizeCacheUrl("https://example.com:443/docs#intro"), "https://example.com/docs");
  assert.equal(normalizeCacheUrl("http://example.com:80/docs#top"), "http://example.com/docs");
  assert.equal(normalizeCacheUrl("https://example.com/docs?a=1#h"), "https://example.com/docs?a=1");
});

test("cache handles miss, hit, immutability, and clearing", async () => {
  const cache = createPageCache({ ttlMs: 60000, maxEntries: 10 });
  let loads = 0;

  assert.equal(cache.get("https://example.com/a"), null);

  const first = await cache.getOrLoad("https://example.com/a", async () => {
    loads += 1;
    return { title: "Page A", slices: [{ sliceId: "s1", content: "Hello" }] };
  });
  assert.equal(loads, 1);

  // Mutating returned object must not affect cached copy
  first.slices[0].content = "MUTATED";

  const second = await cache.getOrLoad("https://example.com:443/a#section", async () => {
    loads += 1;
    return { title: "Should not reload", slices: [] };
  });
  assert.equal(loads, 1);
  assert.equal(second.slices[0].content, "Hello");
  assert.equal(cache.stats().hits, 1);
  assert.equal(cache.stats().misses, 2);

  cache.clear();
  assert.equal(cache.stats().size, 0);
  assert.equal(cache.get("https://example.com/a"), null);
});

test("cache expires entries after TTL", async () => {
  let clock = 1000;
  const cache = createPageCache({ ttlMs: 5000, maxEntries: 10, now: () => clock });
  let loads = 0;

  await cache.getOrLoad("https://example.com/ttl", async () => {
    loads += 1;
    return { version: loads };
  });
  assert.equal(loads, 1);

  clock += 4999;
  const stillFresh = await cache.getOrLoad("https://example.com/ttl", async () => ({ version: 99 }));
  assert.equal(stillFresh.version, 1);

  clock += 1;
  const expired = await cache.getOrLoad("https://example.com/ttl", async () => {
    loads += 1;
    return { version: loads };
  });
  assert.equal(loads, 2);
  assert.equal(expired.version, 2);
});

test("cache evicts least recently used entry when capacity is exceeded", () => {
  const cache = createPageCache({ ttlMs: 60000, maxEntries: 2 });

  cache.set("https://example.com/1", { id: 1 });
  cache.set("https://example.com/2", { id: 2 });
  // Touch /1 so /2 becomes LRU
  assert.deepEqual(cache.get("https://example.com/1"), { id: 1 });

  cache.set("https://example.com/3", { id: 3 });

  assert.deepEqual(cache.get("https://example.com/1"), { id: 1 });
  assert.equal(cache.get("https://example.com/2"), null);
  assert.deepEqual(cache.get("https://example.com/3"), { id: 3 });
});

test("cache deduplicates concurrent requests and does not cache failures", async () => {
  const cache = createPageCache({ ttlMs: 60000, maxEntries: 10 });
  let loads = 0;

  const [r1, r2] = await Promise.all([
    cache.getOrLoad("https://example.com/concurrent", async () => {
      loads += 1;
      await new Promise((r) => setTimeout(r, 15));
      return { ok: true };
    }),
    cache.getOrLoad("https://example.com/concurrent#frag", async () => {
      loads += 1;
      return { ok: false };
    })
  ]);

  assert.equal(loads, 1);
  assert.deepEqual(r1, { ok: true });
  assert.deepEqual(r2, { ok: true });

  await assert.rejects(
    cache.getOrLoad("https://example.com/fail", async () => {
      throw new Error("Network failure");
    }),
    /Network failure/
  );
  assert.equal(cache.get("https://example.com/fail"), null);
});
