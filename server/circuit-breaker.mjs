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
        halfOpenInFlight: false,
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
    const now = this.nowFn();
    if (entry.state === 'OPEN' && now < entry.openedAt) {
      // System clock jumped backward; re-anchor openedAt so the provider is never locked out indefinitely
      entry.openedAt = now;
    }
    const elapsed = now - entry.openedAt;
    if (entry.state === 'OPEN' && elapsed >= entry.cooldownMs) {
      entry.state = 'HALF_OPEN';
      entry.halfOpenInFlight = false;
      return true;
    }
    if (entry.state === 'HALF_OPEN') return !entry.halfOpenInFlight;
    return false;
  }

  recordSuccess(name) {
    const entry = this._getEntry(name);
    entry.state = 'CLOSED';
    entry.consecutiveFailures = 0;
    entry.tripCount = 0;
    entry.cooldownMs = this.baseCooldownMs;
    entry.halfOpenInFlight = false;
    entry.lastError = '';
    entry.totalSuccesses += 1;
  }

  recordFailure(name, errMsg = '') {
    const entry = this._getEntry(name);
    entry.consecutiveFailures += 1;
    entry.totalFailures += 1;
    entry.halfOpenInFlight = false;
    entry.lastError = String(errMsg || 'Upstream error').slice(0, 140);
    // Only trip CLOSED->OPEN (at threshold) or HALF_OPEN->OPEN (failed probe);
    // concurrent in-flight failures finishing AFTER the breaker already opened must NOT escalate backoff!
    if (entry.state === 'HALF_OPEN' || (entry.state === 'CLOSED' && entry.consecutiveFailures >= this.failureThreshold)) {
      entry.tripCount += 1;
      entry.state = 'OPEN';
      entry.openedAt = this.nowFn();
      const exp = Math.min(10, Math.max(0, entry.tripCount - 1));
      entry.cooldownMs = Math.min(this.maxCooldownMs, this.baseCooldownMs * Math.pow(2, exp));
    }
  }

  async execute(name, fn) {
    const entry = this._getEntry(name);
    if (!this.canRequest(name)) {
      entry.totalShortCircuits += 1;
      const remainSec = entry.state === 'HALF_OPEN'
        ? 1
        : Math.max(1, Math.ceil((entry.cooldownMs - (this.nowFn() - entry.openedAt)) / 1000));
      const err = new Error(
        entry.state === 'HALF_OPEN'
          ? '探活请求进行中，已拦截并发重试'
          : `熔断保护中（${remainSec}s 后自动探活）`
      );
      err.circuitOpen = true;
      throw err;
    }
    const isProbe = entry.state === 'HALF_OPEN';
    if (isProbe) entry.halfOpenInFlight = true;
    try {
      const res = await fn();
      this.recordSuccess(name);
      return res;
    } catch (err) {
      this.recordFailure(name, err?.message || String(err));
      throw err;
    } finally {
      if (isProbe && entry.halfOpenInFlight) entry.halfOpenInFlight = false;
    }
  }

  getSnapshot() {
    const out = {};
    const now = this.nowFn();
    for (const [k, e] of this.providers.entries()) {
      const elapsed = Math.max(0, now - e.openedAt);
      const remainMs = e.state === 'OPEN' ? Math.max(0, Math.min(e.cooldownMs, e.cooldownMs - elapsed)) : 0;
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
