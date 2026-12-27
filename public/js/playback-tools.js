// Aether Pulse (v1.9.2) — A-B Section Loop Repeater & Per-Track Lyric Sync Offset Calibrator

export class ABLoopController {
  constructor() {
    this.pointA = null;
    this.pointB = null;
  }

  reset() {
    this.pointA = null;
    this.pointB = null;
  }

  /**
   * 3-step toggle:
   * 1) No A -> set A = currentTime
   * 2) Has A, no B -> set B = max(currentTime, A + 1.5s)
   * 3) Has A & B -> clear loop
   */
  toggle(currentTime = 0, duration = 0) {
    const t = Math.max(0, Number(currentTime) || 0);
    const dur = Math.max(0, Number(duration) || 0);
    if (this.pointA === null) {
      const safeA = dur > 1.6 ? Math.min(t, Math.max(0, dur - 1.6)) : t;
      this.pointA = Number(safeA.toFixed(2));
      this.pointB = null;
      return { state: 'A', pointA: this.pointA, pointB: null };
    }
    if (this.pointB === null) {
      const minB = this.pointA + 1.5;
      const clampedB =
        dur > minB
          ? Math.min(dur - 0.1, Math.max(minB, t))
          : dur > this.pointA + 0.2
            ? Number((dur - 0.1).toFixed(2))
            : Math.max(minB, t);
      this.pointB = Number(clampedB.toFixed(2));
      return { state: 'AB', pointA: this.pointA, pointB: this.pointB };
    }
    this.reset();
    return { state: 'off', pointA: null, pointB: null };
  }

  /**
   * Explicitly set an A-B range, normalizing swapped inputs [startSec, endSec] cleanly.
   */
  setRange(startSec = 0, endSec = 0, duration = 0) {
    const rawA = Math.max(0, Number(startSec) || 0);
    const rawB = Math.max(0, Number(endSec) || 0);
    const dur = Math.max(0, Number(duration) || 0);
    const lo = Math.min(rawA, rawB);
    const hi = Math.max(rawA, rawB);
    const safeA = dur > 0.4 ? Math.min(lo, Math.max(0, dur - 0.4)) : lo;
    const minB = safeA + 1.5;
    const safeB =
      dur > minB
        ? Math.min(dur - 0.1, Math.max(minB, hi))
        : dur > safeA + 0.2
          ? Number((dur - 0.1).toFixed(2))
          : Math.max(minB, hi);
    this.pointA = Number(safeA.toFixed(2));
    this.pointB = Number(safeB.toFixed(2));
    return { state: 'AB', pointA: this.pointA, pointB: this.pointB };
  }

  getState() {
    const active = this.pointA !== null && this.pointB !== null && this.pointB > this.pointA;
    return {
      active,
      hasA: this.pointA !== null,
      a: this.pointA ?? 0,
      b: this.pointB ?? 0,
    };
  }

  /**
   * Returns target seek time (pointA) if current playback position passed pointB, else null.
   */
  checkSeekTarget(currentTime = 0) {
    if (this.pointA === null || this.pointB === null) return null;
    if (currentTime >= this.pointB) return this.pointA;
    return null;
  }

  getLabel(fmt) {
    const f = typeof fmt === 'function' ? fmt : (s) => `${Math.floor(s)}s`;
    if (this.pointA === null) return 'A-B';
    if (this.pointB === null) return `A ${f(this.pointA)}`;
    return `${f(this.pointA)}↔${f(this.pointB)}`;
  }
}

export class LyricOffsetManager {
  constructor({ maxOffsetSec = 6.0, stepSec = 0.25, maxTracks = 200 } = {}) {
    this.maxOffsetSec = maxOffsetSec;
    this.stepSec = stepSec;
    this.maxTracks = maxTracks;
    this.offsets = new Map();
  }

  loadFromObject(obj) {
    this.offsets.clear();
    if (!obj || typeof obj !== 'object') return;
    for (const [k, v] of Object.entries(obj)) {
      if (this.offsets.size >= this.maxTracks) break;
      const n = Number(v);
      if (k && Number.isFinite(n) && Math.abs(n) > 0.001) {
        this.offsets.set(k, this._clamp(n));
      }
    }
  }

  toObject() {
    const out = {};
    for (const [k, v] of this.offsets.entries()) {
      if (Math.abs(v) > 0.001) out[k] = v;
    }
    return out;
  }

  _clamp(val) {
    const rounded = Math.round(val / this.stepSec) * this.stepSec;
    return Number(Math.max(-this.maxOffsetSec, Math.min(this.maxOffsetSec, rounded)).toFixed(2));
  }

  get(trackUid) {
    if (!trackUid) return 0;
    return this.offsets.get(trackUid) || 0;
  }

  adjust(trackUid, deltaSec) {
    if (!trackUid) return 0;
    const next = this._clamp(this.get(trackUid) + (Number(deltaSec) || 0));
    if (Math.abs(next) < 0.001) {
      this.offsets.delete(trackUid);
      return 0;
    }
    // Refresh LRU order on update so active tracks aren't evicted first
    this.offsets.delete(trackUid);
    this.offsets.set(trackUid, next);
    if (this.offsets.size > this.maxTracks) {
      const oldest = this.offsets.keys().next().value;
      if (oldest) this.offsets.delete(oldest);
    }
    return next;
  }

  resetTrack(trackUid) {
    if (trackUid) this.offsets.delete(trackUid);
    return 0;
  }
}
