// Aether Pulse (v2.7.2) — Zero-Dependency 3-State Upstream Provider Circuit Breaker
// States: CLOSED -> OPEN (after N consecutive failures) -> HALF_OPEN (after cooldown) -> CLOSED.
// Prevents one stalled/unreachable music provider from dragging down multi-platform search latency.

export class ProviderCircuitBreaker {
  constructor({ failureThreshold = 3, baseCooldownMs = 45_000, maxCooldownMs = 300_000, nowFn = () => Date.now() } = {}) {
    this.failureThreshold = Math.max(1, Number(failureThreshold) || 3);
    this.baseCooldownMs = Math.max(1000, Number(baseCooldownMs) || 45_000);
    this.maxCooldownMs = Math.max(this.baseCooldownMs, Number(maxCooldownMs) || 300_000);
    this.nowFn = typeof nowFn === 'function' ? nowFn : () => Date.now();
    this.providers = new Map();
  }

  _getEntry(name) {
    const key = String(name || 'default').toLowerCase();
    let entry = this.providers.get(key);
    if (!entry) {
      entry = {
        state: 'CLOSED',
        consecutiveFailures: 0,
        tripCount: 0,
        openedAt: 0,
        cooldownMs: this.baseCooldownMs,
        lastError: '',
        totalSuccesses: 0,
        totalFailures: 0,
        totalShortCircuits: 0,
      };
      this.providers.set(key, entry);
    }
    return entry;
  }

  canRequest(name) {
    const entry = this._getEntry(name);
    if (entry.state === 'CLOSED') return true;
    const elapsed = this.nowFn() - entry.openedAt;
    if (entry.state === 'OPEN' && elapsed >= entry.cooldownMs) {
      entry.state = 'HALF_OPEN';
      return true;
    }
    if (entry.state === 'HALF_OPEN') return true;
    return false;
  }

  recordSuccess(name) {
    const entry = this._getEntry(name);
    entry.state = 'CLOSED';
    entry.consecutiveFailures = 0;
    entry.tripCount = 0;
    entry.cooldownMs = this.baseCooldownMs;
    entry.lastError = '';
    entry.totalSuccesses += 1;
  }

  recordFailure(name, errMsg = '') {
    const entry = this._getEntry(name);
    entry.consecutiveFailures += 1;
    entry.totalFailures += 1;
    entry.lastError = String(errMsg || 'Upstream error').slice(0, 140);
    if (entry.state === 'HALF_OPEN' || entry.consecutiveFailures >= this.failureThreshold) {
      entry.tripCount += 1;
      entry.state = 'OPEN';
      entry.openedAt = this.nowFn();
      entry.cooldownMs = Math.min(this.maxCooldownMs, this.baseCooldownMs * Math.pow(2, Math.max(0, entry.tripCount - 1)));
    }
  }

  async execute(name, fn) {
    const entry = this._getEntry(name);
    if (!this.canRequest(name)) {
      entry.totalShortCircuits += 1;
      const remainSec = Math.max(1, Math.ceil((entry.cooldownMs - (this.nowFn() - entry.openedAt)) / 1000));
      const err = new Error(`熔断保护中（${remainSec}s 后自动探活）`);
      err.circuitOpen = true;
      throw err;
    }
    try {
      const res = await fn();
      this.recordSuccess(name);
      return res;
    } catch (err) {
      this.recordFailure(name, err?.message || String(err));
      throw err;
    }
  }

  getSnapshot() {
    const out = {};
    const now = this.nowFn();
    for (const [k, e] of this.providers.entries()) {
      const remainMs = e.state === 'OPEN' ? Math.max(0, e.cooldownMs - (now - e.openedAt)) : 0;
      out[k] = {
        state: e.state,
        consecutiveFailures: e.consecutiveFailures,
        cooldownRemainSec: Math.ceil(remainMs / 1000),
        totalSuccesses: e.totalSuccesses,
        totalFailures: e.totalFailures,
        totalShortCircuits: e.totalShortCircuits,
      };
    }
    return out;
  }
}
