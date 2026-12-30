import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PERF_TIER_PROFILES,
  resolveInitialAutoTier,
  AdaptivePerfGovernor,
} from '../public/js/perf-governor.js';

describe('perf-governor (v2.2.7) dynamic FPS auto-downgrade & hysteresis recovery', () => {
  it('selects sensible initial auto tiers based on device memory, reduced motion & viewport', () => {
    assert.equal(resolveInitialAutoTier({ prefersReducedMotion: true }), 'eco');
    assert.equal(resolveInitialAutoTier({ isLowGpuRecovery: true }), 'eco');
    assert.equal(resolveInitialAutoTier({ deviceMemoryGb: 2 }), 'battery_guard');
    assert.equal(resolveInitialAutoTier({ isMobileOrHarmony: true }), 'balanced');
    assert.equal(resolveInitialAutoTier({ viewportWidth: 1920, hardwareConcurrency: 12, deviceMemoryGb: 16 }), 'ultra');
    assert.equal(resolveInitialAutoTier({ isSoftwareRenderer: true }), 'eco');
    assert.ok(PERF_TIER_PROFILES.ultra.glassBlurCapPx > PERF_TIER_PROFILES.balanced.glassBlurCapPx);
    assert.ok(PERF_TIER_PROFILES.balanced.glassBlurCapPx > PERF_TIER_PROFILES.eco.glassBlurCapPx);
    assert.equal(PERF_TIER_PROFILES.battery_guard.glassBlurCapPx, 0);
    assert.equal(PERF_TIER_PROFILES.battery_guard.fluidTrails, false);
  });

  it('downshifts smoothly through balanced -> eco -> battery_guard under sustained low FPS and respects cooldown', () => {
    const gov = new AdaptivePerfGovernor({
      initialTier: 'ultra',
      ceilingTier: 'ultra',
      downshiftFps: 36,
      downshiftStreakNeeded: 3,
      cooldownMs: 4000,
    });

    // Two brief dips must NOT trigger premature flapping
    assert.equal(gov.sample(28, 1000).changed, false);
    assert.equal(gov.sample(27, 1500).changed, false);
    // 3rd sustained low sample triggers downshift ultra -> balanced
    const r1 = gov.sample(26, 2000);
    assert.equal(r1.changed, true);
    assert.equal(r1.direction, 'downshift');
    assert.equal(r1.tier, 'balanced');
    assert.equal(r1.profile.particleCap, PERF_TIER_PROFILES.balanced.particleCap);

    // Cooldown prevents immediate double-drop
    assert.equal(gov.sample(20, 3000).direction, 'cooldown');

    // After cooldown expires, sustained low FPS drops balanced -> eco
    gov.sample(25, 6500);
    gov.sample(24, 7000);
    const r2 = gov.sample(22, 7500);
    assert.equal(r2.changed, true);
    assert.equal(r2.tier, 'eco');
  });

  it('recovers gently upward with hysteresis when FPS stays high without exceeding ceilingTier', () => {
    const gov = new AdaptivePerfGovernor({
      initialTier: 'eco',
      ceilingTier: 'balanced',
      upshiftFps: 55,
      upshiftStreakNeeded: 4,
      cooldownMs: 3000,
    });

    let last = null;
    for (let i = 0; i < 6; i++) {
      last = gov.sample(60, 10000 + i * 500);
      if (last.changed) break;
    }
    assert.equal(last.changed, true);
    assert.equal(last.direction, 'upshift');
    assert.equal(last.tier, 'balanced');

    // Never climbs above ceilingTier ('balanced') even at 120 FPS
    for (let i = 0; i < 10; i++) {
      const res = gov.sample(120, 20000 + i * 500);
      assert.equal(res.changed, false);
      assert.equal(res.tier, 'balanced');
    }

    // Skips sampling during wallpaper/throttled mode or when manually disabled
    gov.reset({ initialTier: 'ultra', enabled: false });
    assert.equal(gov.sample(10, 40000).changed, false);
    gov.reset({ initialTier: 'ultra', enabled: true });
    assert.equal(gov.sample(15, 45000, { throttledMode: true }).changed, false);
  });
});
