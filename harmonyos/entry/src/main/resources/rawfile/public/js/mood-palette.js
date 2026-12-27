// Aether Pulse — Real-Time BPM & Tonal Mode Emotion Auto-Palette Engine (v1.7.6)
// Pure zero-dependency DSP + color-psychology mapping usable in Player, Website & Node.js tests.

export const MOOD_PALETTES = {
  euphoric: {
    id: 'euphoric',
    label: '燃情高能',
    modeLabel: '明亮大调',
    rgb: [[1.0, 0.34, 0.68], [0.28, 0.88, 1.0], [1.0, 0.78, 0.34]],
    hex: ['#ff57ad', '#47e0ff', '#ffc757'],
  },
  cyber_drive: {
    id: 'cyber_drive',
    label: '赛博暗涌',
    modeLabel: '张力小调',
    rgb: [[0.46, 0.38, 1.0], [0.92, 0.28, 0.88], [0.22, 0.86, 1.0]],
    hex: ['#7561ff', '#eb47e0', '#38dbff'],
  },
  golden_warmth: {
    id: 'golden_warmth',
    label: '明媚暖阳',
    modeLabel: '温暖大调',
    rgb: [[1.0, 0.74, 0.38], [0.98, 0.46, 0.56], [0.46, 0.78, 1.0]],
    hex: ['#ffbd61', '#fa758f', '#75c7ff'],
  },
  midnight_blue: {
    id: 'midnight_blue',
    label: '忧郁深海',
    modeLabel: '深沉小调',
    rgb: [[0.24, 0.56, 1.0], [0.18, 0.78, 0.84], [0.54, 0.42, 0.96]],
    hex: ['#3d8fff', '#2ec7d6', '#8a6bf5'],
  },
  ethereal_heal: {
    id: 'ethereal_heal',
    label: '治愈空灵',
    modeLabel: '清透大调',
    rgb: [[0.28, 0.94, 0.82], [0.66, 0.62, 1.0], [0.88, 0.94, 1.0]],
    hex: ['#47f0d1', '#a89eff', '#e0f0ff'],
  },
  prism_groove: {
    id: 'prism_groove',
    label: '律动霓虹',
    modeLabel: '均衡调性',
    rgb: [[0.32, 0.86, 1.0], [0.58, 0.45, 1.0], [0.95, 0.54, 0.86]],
    hex: ['#52dbff', '#9473ff', '#f28adb'],
  },
};

/**
 * Estimates tempo (BPM) from beat onset timestamps (ms) via octave-folded IOI kernel voting.
 */
export function estimateBpmFromOnsets(timestampsMs = [], { minBpm = 62, maxBpm = 178 } = {}) {
  if (!Array.isArray(timestampsMs) || timestampsMs.length < 3) {
    return { bpm: 0, confidence: 0 };
  }
  const sorted = timestampsMs
    .map((v) => Number(v))
    .filter((v) => Number.isFinite(v) && v >= 0)
    .sort((a, b) => a - b);
  if (sorted.length < 3) return { bpm: 0, confidence: 0 };

  const bins = new Float32Array(maxBpm + 2);
  let votes = 0;

  for (let i = 1; i < sorted.length; i++) {
    for (let lag = 1; lag <= Math.min(3, i); lag++) {
      const dt = sorted[i] - sorted[i - lag];
      if (dt < 180 || dt > 2400) continue;
      let cand = 60000 / dt;
      while (cand < minBpm) cand *= 2;
      while (cand > maxBpm) cand /= 2;
      const weight = lag === 1 ? 1.0 : lag === 2 ? 0.55 : 0.3;
      const center = Math.round(cand);
      for (let d = -2; d <= 2; d++) {
        const idx = center + d;
        if (idx >= minBpm && idx <= maxBpm) {
          bins[idx] += weight * Math.exp(-(d * d) / 2.2);
        }
      }
      votes += weight;
    }
  }

  if (votes <= 0) return { bpm: 0, confidence: 0 };

  let bestBpm = 108;
  let bestScore = 0;
  for (let b = minBpm; b <= maxBpm; b++) {
    if (bins[b] > bestScore) {
      bestScore = bins[b];
      bestBpm = b;
    }
  }

  const confidence = Math.max(0, Math.min(1, bestScore / Math.max(1.5, votes * 0.55)));
  return { bpm: bestBpm, confidence: Number(confidence.toFixed(3)) };
}

/**
 * Estimates harmonic spectral brightness & major/minor perceptual mode from normalized FFT bins (0..1).
 */
