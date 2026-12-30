// Adaptive Real-Time Particle & GPU Performance Governor (v2.2.7)
// Monitors sustained frame-rate samples in `auto` tier and smoothly downshifts
// (ultra -> balanced -> eco -> battery_guard) during GPU pressure, then gently recovers
// with hysteresis when frame headroom returns — eliminating stuttering and thermal throttling.

export const PERF_TIER_PROFILES = Object.freeze({
  ultra: Object.freeze({
    id: 'ultra',
    rank: 0,
    maxDpr: 2.0,
    mobileFastNebula: false,
    particleCap: 105000,
    defaultDensity: 0.85,
    glassBlurCapPx: 22,
    defaultGlassBlurPx: 18,
    fluidTrails: true,
    targetFps: 60,
    label: '奇观',
  }),
  balanced: Object.freeze({
    id: 'balanced',
    rank: 1,
    maxDpr: 1.5,
    mobileFastNebula: true,
    particleCap: 54000,
    defaultDensity: 0.72,
    glassBlurCapPx: 16,
    defaultGlassBlurPx: 14,
    fluidTrails: false,
    targetFps: 60,
    label: '均衡',
  }),
  eco: Object.freeze({
    id: 'eco',
    rank: 2,
    maxDpr: 1.2,
    mobileFastNebula: true,
    particleCap: 28000,
    defaultDensity: 0.50,
    glassBlurCapPx: 10,
    defaultGlassBlurPx: 10,
    fluidTrails: false,
    targetFps: 30,
    label: '省电',
  }),
  battery_guard: Object.freeze({
    id: 'battery_guard',
    rank: 3,
    maxDpr: 1.0,
    mobileFastNebula: true,
    particleCap: 14000,
    defaultDensity: 0.36,
    glassBlurCapPx: 0,
    defaultGlassBlurPx: 0,
    fluidTrails: false,
    targetFps: 30,
    label: '极限稳帧',
  }),
});

export const TIER_ORDER = ['ultra', 'balanced', 'eco', 'battery_guard'];

export function resolveInitialAutoTier({
  prefersReducedMotion = false,
  isLowGpuRecovery = false,
  isSoftwareRenderer = false,
  isMobileOrHarmony = false,
  viewportWidth = 1440,
  hardwareConcurrency = 8,
  deviceMemoryGb = 8,
} = {}) {
  if (prefersReducedMotion || isLowGpuRecovery || isSoftwareRenderer) return 'eco';
  if (deviceMemoryGb > 0 && deviceMemoryGb <= 2) return 'battery_guard';
  if (isMobileOrHarmony || viewportWidth <= 940 || (hardwareConcurrency > 0 && hardwareConcurrency <= 4)) {
    return 'balanced';
  }
  return 'ultra';
}

export class AdaptivePerfGovernor {
  constructor({
    initialTier = 'ultra',
    ceilingTier = 'ultra',
    downshiftFps = 36,
    upshiftFps = 55,
    downshiftStreakNeeded = 3,
    upshiftStreakNeeded = 8,
    cooldownMs = 5000,
  } = {}) {
    this.ceilingRank = Math.max(0, TIER_ORDER.indexOf(ceilingTier));
    const initRank = TIER_ORDER.indexOf(initialTier);
    this.currentRank = Math.max(this.ceilingRank, initRank >= 0 ? initRank : 0);
    this.downshiftFps = downshiftFps;
    this.upshiftFps = upshiftFps;
    this.downshiftStreakNeeded = downshiftStreakNeeded;
    this.upshiftStreakNeeded = upshiftStreakNeeded;
    this.cooldownMs = cooldownMs;
    this.lowStreak = 0;
    this.highStreak = 0;
    this.emaFps = 60;
    this.lastChangeAt = -Infinity;
    this.enabled = true;
    this.downshiftCount = 0;
    this.upshiftCount = 0;
  }

  get tier() {
    return TIER_ORDER[this.currentRank] || 'balanced';
  }

  get profile() {
    return PERF_TIER_PROFILES[this.tier] || PERF_TIER_PROFILES.balanced;
  }

  reset({ initialTier = 'ultra', ceilingTier = initialTier, enabled = true } = {}) {
    this.ceilingRank = Math.max(0, TIER_ORDER.indexOf(ceilingTier));
    const initRank = TIER_ORDER.indexOf(initialTier);
    this.currentRank = Math.max(this.ceilingRank, initRank >= 0 ? initRank : this.ceilingRank);
    this.lowStreak = 0;
    this.highStreak = 0;
    this.emaFps = 60;
    this.lastChangeAt = -Infinity;
    this.enabled = Boolean(enabled);
  }

  /**
   * Feed a measured FPS sample (e.g. every 500ms).
   * Returns { changed, direction, tier, profile, emaFps }.
   */
  sample(fps, nowMs = Date.now(), { throttledMode = false } = {}) {
    if (throttledMode) {
      // Clear partial streaks when background/screensaver throttling is active so waking never triggers a false downshift
      this.lowStreak = 0;
      this.highStreak = 0;
    }
    if (!this.enabled || throttledMode || !Number.isFinite(fps) || fps <= 0) {
      return {
        changed: false,
        direction: 'hold',
        tier: this.tier,
        profile: this.profile,
        emaFps: Math.round(this.emaFps),
      };
    }

    const clamped = Math.min(144, Math.max(1, fps));
    this.emaFps = this.emaFps * 0.6 + clamped * 0.4;

    if (nowMs - this.lastChangeAt < this.cooldownMs) {
      return {
        changed: false,
        direction: 'cooldown',
        tier: this.tier,
        profile: this.profile,
        emaFps: Math.round(this.emaFps),
      };
    }

    if (clamped < this.downshiftFps) {
      this.lowStreak += 1;
      this.highStreak = 0;
      if (this.lowStreak >= this.downshiftStreakNeeded && this.currentRank < TIER_ORDER.length - 1) {
        this.currentRank += 1;
        this.lowStreak = 0;
        this.lastChangeAt = nowMs;
        this.downshiftCount += 1;
        return {
          changed: true,
          direction: 'downshift',
          tier: this.tier,
          profile: this.profile,
          emaFps: Math.round(this.emaFps),
        };
      }
    } else if (clamped >= this.upshiftFps && this.emaFps >= this.upshiftFps - 2) {
      this.highStreak += 1;
      this.lowStreak = 0;
      if (this.highStreak >= this.upshiftStreakNeeded && this.currentRank > this.ceilingRank) {
        this.currentRank -= 1;
        this.highStreak = 0;
        this.lastChangeAt = nowMs;
        this.upshiftCount += 1;
        return {
          changed: true,
          direction: 'upshift',
          tier: this.tier,
          profile: this.profile,
          emaFps: Math.round(this.emaFps),
        };
      }
    } else {
      // Neutral comfortable band: softly decay streaks without flapping
      this.lowStreak = Math.max(0, this.lowStreak - 1);
      this.highStreak = Math.max(0, this.highStreak - 1);
    }

    return {
      changed: false,
      direction: 'hold',
      tier: this.tier,
      profile: this.profile,
      emaFps: Math.round(this.emaFps),
    };
  }
}
