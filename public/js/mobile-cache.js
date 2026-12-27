// Browser-safe bounded TTL LRU cache + in-flight request coalescing for Mobile Direct Engine (v2.9.4)
// Cuts duplicate cellular API round-trips on Android, iOS & HarmonyOS to <1ms repeat hits.

export class MobileTtlCache {
  constructor({ maxEntries = 80, defaultTtlMs = 90_000 } = {}) {
    this.maxEntries = Math.max(1, Number(maxEntries) || 80);
    this.defaultTtlMs = Math.max(100, Number(defaultTtlMs) || 90_000);
    this.store = new Map();
    this.inFlight = new Map();
    this.hits = 0;
    this.misses = 0;
  }

  get(key, now = Date.now()) {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses += 1;
      return undefined;
    }
    if (entry.expiresAt <= now) {
      this.store.delete(key);
      this.misses += 1;
      return undefined;
    }
    // Promote to MRU
    this.store.delete(key);
    this.store.set(key, entry);
    this.hits += 1;
    return entry.value;
  }

  set(key, value, ttlMs = this.defaultTtlMs, now = Date.now()) {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldest = this.store.keys().next().value;
      if (oldest !== undefined) this.store.delete(oldest);
    }
    this.store.set(key, {
      value,
      expiresAt: now + Math.max(1000, Number(ttlMs) || this.defaultTtlMs),
    });
    return value;
  }

  async getOrLoad(key, loader, { ttlMs = this.defaultTtlMs, shouldCache = (v) => v != null } = {}) {
    const cached = this.get(key);
    if (cached !== undefined) {
      return { value: cached, hit: true };
    }
    if (this.inFlight.has(key)) {
      const value = await this.inFlight.get(key);
      return { value, hit: true };
    }
    const p = Promise.resolve()
      .then(() => loader())
      .then((val) => {
        if (shouldCache(val)) {
          this.set(key, val, ttlMs);
        }
        return val;
      })
      .finally(() => {
        this.inFlight.delete(key);
      });
    this.inFlight.set(key, p);
    const value = await p;
    return { value, hit: false };
  }

  clear() {
    this.store.clear();
    this.inFlight.clear();
  }

  getStats() {
    const total = this.hits + this.misses;
    return {
      size: this.store.size,
      maxEntries: this.maxEntries,
      inFlight: this.inFlight.size,
      hits: this.hits,
      misses: this.misses,
      hitRate: total ? Number((this.hits / total).toFixed(4)) : 0,
    };
  }
}
