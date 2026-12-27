// Aether Pulse (v1.9.6) — Pomodoro Focus / Study Timer & Pure WebAudio Crystal Chime Synthesizer

export const FOCUS_PRESETS = {
  sprint15: { id: 'sprint15', label: '15/3 冲刺', focusSec: 15 * 60, breakSec: 3 * 60 },
  focus25: { id: 'focus25', label: '25/5 番茄', focusSec: 25 * 60, breakSec: 5 * 60 },
  deep45: { id: 'deep45', label: '45/10 深度', focusSec: 45 * 60, breakSec: 10 * 60 },
};

export function formatCountdownMMSS(totalSec = 0) {
  const s = Math.max(0, Math.ceil(Number(totalSec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export class FocusPomodoroTimer {
  constructor() {
    this.presetId = 'focus25';
    this.phase = 'idle'; // 'idle' | 'focus' | 'break'
    this.remainingSec = FOCUS_PRESETS.focus25.focusSec;
    this.totalPhaseSec = FOCUS_PRESETS.focus25.focusSec;
    this.completedFocusCycles = 0;
  }

  start(presetId = 'focus25') {
    const p = FOCUS_PRESETS[presetId] || FOCUS_PRESETS.focus25;
    this.presetId = p.id;
    this.phase = 'focus';
    this.remainingSec = p.focusSec;
    this.totalPhaseSec = p.focusSec;
    return this.snapshot();
  }

  stop() {
    const p = FOCUS_PRESETS[this.presetId] || FOCUS_PRESETS.focus25;
    this.phase = 'idle';
    this.remainingSec = p.focusSec;
    this.totalPhaseSec = p.focusSec;
    return this.snapshot();
  }

  tick(deltaSec = 1) {
    if (this.phase === 'idle') return { ...this.snapshot(), transitioned: false };
    const dt = Math.max(0, Number(deltaSec) || 0);
    this.remainingSec = Math.max(0, this.remainingSec - dt);
    let transitioned = false;
    let event = null;

    if (this.remainingSec <= 0) {
      const p = FOCUS_PRESETS[this.presetId] || FOCUS_PRESETS.focus25;
      transitioned = true;
      if (this.phase === 'focus') {
        this.completedFocusCycles += 1;
        this.phase = 'break';
        this.remainingSec = p.breakSec;
        this.totalPhaseSec = p.breakSec;
        event = 'focus_complete';
      } else {
        this.phase = 'focus';
        this.remainingSec = p.focusSec;
        this.totalPhaseSec = p.focusSec;
        event = 'break_complete';
      }
    }

    return { ...this.snapshot(), transitioned, event };
  }

  snapshot() {
    const progress =
      this.totalPhaseSec > 0 ? Math.max(0, Math.min(1, 1 - this.remainingSec / this.totalPhaseSec)) : 0;
    return {
      presetId: this.presetId,
      phase: this.phase,
      remainingSec: this.remainingSec,
      formatted: formatCountdownMMSS(this.remainingSec),
      progress: Number(progress.toFixed(4)),
      completedFocusCycles: this.completedFocusCycles,
    };
  }
}

/**
 * Pure WebAudio luminous liquid-glass triad chime (zero audio files).
 */
export function playFocusCrystalChime(audioCtx, destination, kind = 'focus_complete') {
  if (!audioCtx || !destination) return;
  const now = audioCtx.currentTime + 0.02;
  const notes = kind === 'focus_complete' ? [523.25, 659.25, 783.99, 1046.5] : [659.25, 587.33, 523.25];
  notes.forEach((freq, idx) => {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + idx * 0.14);
    g.gain.setValueAtTime(0.0001, now + idx * 0.14);
    g.gain.linearRampToValueAtTime(0.14, now + idx * 0.14 + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 1.15);
    osc.connect(g);
    g.connect(destination);
    osc.onended = () => {
      try { osc.disconnect(); } catch {}
      try { g.disconnect(); } catch {}
    };
    osc.start(now + idx * 0.14);
    osc.stop(now + idx * 0.14 + 1.2);
  });
}