export function estimateSpectralMode(bins = []) {
  const len = bins?.length || 0;
  if (len < 8) return { brightness: 0.5, mode: 'balanced', warmth: 0.5 };

  let weightedSum = 0;
  let total = 0;
  let lowEnergy = 0;
  let midEnergy = 0;
  let highEnergy = 0;
  const lowEnd = Math.floor(len * 0.22);
  const midEnd = Math.floor(len * 0.62);

  for (let i = 0; i < len; i++) {
    const v = Math.max(0, Number(bins[i]) || 0);
    weightedSum += (i / (len - 1)) * v;
    total += v;
    if (i < lowEnd) lowEnergy += v;
    else if (i < midEnd) midEnergy += v;
    else highEnergy += v;
  }

  if (total < 0.001) return { brightness: 0.5, mode: 'balanced', warmth: 0.5 };
  const brightness = Math.max(0, Math.min(1, weightedSum / total));
  const highRatio = (midEnergy * 0.45 + highEnergy) / total;
  const lowRatio = lowEnergy / total;

  let mode = 'balanced';
  if (brightness >= 0.48 && highRatio > 0.56) mode = 'major';
  else if (brightness <= 0.34 || lowRatio > 0.52) mode = 'minor';

  return {
    brightness: Math.round(brightness * 1000) / 1000,
    warmth: Math.round((midEnergy / total) * 1000) / 1000,
    mode,
  };
}

/**
 * Selects an emotional Apple Liquid Glass color palette based on BPM, tonal mode, and energy.
 */
export function selectMoodPalette({ bpm = 108, mode = 'balanced', energy = 0.5, brightness = 0.5 } = {}) {
  const tempo = Number(bpm) || 108;
  const isBright = mode === 'major' || (mode === 'balanced' && brightness >= 0.52);
  const isDark = mode === 'minor' || (mode === 'balanced' && brightness <= 0.34);

  if (tempo >= 122) {
    return isDark ? MOOD_PALETTES.cyber_drive : MOOD_PALETTES.euphoric;
  }
  if (tempo <= 94) {
    return isBright ? MOOD_PALETTES.ethereal_heal : MOOD_PALETTES.midnight_blue;
  }
  if (isDark) return energy > 0.58 ? MOOD_PALETTES.cyber_drive : MOOD_PALETTES.midnight_blue;
  if (isBright) return MOOD_PALETTES.golden_warmth;
  return MOOD_PALETTES.prism_groove;
}

export class MoodPaletteTracker {
  constructor({ switchCooldownMs = 2400 } = {}) {
    this.switchCooldownMs = switchCooldownMs;
    this.onsets = [];
    this.bpm = 108;
    this.confidence = 0;
    this.brightnessEma = 0.46;
    this.energyEma = 0.45;
    this.mode = 'balanced';
    this.currentMood = MOOD_PALETTES.prism_groove;
    this.lastSwitchMs = -Infinity;
  }

  reset() {
    this.onsets = [];
    this.bpm = 108;
    this.confidence = 0;
    this.brightnessEma = 0.46;
    this.energyEma = 0.45;
    this.mode = 'balanced';
    this.currentMood = MOOD_PALETTES.prism_groove;
    this.lastSwitchMs = -Infinity;
  }

  update(nowMs, { beat = false, bins64 = null, energy = 0.45, bpmHint = 0 } = {}) {
    if (beat) {
      const prev = this.onsets[this.onsets.length - 1] || 0;
      if (nowMs - prev >= 210) {
        this.onsets.push(nowMs);
        // Keep a rolling 14-second window of recent beats
        while (this.onsets.length > 36 || (this.onsets.length > 0 && nowMs - this.onsets[0] > 14000)) {
          this.onsets.shift();
        }
        const est = estimateBpmFromOnsets(this.onsets);
        if (est.bpm > 0 && est.confidence > 0.25) {
          this.bpm = Math.round(this.bpm * 0.55 + est.bpm * 0.45);
          this.confidence = est.confidence;
        }
      }
    } else if (bpmHint > 0) {
      this.bpm = Math.round(bpmHint);
      this.confidence = 0.9;
    }

    if (bins64 && bins64.length >= 8) {
      const spec = estimateSpectralMode(bins64);
      this.brightnessEma = this.brightnessEma * 0.92 + spec.brightness * 0.08;
      this.mode = spec.mode;
    }
    this.energyEma = this.energyEma * 0.92 + (Number(energy) || 0) * 0.08;

    const candidate = selectMoodPalette({
      bpm: this.bpm,
      mode: this.mode,
      energy: this.energyEma,
      brightness: this.brightnessEma,
    });

    let changed = false;
    if (candidate.id !== this.currentMood.id && nowMs - this.lastSwitchMs >= this.switchCooldownMs) {
      this.currentMood = candidate;
      this.lastSwitchMs = nowMs;
      changed = true;
    }

    return {
      changed,
      bpm: this.bpm,
      confidence: this.confidence,
      mode: this.mode,
      mood: this.currentMood,
    };
  }
}
