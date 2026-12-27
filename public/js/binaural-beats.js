// Aether Pulse (v2.1.3) — Zero-Asset Stereo Binaural Brainwave Beat Synthesizer
// Generates subtle left/right frequency-offset pure sine carriers (Alpha/Theta/Delta/Gamma) for headphone focus & deep sleep.

export const BINAURAL_MODES = {
  off: { id: 'off', label: '关闭', carrierHz: 0, beatHz: 0, gain: 0, desc: '关闭双耳节拍' },
  alpha: { id: 'alpha', label: 'α 专注 10Hz', carrierHz: 210, beatHz: 10, gain: 0.055, desc: '10Hz 阿尔法波：平静专注与高效学习' },
  theta: { id: 'theta', label: 'θ 冥想 6Hz', carrierHz: 184, beatHz: 6, gain: 0.052, desc: '6Hz 西塔波：深度冥想与灵感漫游' },
  delta: { id: 'delta', label: 'δ 深眠 2.5Hz', carrierHz: 148, beatHz: 2.5, gain: 0.048, desc: '2.5Hz 德尔塔波：晚间深度放松助眠' },
  gamma: { id: 'gamma', label: 'γ 敏锐 40Hz', carrierHz: 240, beatHz: 40, gain: 0.042, desc: '40Hz 伽马波：高敏锐度与心流冲刺' },
};

/**
 * Resolve exact left/right ear frequencies (symmetrically straddling carrierHz) for a binaural mode.
 */
export function computeBinauralFrequencies(modeId = 'off') {
  const cfg = BINAURAL_MODES[modeId] || BINAURAL_MODES.off;
  if (cfg.id === 'off' || cfg.carrierHz <= 0 || cfg.beatHz <= 0) {
    return {
      mode: 'off',
      leftHz: 0,
      rightHz: 0,
      beatHz: 0,
      gain: 0,
    };
  }
  const half = cfg.beatHz * 0.5;
  return {
    mode: cfg.id,
    leftHz: Number((cfg.carrierHz - half).toFixed(3)),
    rightHz: Number((cfg.carrierHz + half).toFixed(3)),
    beatHz: cfg.beatHz,
    gain: cfg.gain,
  };
}

export class BinauralBeatEngine {
  constructor() {
    this.ctx = null;
    this.dest = null;
    this.mode = 'off';
    this.oscL = null;
    this.oscR = null;
    this.merger = null;
    this.outGain = null;
  }

  attach(audioCtx, destinationNode) {
    if (!audioCtx || !destinationNode || this.ctx === audioCtx) return;
    this.ctx = audioCtx;
    this.dest = destinationNode;
    if (this.mode !== 'off') this.setMode(this.mode);
  }

  setMode(modeId = 'off') {
    const spec = computeBinauralFrequencies(modeId);
    this.mode = spec.mode;
    if (!this.ctx || !this.dest) return spec;
    const now = this.ctx.currentTime || 0;

    if (spec.mode === 'off') {
      if (this.outGain) {
        this.outGain.gain.cancelScheduledValues(now);
        this.outGain.gain.setTargetAtTime(0, now, 0.08);
      }
      const oldL = this.oscL;
      const oldR = this.oscR;
      const oldMerger = this.merger;
      this.oscL = null;
      this.oscR = null;
      this.merger = null;
      if (oldL || oldR || oldMerger) {
        setTimeout(() => {
          try { oldL?.stop(); oldL?.disconnect(); } catch {}
          try { oldR?.stop(); oldR?.disconnect(); } catch {}
          try { oldMerger?.disconnect(); } catch {}
        }, 320);
      }
      return spec;
    }

    if (!this.outGain) {
      this.outGain = this.ctx.createGain();
      this.outGain.gain.value = 0;
      this.outGain.connect(this.dest);
    }

    if (!this.oscL || !this.oscR) {
      const merger = this.ctx.createChannelMerger(2);
      const oscL = this.ctx.createOscillator();
      const oscR = this.ctx.createOscillator();
      oscL.type = 'sine';
      oscR.type = 'sine';
      oscL.frequency.setValueAtTime(spec.leftHz, now);
      oscR.frequency.setValueAtTime(spec.rightHz, now);
      oscL.connect(merger, 0, 0);
      oscR.connect(merger, 0, 1);
      merger.connect(this.outGain);
      oscL.start(now);
      oscR.start(now);
      this.oscL = oscL;
      this.oscR = oscR;
      this.merger = merger;
    } else {
      this.oscL.frequency.setTargetAtTime(spec.leftHz, now, 0.06);
      this.oscR.frequency.setTargetAtTime(spec.rightHz, now, 0.06);
    }
    this.outGain.gain.cancelScheduledValues(now);
    this.outGain.gain.setTargetAtTime(spec.gain, now, 0.12);
    return spec;
  }

  dispose() {
    this.mode = 'off';
    try { this.oscL?.stop(); this.oscL?.disconnect(); } catch {}
    try { this.oscR?.stop(); this.oscR?.disconnect(); } catch {}
    try { this.merger?.disconnect(); } catch {}
    try { this.outGain?.disconnect(); } catch {}
    this.oscL = null;
    this.oscR = null;
    this.merger = null;
    this.outGain = null;
  }
}
