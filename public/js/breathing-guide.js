// Aether Pulse (v2.1.2) — Mindful Breathing Coach & Particle Expansion Synchronizer
// Drives serene inhale / hold / exhale / rest cycles synced with 89K+ WebGL2 nebula expansion.

export const BREATHING_PRESETS = {
  box4444: {
    id: 'box4444',
    label: '方块 4-4-4-4',
    desc: '专注降压方块呼吸',
    phases: [
      { key: 'inhale', label: '缓慢吸气 · 展开星云', durSec: 4 },
      { key: 'hold_in', label: '轻柔屏息 · 凝滞微光', durSec: 4 },
      { key: 'exhale', label: '缓缓呼气 · 沉静归海', durSec: 4 },
      { key: 'hold_out', label: '短暂留白 · 放空思绪', durSec: 4 },
    ],
  },
  relax478: {
    id: 'relax478',
    label: '助眠 4-7-8',
    desc: '晚间深眠副交感呼吸',
    phases: [
      { key: 'inhale', label: '鼻腔深吸 · 汇聚星光', durSec: 4 },
      { key: 'hold_in', label: '安静屏息 · 感受暖流', durSec: 7 },
      { key: 'exhale', label: '悠长呼气 · 释出疲惫', durSec: 8 },
    ],
  },
  coherent55: {
    id: 'coherent55',
    label: '共振 5.5s',
    desc: '心率变异性平衡呼吸',
    phases: [
      { key: 'inhale', label: '平稳吸气 · 与星海同频', durSec: 5.5 },
      { key: 'exhale', label: '平稳呼气 · 舒展身心', durSec: 5.5 },
    ],
  },
};

/**
 * Evaluate breathing phase, smooth raised-cosine lung expansion [0..1], and remaining countdown at elapsedSec.
 */
export function evaluateBreathingState(presetId, elapsedSec = 0) {
  const preset = BREATHING_PRESETS[presetId] || BREATHING_PRESETS.box4444;
  const totalCycle = preset.phases.reduce((sum, p) => sum + p.durSec, 0);
  const safeElapsed = Math.max(0, Number(elapsedSec) || 0);
  const completedCycles = Math.floor(safeElapsed / totalCycle);
  let cursor = safeElapsed % totalCycle;

  for (const ph of preset.phases) {
    if (cursor < ph.durSec) {
      const progress = Math.max(0, Math.min(1, cursor / ph.durSec));
      const smooth = 0.5 - 0.5 * Math.cos(progress * Math.PI);
      let expansion = 0;
      if (ph.key === 'inhale') expansion = smooth;
      else if (ph.key === 'hold_in') expansion = 1;
      else if (ph.key === 'exhale') expansion = 1 - smooth;
      else expansion = 0;

      return {
        presetId: preset.id,
        phase: ph.key,
        label: ph.label,
        progress: Number(progress.toFixed(4)),
        expansion: Number(expansion.toFixed(4)),
        remainingSec: Math.max(0.1, Number((ph.durSec - cursor).toFixed(1))),
        completedCycles,
      };
    }
    cursor -= ph.durSec;
  }

  return {
    presetId: preset.id,
    phase: preset.phases[0].key,
    label: preset.phases[0].label,
    progress: 0,
    expansion: 0,
    remainingSec: preset.phases[0].durSec,
    completedCycles,
  };
}

export class BreathingCoachController {
  constructor() {
    this.active = false;
    this.presetId = 'box4444';
    this.elapsedSec = 0;
  }

  start(presetId = 'box4444') {
    this.presetId = BREATHING_PRESETS[presetId] ? presetId : 'box4444';
    this.elapsedSec = 0;
    this.active = true;
    return evaluateBreathingState(this.presetId, 0);
  }

  stop() {
    this.active = false;
    this.elapsedSec = 0;
  }

  tick(dtSec) {
    if (!this.active) return null;
    this.elapsedSec += Math.min(0.1, Math.max(0, Number(dtSec) || 0));
    return evaluateBreathingState(this.presetId, this.elapsedSec);
  }
}
