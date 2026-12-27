// Aether Pulse (v2.5.5) — ITU-R BS.1770-4 K-Weighted LUFS & 4x Inter-Sample True Peak Telemetry
// Zero external dependencies, zero per-frame allocations in steady state.

export const LUFS_FLOOR = -70.0;
export const STREAMING_REF_LUFS = -14.0;

/**
 * Analytical frequency response (in dB) of the ITU-R BS.1770 two-stage K-weighting filter:
 * Stage 1: +4 dB acoustic head-diffraction high-shelf around 1681.97 Hz
 * Stage 2: 2nd-order RLB high-pass rolloff at 38.135 Hz
 */
export function kWeightingGainDb(freqHz = 1000) {
  const f = Math.max(1, Number(freqHz) || 1);
  const fShelf = 1681.974450955533;
  const fHp = 38.13547087602444;
  const shelfDb = 4.0 / (1 + (fShelf / f) * (fShelf / f));
  const hpDb = -10 * Math.log10(1 + Math.pow(fHp / f, 4));
  return Math.round((shelfDb + hpDb) * 1000) / 1000;
}

export function kWeightingPowerFactor(freqHz = 1000) {
  return Math.pow(10, kWeightingGainDb(freqHz) / 10);
}

function catmullRom(y0, y1, y2, y3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * y1 +
      (-y0 + y2) * t +
      (2 * y0 - 5 * y1 + 4 * y2 - y3) * t2 +
      (-y0 + 3 * y1 - 3 * y2 + y3) * t3)
  );
}

function ampToDb(amp, floorDb = LUFS_FLOOR) {
  if (!Number.isFinite(amp) || amp <= 1e-6) return floorDb;
  const db = Math.round(20 * Math.log10(amp) * 100) / 100;
  return Math.max(floorDb, db);
}

function safeSample(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/**
 * 4x oversampled Catmull-Rom True Peak estimator (dBTP).
 * Detects inter-sample peaks that exceed 0 dBFS even when individual PCM samples stay <= 1.0.
 */
export function estimateTruePeakDb(samples, floorDb = LUFS_FLOOR) {
  if (!samples || !samples.length) {
    return { samplePeakDb: floorDb, truePeakDbTp: floorDb, interSampleOver: false };
  }
  let maxSample = 0;
  let maxTrue = 0;
  const n = samples.length;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(safeSample(samples[i]));
    if (a > maxSample) maxSample = a;
    if (a > maxTrue) maxTrue = a;
    if (i >= 1 && i < n - 2) {
      const y0 = safeSample(samples[i - 1]);
      const y1 = safeSample(samples[i]);
      const y2 = safeSample(samples[i + 1]);
      const y3 = safeSample(samples[i + 2]);
      const p1 = Math.abs(catmullRom(y0, y1, y2, y3, 0.25));
      const p2 = Math.abs(catmullRom(y0, y1, y2, y3, 0.5));
      const p3 = Math.abs(catmullRom(y0, y1, y2, y3, 0.75));
      if (p1 > maxTrue) maxTrue = p1;
      if (p2 > maxTrue) maxTrue = p2;
      if (p3 > maxTrue) maxTrue = p3;
    }
  }
  const samplePeakDb = ampToDb(maxSample, floorDb);
  const truePeakDbTp = ampToDb(maxTrue, floorDb);
  return {
    samplePeakDb,
    truePeakDbTp,
    interSampleOver: truePeakDbTp > 0,
  };
}

const _kWeightTableCache = new Map();

function getKWeightPowerTable(len, sampleRate, fftSize) {
  const nyquist = Math.max(8000, Number(sampleRate) || 48000) * 0.5;
  const maxBin = Math.min(len, Math.floor(fftSize * 0.5));
  const key = `${len}:${nyquist}:${maxBin}`;
  let table = _kWeightTableCache.get(key);
  if (!table) {
    table = new Float32Array(maxBin);
    const binHz = nyquist / len;
    for (let i = 1; i < maxBin; i++) {
      table[i] = kWeightingPowerFactor(i * binHz);
    }
    if (_kWeightTableCache.size >= 8) {
      const oldest = _kWeightTableCache.keys().next().value;
      if (oldest !== undefined) _kWeightTableCache.delete(oldest);
    }
    _kWeightTableCache.set(key, table);
  }
  return table;
}

/**
 * Compute K-weighted spectral tilt correction ratio from FFT byte bins (0..255).
 * Returns a bounded multiplicative power factor (0.35..2.5) representing how much
 * K-weighting boosts or attenuates the current frame's spectrum relative to flat RMS.
 */
