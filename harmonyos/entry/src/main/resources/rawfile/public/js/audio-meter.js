// Aether Pulse (v2.1.5) — Real-Time dBFS Peak-Hold Ballistics & Spectral Balance Telemetry Meter
// Zero-allocation audio metering math for the live HUD (Hotkey I) and mastering headroom checks.

export function linearToDb(amp = 0, floorDb = -60) {
  const floor = Number.isFinite(Number(floorDb)) ? Number(floorDb) : -60;
  const rawA = Number(amp);
  const a = Number.isFinite(rawA) ? Math.max(0, rawA) : 0;
  if (a <= 1e-6) return floor;
  const db = 20 * Math.log10(a);
  return Math.max(floor, Math.min(0, Math.round(db * 100) / 100));
}

/**
 * Classify instantaneous Bass / Mid / Treble energy ratios into an intuitive tonal balance label.
 */
export function computeSpectralBalance({ bass = 0, mid = 0, treble = 0 } = {}) {
  const b = Math.max(0, Number(bass) || 0);
  const m = Math.max(0, Number(mid) || 0);
  const t = Math.max(0, Number(treble) || 0);
  const total = b + m + t;
  if (total < 0.02) {
    return { tag: '静默', bassPct: 33, midPct: 34, treblePct: 33 };
  }
  const bassPct = Math.round((b / total) * 100);
  const treblePct = Math.round((t / total) * 100);
  const midPct = Math.max(0, 100 - bassPct - treblePct);
  let tag = '均衡';
  if (bassPct >= 46) tag = '低频饱满';
  else if (treblePct >= 40) tag = '通透明亮';
  else if (midPct >= 45) tag = '人声醇厚';
  return { tag, bassPct, midPct, treblePct };
}

/**
 * Ballistic RMS + Peak-Hold VU meter with smooth decay and clipping headroom indicator.
 */
export class AudioTelemetryMeter {
  constructor({ holdSec = 0.85, decayDbPerSec = 18, floorDb = -60 } = {}) {
    this.holdSec = holdSec;
    this.decayDbPerSec = decayDbPerSec;
    this.floorDb = floorDb;
    this.rmsDb = floorDb;
    this.peakDb = floorDb;
    this.holdTimer = 0;
  }

  reset() {
    this.rmsDb = this.floorDb;
    this.peakDb = this.floorDb;
    this.holdTimer = 0;
  }

  update(dtSec, { energy = 0, bass = 0, mid = 0, treble = 0 } = {}) {
    const dt = Math.min(0.1, Math.max(0.001, Number(dtSec) || 0.016));
    const amp = Math.min(1, Math.max(Number(energy) || 0, (Number(bass) || 0) * 0.85));
    const instDb = linearToDb(amp, this.floorDb);
    const alpha = Math.min(1, dt * 10);
    this.rmsDb = this.rmsDb + (instDb - this.rmsDb) * alpha;

    if (instDb >= this.peakDb) {
      this.peakDb = instDb;
      this.holdTimer = this.holdSec;
    } else if (this.holdTimer > 0) {
      this.holdTimer = Math.max(0, this.holdTimer - dt);
    } else {
      this.peakDb = Math.max(this.rmsDb, this.peakDb - this.decayDbPerSec * dt);
    }

    const balance = computeSpectralBalance({ bass, mid, treble });
    return {
      rmsDb: Math.round(this.rmsDb * 10) / 10,
      peakDb: Math.round(this.peakDb * 10) / 10,
      clipping: this.peakDb >= -0.5,
      balance,
    };
  }
}
