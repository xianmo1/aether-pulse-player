// Aether Pulse (v1.8.7) — Live Microphone / Line-In Audio Visualizer Engine
// Strictly routes MediaStream -> AnalyserNode ONLY (never to ctx.destination) for zero speaker feedback.

/**
 * Pure FFT analyzer for live microphone / line-in frames.
 * Includes a subtle silence noise gate so room background hiss stays calm.
 */
export function analyzeMicSpectrumFrame(
  freqBytes,
  { prevBass = 0, beatDecay = 0, snareDecay = 0, dt = 0.016, sensitivity = 1.35, noiseFloor = 0.045 } = {}
) {
  const safeDt = Math.min(0.08, Math.max(0.001, Number(dt) || 0.016));
  const gain = Math.max(0.4, Math.min(2.8, Number(sensitivity) || 1.35));
  const len = freqBytes ? freqBytes.length : 0;
  const bins64 = new Float32Array(64);

  if (!len) {
    return {
      bass: 0,
      mid: 0,
      treble: 0,
      energy: 0,
      beat: false,
      beatPulse: 0,
      beatStrength: 0,
      snare: false,
      snarePulse: 0,
      bins64,
      nextPrevBass: 0,
      nextBeatDecay: 0,
      nextSnareDecay: 0,
    };
  }

  let bassSum = 0;
  let midSum = 0;
  let trebleSum = 0;
  const bassEnd = Math.max(4, Math.min(len, Math.floor(len * 0.08)));
  const midEnd = Math.max(bassEnd + 4, Math.min(len, Math.floor(len * 0.32)));
  const trebEnd = Math.max(midEnd + 4, Math.min(len, Math.floor(len * 0.78)));

  for (let i = 0; i < bassEnd; i++) bassSum += freqBytes[i] / 255;
  for (let i = bassEnd; i < midEnd; i++) midSum += freqBytes[i] / 255;
  for (let i = midEnd; i < trebEnd; i++) trebleSum += freqBytes[i] / 255;

  const rawBass = bassSum / Math.max(1, bassEnd);
  const rawMid = midSum / Math.max(1, midEnd - bassEnd);
  const rawTreble = trebleSum / Math.max(1, trebEnd - midEnd);

  const gate = (v) => (v <= noiseFloor ? 0 : Math.min(1, ((v - noiseFloor) / (1 - noiseFloor)) * gain));
  const bass = gate(rawBass);
  const mid = gate(rawMid);
  const treble = gate(rawTreble);

  for (let i = 0; i < 64; i++) {
    const srcIdx = Math.min(len - 1, Math.floor((i / 64) * trebEnd));
    bins64[i] = gate(freqBytes[srcIdx] / 255);
  }

  const flux = bass - prevBass;
  let nextBeatDecay = Math.max(0, beatDecay - safeDt * 3.8);
  let nextSnareDecay = Math.max(0, snareDecay - safeDt * 4.5);
  let beat = false;
  let beatStrength = 0;
  let snare = false;

  if (flux > 0.11 && bass > 0.28 && nextBeatDecay < 0.45) {
    beat = true;
    beatStrength = Math.min(1.6, 0.75 + bass * 0.8 + flux * 1.1);
    nextBeatDecay = Math.min(1.25, Math.max(nextBeatDecay, beatStrength * 0.85));
  }
  if (mid > 0.36 && treble > 0.24 && nextSnareDecay < 0.3) {
    snare = true;
    nextSnareDecay = Math.min(1.0, (mid + treble) * 0.65);
  }

  const nextPrevBass = prevBass * 0.74 + bass * 0.26;
  const energy = Math.min(1.2, bass * 0.52 + mid * 0.34 + treble * 0.24);

  return {
    bass,
    mid,
    treble,
    energy,
    beat,
    beatPulse: Math.max(nextBeatDecay, bass * 0.55),
    beatStrength,
    snare,
    snarePulse: nextSnareDecay,
    bins64,
    nextPrevBass,
    nextBeatDecay,
    nextSnareDecay,
  };
}

export class LiveMicAudioInput {
  constructor({ sensitivity = 1.4 } = {}) {
    this.active = false;
    this._starting = false;
    this._startToken = 0;
    this.sensitivity = sensitivity;
    this.stream = null;
    this.source = null;
    this.analyser = null;
    this.freqBuf = null;
    this.prevBass = 0;
    this.beatDecay = 0;
    this.snareDecay = 0;
  }

  async start(audioCtx) {
    if (this.active || this._starting) return this.active;
    if (!navigator?.mediaDevices?.getUserMedia) {
      throw new Error('当前环境不支持麦克风音频捕获');
    }
    const token = ++this._startToken;
    this._starting = true;
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
        video: false,
      });
      if (token !== this._startToken) {
        for (const t of stream.getTracks()) {
          try { t.stop(); } catch {}
        }
        return false;
      }
      this.stream = stream;
      this.source = audioCtx.createMediaStreamSource(stream);
      this.analyser = audioCtx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0.68;
      // IMPORTANT: Never connect mic analyser to audioCtx.destination (prevents speaker howl)
      this.source.connect(this.analyser);
      this.freqBuf = new Uint8Array(this.analyser.frequencyBinCount);
      this.prevBass = 0;
      this.beatDecay = 0;
      this.snareDecay = 0;
      this.active = true;
      return true;
    } catch (err) {
      if (stream) {
        for (const t of stream.getTracks()) {
          try { t.stop(); } catch {}
        }
      }
      this.stop();
      throw err;
    } finally {
      if (token === this._startToken) {
        this._starting = false;
      }
    }
  }

  stop() {
    this._startToken += 1;
    this._starting = false;
    this.active = false;
    try { this.source?.disconnect(); } catch {}
    try { this.analyser?.disconnect(); } catch {}
    if (this.stream) {
      for (const t of this.stream.getTracks()) {
        try { t.stop(); } catch {}
      }
    }
    this.stream = null;
    this.source = null;
    this.analyser = null;
    this.freqBuf = null;
  }

  sample(dt) {
    if (!this.active || !this.analyser || !this.freqBuf) return null;
    this.analyser.getByteFrequencyData(this.freqBuf);
    const out = analyzeMicSpectrumFrame(this.freqBuf, {
      prevBass: this.prevBass,
      beatDecay: this.beatDecay,
      snareDecay: this.snareDecay,
      dt,
      sensitivity: this.sensitivity,
    });
    this.prevBass = out.nextPrevBass;
    this.beatDecay = out.nextBeatDecay;
    this.snareDecay = out.nextSnareDecay;
    return out;
  }
}
