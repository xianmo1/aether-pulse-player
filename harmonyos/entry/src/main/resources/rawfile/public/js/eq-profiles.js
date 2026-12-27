// Aether Pulse (v1.9.1) — Custom Named 5-Band EQ Profile Manager & Interactive Tap-Tempo BPM Tracker

export const MAX_CUSTOM_EQ_PROFILES = 8;

export function normalizeEqGains(gains = []) {
  const out = [0, 0, 0, 0, 0];
  if (!Array.isArray(gains)) return out;
  for (let i = 0; i < 5; i++) {
    const v = Number(gains[i]);
    out[i] = Number.isFinite(v) ? Math.max(-12, Math.min(12, Math.round(v * 2) / 2)) : 0;
  }
  return out;
}

export function sanitizeEqProfileName(raw = '') {
  return String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 18);
}

export function upsertCustomEqProfile(list = [], name = '', gains = []) {
  const cleanName = sanitizeEqProfileName(name);
  if (!cleanName) return { list: Array.isArray(list) ? [...list] : [], saved: null };
  const cleanGains = normalizeEqGains(gains);
  const existing = Array.isArray(list) ? list.filter((p) => p && p.name && Array.isArray(p.gains)) : [];
  const idx = existing.findIndex((p) => p.name.toLowerCase() === cleanName.toLowerCase());
  const item = {
    id: idx >= 0 ? existing[idx].id : `eq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    gains: cleanGains,
  };
  let next;
  if (idx >= 0) {
    next = [...existing];
    next[idx] = item;
  } else {
    next = [item, ...existing].slice(0, MAX_CUSTOM_EQ_PROFILES);
  }
  return { list: next, saved: item };
}

export function removeCustomEqProfile(list = [], id = '') {
  if (!Array.isArray(list)) return [];
  return list.filter((p) => p && p.id !== id);
}

/**
 * Interactive Tap-Tempo BPM Tracker (50..210 BPM).
 * Resets automatically after 2.4 seconds of inactivity and trims single outlier intervals.
 */
export class TapTempoTracker {
  constructor({ resetGapMs = 2400, maxTaps = 8 } = {}) {
    this.resetGapMs = resetGapMs;
    this.maxTaps = maxTaps;
    this.taps = [];
    this.bpm = 0;
  }

  reset() {
    this.taps = [];
    this.bpm = 0;
  }

  tap(nowMs = Date.now()) {
    const raw = Number(nowMs);
    const t = Number.isFinite(raw) ? raw : Date.now();
    if (this.taps.length > 0) {
      const dtLast = t - this.taps[this.taps.length - 1];
      if (dtLast > this.resetGapMs || dtLast < 0) {
        this.taps = [];
      }
    }
    this.taps.push(t);
    if (this.taps.length > this.maxTaps) {
      this.taps.shift();
    }
    if (this.taps.length < 2) {
      return { bpm: this.bpm, taps: this.taps.length, locked: false };
    }
    const intervals = [];
    for (let i = 1; i < this.taps.length; i++) {
      const dt = this.taps[i] - this.taps[i - 1];
      if (dt >= 260 && dt <= 1300) intervals.push(dt);
    }
    if (!intervals.length) {
      return { bpm: this.bpm, taps: this.taps.length, locked: false };
    }
    intervals.sort((a, b) => a - b);
    const trimmed = intervals.length >= 4 ? intervals.slice(1, -1) : intervals;
    const avgMs = trimmed.reduce((s, v) => s + v, 0) / trimmed.length;
    const bpm = Math.max(50, Math.min(210, Math.round(60000 / avgMs)));
    this.bpm = bpm;
    return { bpm, taps: this.taps.length, locked: this.taps.length >= 3 };
  }
}