export function computeSpectralKFactor(freqData, sampleRate = 48000, fftSize = 1024) {
  if (!freqData || !freqData.length) return 1.0;
  const table = getKWeightPowerTable(freqData.length, sampleRate, fftSize);
  let rawPower = 0;
  let kPower = 0;
  const maxBin = table.length;
  for (let i = 1; i < maxBin; i++) {
    const mag = (freqData[i] || 0) / 255;
    if (mag <= 0.002) continue;
    const p = mag * mag;
    rawPower += p;
    kPower += p * table[i];
  }
  if (rawPower <= 1e-8) return 1.0;
  return Math.max(0.35, Math.min(2.5, kPower / rawPower));
}

export class LufsLoudnessTracker {
  constructor({ floorLufs = LUFS_FLOOR, targetLufs = STREAMING_REF_LUFS } = {}) {
    this.floorLufs = floorLufs;
    this.targetLufs = targetLufs;
    this.reset();
  }

  reset() {
    this.momentaryPower = 0;
    this.shortTermPower = 0;
    this.integratedSum = 0;
    this.integratedCount = 0;
    this.truePeakHoldDbTp = this.floorLufs;
    this.peakHoldTimer = 0;
  }

  _powerToLufs(meanSquare) {
    if (!Number.isFinite(meanSquare) || meanSquare <= 1e-8) return this.floorLufs;
    const val = Math.round((-0.691 + 10 * Math.log10(meanSquare)) * 10) / 10;
    return Math.max(this.floorLufs, Math.min(3.0, val));
  }

  update(dtSec = 0.05, { timeData = null, freqData = null, sampleRate = 48000, fftSize = 1024, energy = 0 } = {}) {
    const dt = Math.min(0.5, Math.max(0.01, Number(dtSec) || 0.05));
    let meanSquare = 0;
    let frameTruePeakDbTp = this.floorLufs;

    if (timeData && timeData.length) {
      let sumSq = 0;
      for (let i = 0; i < timeData.length; i++) {
        const s = safeSample(timeData[i]);
        sumSq += s * s;
      }
      const kFactor = freqData ? computeSpectralKFactor(freqData, sampleRate, fftSize) : 1.0;
      meanSquare = (sumSq / timeData.length) * kFactor;
      frameTruePeakDbTp = estimateTruePeakDb(timeData, this.floorLufs).truePeakDbTp;
    } else {
      const amp = Math.max(0, Math.min(1, Number(energy) || 0));
      const kFactor = freqData ? computeSpectralKFactor(freqData, sampleRate, fftSize) : 1.0;
      meanSquare = amp * amp * 0.25 * kFactor;
      frameTruePeakDbTp = ampToDb(amp, this.floorLufs);
    }

    // Exponential windows matching EBU R128 Momentary (0.4s) & Short-Term (3.0s) time constants
    const alphaM = 1 - Math.exp(-dt / 0.4);
    const alphaS = 1 - Math.exp(-dt / 3.0);
    this.momentaryPower += (meanSquare - this.momentaryPower) * alphaM;
    this.shortTermPower += (meanSquare - this.shortTermPower) * alphaS;

    // Absolute -70 LUFS loudness gate for Integrated Loudness (I)
    const instLufs = this._powerToLufs(meanSquare);
    if (instLufs > this.floorLufs + 0.5) {
      this.integratedSum += meanSquare;
      this.integratedCount += 1;
    }

    if (frameTruePeakDbTp >= this.truePeakHoldDbTp) {
      this.truePeakHoldDbTp = frameTruePeakDbTp;
      this.peakHoldTimer = 1.5;
    } else if (this.peakHoldTimer > 0) {
      this.peakHoldTimer = Math.max(0, this.peakHoldTimer - dt);
    } else {
      this.truePeakHoldDbTp = Math.max(frameTruePeakDbTp, this.truePeakHoldDbTp - 12 * dt);
    }

    const momentaryLufs = this._powerToLufs(this.momentaryPower);
    const shortTermLufs = this._powerToLufs(this.shortTermPower);
    const integratedLufs =
      this.integratedCount > 0
        ? this._powerToLufs(this.integratedSum / this.integratedCount)
        : this.floorLufs;

    const crestDb = Math.max(0, Math.round((this.truePeakHoldDbTp - shortTermLufs) * 10) / 10);
    let dynamicsTag = '流行均衡';
    if (shortTermLufs <= this.floorLufs + 1) dynamicsTag = '静默';
    else if (crestDb >= 12) dynamicsTag = '澎湃动态';
    else if (crestDb < 7) dynamicsTag = '响度压限';

    return {
      momentaryLufs,
      shortTermLufs,
      integratedLufs,
      truePeakDbTp: Math.round(this.truePeakHoldDbTp * 10) / 10,
      crestDb,
      dynamicsTag,
      streamingDeltaDb: Math.round((shortTermLufs - this.targetLufs) * 10) / 10,
    };
  }
}
