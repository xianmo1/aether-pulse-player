// Aether Pulse (v1.9.5) — Zero-Asset Procedural Ambient Soundscape Mixer
// Pure math WebAudio noise synthesis (Rain / Cosmic Wind / Vinyl Crackle / Fireplace) — 0 KB audio assets, 100% offline.

export const AMBIENT_CHANNELS = {
  rain: { id: 'rain', label: '窗外细雨', defaultGain: 0.24 },
  cosmic_wind: { id: 'cosmic_wind', label: '深空星风', defaultGain: 0.22 },
  vinyl: { id: 'vinyl', label: '黑胶底噪', defaultGain: 0.18 },
  fireplace: { id: 'fireplace', label: '壁炉微火', defaultGain: 0.22 },
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Paul Kellet 7-pole Pink Noise filter (-3 dB/oct) for lush rain & natural acoustics.
 */
export function generatePinkNoiseSamples(length = 48000, seed = 4201) {
  const n = Math.max(256, Math.floor(length) || 48000);
  const out = new Float32Array(n);
  const rand = mulberry32(seed);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  let peak = 0.001;
  for (let i = 0; i < n; i++) {
    const white = rand() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    const v = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
    b6 = white * 0.115926;
    out[i] = v;
    const a = Math.abs(v);
    if (a > peak) peak = a;
  }
  const scale = 0.72 / peak;
  for (let i = 0; i < n; i++) out[i] *= scale;
  return out;
}

/**
 * Leaky-integrated Brown Noise (-6 dB/oct) for deep cosmic wind & warm hearth rumble.
 */
export function generateBrownNoiseSamples(length = 48000, seed = 7919) {
  const n = Math.max(256, Math.floor(length) || 48000);
  const out = new Float32Array(n);
  const rand = mulberry32(seed);
  let last = 0;
  let peak = 0.001;
  for (let i = 0; i < n; i++) {
    const white = rand() * 2 - 1;
    last = (last + 0.025 * white) / 1.022;
    out[i] = last;
    const a = Math.abs(last);
    if (a > peak) peak = a;
  }
  const scale = 0.75 / peak;
  for (let i = 0; i < n; i++) out[i] *= scale;
  return out;
}

/**
 * Vintage Vinyl Crackle & Warm Dust Floor (subtle tape bed + sparse impulse pops).
 */
export function generateVinylCrackleSamples(length = 48000, seed = 9001, crackleDensity = 0.0014) {
  const n = Math.max(256, Math.floor(length) || 48000);
  const out = new Float32Array(n);
  const rand = mulberry32(seed);
  let lp = 0;
  let popDecay = 0;
  for (let i = 0; i < n; i++) {
    const w = rand() * 2 - 1;
    lp = lp * 0.72 + w * 0.28;
    if (rand() < crackleDensity) {
      popDecay = (rand() > 0.5 ? 1 : -1) * (0.35 + rand() * 0.55);
    }
    popDecay *= 0.82;
    out[i] = Math.max(-0.9, Math.min(0.9, lp * 0.09 + popDecay));
  }
  return out;
}

export class AmbientSoundscapeMixer {
  constructor() {
    this.ctx = null;
    this.dest = null;
    this.channels = new Map();
    this.levels = { rain: 0, cosmic_wind: 0, vinyl: 0, fireplace: 0 };
  }

  attach(audioCtx, destinationNode) {
    this.ctx = audioCtx;
    this.dest = destinationNode;
    for (const [id, lv] of Object.entries(this.levels)) {
      if (lv > 0.005) this._ensureChannel(id);
    }
  }

  _ensureChannel(id) {
    if (!this.ctx || !this.dest || this.channels.has(id)) return;
    const sr = this.ctx.sampleRate || 48000;
    const len = sr * 4; // 4-second seamless loop buffer
    const buf = this.ctx.createBuffer(2, len, sr);

    if (id === 'rain') {
      buf.getChannelData(0).set(generatePinkNoiseSamples(len, 1101));
      buf.getChannelData(1).set(generatePinkNoiseSamples(len, 2202));
    } else if (id === 'cosmic_wind') {
      buf.getChannelData(0).set(generateBrownNoiseSamples(len, 3303));
      buf.getChannelData(1).set(generateBrownNoiseSamples(len, 4404));
    } else if (id === 'vinyl') {
      buf.getChannelData(0).set(generateVinylCrackleSamples(len, 5505, 0.0012));
      buf.getChannelData(1).set(generateVinylCrackleSamples(len, 6606, 0.0012));
    } else {
      // fireplace: warm brown rumble + ember crackle
      const bL = generateBrownNoiseSamples(len, 7707);
      const bR = generateBrownNoiseSamples(len, 8808);
      const cL = generateVinylCrackleSamples(len, 9909, 0.0022);
      const cR = generateVinylCrackleSamples(len, 1010, 0.0022);
      const dL = buf.getChannelData(0);
      const dR = buf.getChannelData(1);
      for (let i = 0; i < len; i++) {
        dL[i] = bL[i] * 0.55 + cL[i] * 0.45;
        dR[i] = bR[i] * 0.55 + cR[i] * 0.45;
      }
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    if (id === 'rain') {
      filter.type = 'bandpass';
      filter.frequency.value = 1350;
      filter.Q.value = 0.55;
    } else if (id === 'cosmic_wind') {
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      filter.Q.value = 1.6;
    } else if (id === 'vinyl') {
      filter.type = 'highpass';
      filter.frequency.value = 650;
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = 920;
    }

    const gain = this.ctx.createGain();
    gain.gain.value = this.levels[id] || 0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.dest);
    src.start();

    this.channels.set(id, { src, filter, gain, stopTimer: null });
  }

  _teardownChannel(id) {
    const ch = this.channels.get(id);
    if (!ch) return;
    if (ch.stopTimer) {
      clearTimeout(ch.stopTimer);
      ch.stopTimer = null;
    }
    this.channels.delete(id);
    try { ch.src.stop(); } catch {}
    try { ch.src.disconnect(); } catch {}
    try { ch.filter.disconnect(); } catch {}
    try { ch.gain.disconnect(); } catch {}
  }

  setLevel(id, level) {
    if (!AMBIENT_CHANNELS[id]) return 0;
    const v = Math.max(0, Math.min(0.65, Number(level) || 0));
    this.levels[id] = v;
    if (v > 0.005) {
      this._ensureChannel(id);
      const ch = this.channels.get(id);
      if (ch) {
        if (ch.stopTimer) {
          clearTimeout(ch.stopTimer);
          ch.stopTimer = null;
        }
        if (this.ctx) {
          const now = this.ctx.currentTime || 0;
          ch.gain.gain.cancelScheduledValues(now);
          ch.gain.gain.setTargetAtTime(v, now, 0.08);
        }
      }
      return v;
    }
    const ch = this.channels.get(id);
    if (ch) {
      if (this.ctx) {
        const now = this.ctx.currentTime || 0;
        ch.gain.gain.cancelScheduledValues(now);
        ch.gain.gain.setTargetAtTime(0, now, 0.06);
      }
      if (!ch.stopTimer) {
        ch.stopTimer = setTimeout(() => {
          if ((this.levels[id] || 0) <= 0.005) {
            this._teardownChannel(id);
          }
        }, 260);
      }
    }
    return 0;
  }

  toggle(id) {
    if (!AMBIENT_CHANNELS[id]) return 0;
    const cur = this.levels[id] || 0;
    return this.setLevel(id, cur > 0.01 ? 0 : AMBIENT_CHANNELS[id].defaultGain);
  }

  dispose() {
    for (const id of Object.keys(this.levels)) {
      this.levels[id] = 0;
      this._teardownChannel(id);
    }
  }
}
