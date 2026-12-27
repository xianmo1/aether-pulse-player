// Audiophile Smart Trailing-Silence Trimmer (v2.4.2)
// Detects dead digital silence tails at the end of live/album tracks (last <= 18s after >= 75% played)
// and smoothly triggers next-track transition without ever cutting quiet mid-song passages.

export function linearRmsToDbfs(rms) {
  const raw = Number(rms);
  const v = Number.isFinite(raw) ? Math.max(0, raw) : 0;
  if (v <= 1e-6) return -120;
  return Math.round(20 * Math.log10(Math.min(1, v)) * 100) / 100;
}

export class TrailingSilenceTrimmer {
  constructor({
    thresholdDbfs = -50,
    minTrackDurationSec = 45,
    armProgressRatio = 0.75,
    maxTailWindowSec = 18,
    minRemainingSec = 1.5,
    sustainSec = 1.8,
  } = {}) {
    this.thresholdDbfs = thresholdDbfs;
    this.minTrackDurationSec = minTrackDurationSec;
    this.armProgressRatio = armProgressRatio;
    this.maxTailWindowSec = maxTailWindowSec;
    this.minRemainingSec = minRemainingSec;
    this.sustainSec = sustainSec;
    this.enabled = false;
    this.silentAccumSec = 0;
    this.triggeredForTrackUid = '';
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
    if (!this.enabled) this.reset();
  }

  reset() {
    this.silentAccumSec = 0;
    this.triggeredForTrackUid = '';
  }

  /**
   * Feed per-frame playback telemetry. Returns true once when trailing silence qualifies for clean skip.
   */
  update({
    dt = 0.016,
    currentTime = 0,
    duration = 0,
    rmsEnergy = 0,
    trackUid = '',
    isPlaying = true,
  } = {}) {
    if (!this.enabled || !isPlaying) {
      this.silentAccumSec = 0;
      return false;
    }
    if (trackUid && trackUid === this.triggeredForTrackUid) return false;
    if (!Number.isFinite(duration) || duration < this.minTrackDurationSec) {
      this.silentAccumSec = 0;
      return false;
    }
    if (!Number.isFinite(currentTime) || currentTime < 0) {
      this.silentAccumSec = 0;
      return false;
    }

    const remaining = duration - currentTime;
    const progress = currentTime / duration;
    if (progress < this.armProgressRatio || remaining > this.maxTailWindowSec || remaining < this.minRemainingSec) {
      this.silentAccumSec = 0;
      return false;
    }

    const db = linearRmsToDbfs(rmsEnergy);
    if (db <= this.thresholdDbfs) {
      this.silentAccumSec += Math.max(0, Math.min(0.25, Number(dt) || 0));
      if (this.silentAccumSec >= this.sustainSec) {
        this.triggeredForTrackUid = trackUid || `t_${Math.round(duration)}`;
        this.silentAccumSec = 0;
        return true;
      }
    } else {
      this.silentAccumSec = 0;
    }
    return false;
  }
}
