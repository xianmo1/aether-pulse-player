// Aether Pulse (v2.7.1) — Zero-Dependency Bounded TTL LRU Cache with In-Flight Request Coalescing
// Prevents redundant upstream music-provider fan-outs and thundering-herd spikes while keeping
// memory strictly bounded and never caching failed or empty responses.

export class TtlLruCache {
  constructor({ maxEntries = 200, defaultTtlMs = 90_000, nowFn = () => Date.now() } = {}) {
    this.maxEntries = Math.max(4, Number(maxEntries) || 200);
    this.defaultTtlMs = Math.max(500, Number(defaultTtlMs) || 90_000);
    this.nowFn = typeof nowFn === 'function' ? nowFn : () => Date.now();
    this.entries = new Map();
    this.inFlight = new Map();
    this._generation = 0;
    this.stats = { hits: 0, misses: 0, coalesced: 0, sets: 0, evictions: 0 };
  }

  get(key) {
    const k = String(key);
    const hit = this.entries.get(k);
    if (!hit) return undefined;
    if (this.nowFn() >= hit.expiresAt) {
      this.entries.delete(k);
      return undefined;
    }
    // Refresh LRU recency order
    this.entries.delete(k);
    this.entries.set(k, hit);
    this.stats.hits += 1;
    return hit.value;
  }

  set(key, value, ttlMs = this.defaultTtlMs) {
    const k = String(key);
    const ttl = Math.max(500, Number(ttlMs) || this.defaultTtlMs);
    if (this.entries.has(k)) this.entries.delete(k);
    this.entries.set(k, { value, expiresAt: this.nowFn() + ttl });
    this.stats.sets += 1;
    while (this.entries.size > this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      this.entries.delete(oldestKey);
      this.stats.evictions += 1;
    }
    return value;
  }

  /**
   * Returns cached value if fresh; otherwise coalesces concurrent callers onto a single in-flight
   * promise and caches only when `shouldCache(val)` returns true.
   */
  async getOrCompute(key, computeFn, { ttlMs = this.defaultTtlMs, shouldCache = () => true } = {}) {
    const k = String(key);
    const cached = this.get(k);
    if (cached !== undefined) return { value: cached, cacheStatus: 'hit' };

    const pending = this.inFlight.get(k);
    if (pending) {
      this.stats.coalesced += 1;
      const value = await pending;
      return { value, cacheStatus: 'coalesced' };
    }

    this.stats.misses += 1;
    const gen = this._generation;
    let promise;
    promise = Promise.resolve()
      .then(() => computeFn())
      .then((value) => {
        if (gen === this._generation && shouldCache(value)) {
          this.set(k, value, ttlMs);
        }
        return value;
      })
      .finally(() => {
        if (this.inFlight.get(k) === promise) {
          this.inFlight.delete(k);
        }
      });

    this.inFlight.set(k, promise);
    const value = await promise;
    return { value, cacheStatus: 'miss' };
  }

  clear() {
    this._generation += 1;
    this.entries.clear();
    this.inFlight.clear();
  }

  getStats() {
    const totalLookups = this.stats.hits + this.stats.misses + this.stats.coalesced;
    const hitRate = totalLookups > 0 ? Number((((this.stats.hits + this.stats.coalesced) / totalLookups) * 100).toFixed(1)) : 0;
    return {
      size: this.entries.size,
      maxEntries: this.maxEntries,
      inFlight: this.inFlight.size,
      ...this.stats,
      hitRatePct: hitRate,
    };
  }
}
