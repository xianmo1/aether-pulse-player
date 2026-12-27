// Aether Pulse (v1.8.8) — Real-Time Musical Section Auto-Choreographer
// Tracks short-term vs long-term energy envelopes to classify intro/verse/buildup/drop
// and orchestrate particle formations + 3D camera modes dynamically with anti-thrash hysteresis.

export const SECTION_PROFILES = {
  calm: {
    id: 'calm',
    label: '静谧主歌',
    presets: ['coral_reef', 'harp', 'aurora_curtain', 'saturn', 'lotus', 'jellyfish', 'quantum', 'sakura', 'galaxy', 'covercloud'],
    cameraMode: 'drift',
  },
  buildup: {
    id: 'buildup',
    label: '蓄力过渡',
    presets: ['glass_fountain', 'hourglass', 'torusknot', 'tesseract', 'portal', 'blackhole', 'dna'],
    cameraMode: 'orbit',
  },
  drop: {
    id: 'drop',
    label: '副歌爆发',
    presets: ['star_mandala', 'flux_torus', 'crystal_tree', 'astrolabe', 'lorenz', 'supernova', 'terrain', 'phoenix'],
    cameraMode: 'beat_snap',
  },
};

export class StageChoreographer {
  constructor({ switchCooldownMs = 7500 } = {}) {
    this.switchCooldownMs = Math.max(2000, Number(switchCooldownMs) || 7500);
    this.shortEnergy = 0.18;
    this.longEnergy = 0.22;
    this.recentSnares = 0;
    this.section = 'calm';
    this.lastSwitchAt = -Infinity;
    this.sectionCursor = { calm: 0, buildup: 0, drop: 0 };
    this._steadyOut = {
      section: 'calm',
      label: SECTION_PROFILES.calm.label,
      energyRatio: 1,
      changed: false,
      recommendedPreset: null,
      recommendedCamera: null,
      burstIntensity: 0,
    };
  }

  reset() {
    this.shortEnergy = 0.18;
    this.longEnergy = 0.22;
    this.recentSnares = 0;
    this.section = 'calm';
    this.lastSwitchAt = -Infinity;
  }

  update(nowMs, dt, { energy = 0, bass = 0, beat = false, snare = false } = {}) {
    const safeDt = Math.min(0.1, Math.max(0.001, Number(dt) || 0.016));
    const e = Math.max(0, Math.min(1.5, Number(energy) || 0));
    const b = Math.max(0, Math.min(1.5, Number(bass) || 0));

    // Fast ~1.2s envelope vs slow ~9s baseline envelope
    this.shortEnergy += (e - this.shortEnergy) * Math.min(1, safeDt * 1.4);
    this.longEnergy += (e - this.longEnergy) * Math.min(1, safeDt * 0.18);
    this.recentSnares = Math.max(0, this.recentSnares - safeDt * 0.75) + (snare ? 0.55 : 0);

    const ratio = this.shortEnergy / Math.max(0.12, this.longEnergy);
    const roundedRatio = Math.round(ratio * 1000) / 1000;
    let candidate = this.section;

    if ((ratio >= 1.32 && (beat || b > 0.42)) || (this.shortEnergy > 0.62 && b > 0.46)) {
      candidate = 'drop';
    } else if (this.recentSnares >= 1.05 || (ratio >= 1.12 && this.shortEnergy >= 0.34)) {
      candidate = 'buildup';
    } else if (this.shortEnergy < 0.28 || ratio < 0.86) {
      candidate = 'calm';
    }

    if (
      candidate !== this.section &&
      nowMs - this.lastSwitchAt >= this.switchCooldownMs
    ) {
      this.section = candidate;
      this.lastSwitchAt = nowMs;
      const prof = SECTION_PROFILES[candidate] || SECTION_PROFILES.calm;
      const idx = this.sectionCursor[candidate] % prof.presets.length;
      this.sectionCursor[candidate] += 1;
      return {
        section: this.section,
        label: prof.label,
        energyRatio: roundedRatio,
        changed: true,
        recommendedPreset: prof.presets[idx],
        recommendedCamera: prof.cameraMode,
        burstIntensity: candidate === 'drop' ? 1.75 : candidate === 'buildup' ? 1.15 : 0.75,
      };
    }

    const out = this._steadyOut;
    out.section = this.section;
    out.label = SECTION_PROFILES[this.section].label;
    out.energyRatio = roundedRatio;
    return out;
  }
}
