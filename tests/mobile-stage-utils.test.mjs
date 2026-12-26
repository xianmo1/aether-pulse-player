import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  resolveParticleBudget,
  MobileFpsGovernor,
  computeGyroGravityFlow,
} from '../website/mobile-stage-utils.js';

describe('mobile-stage-utils (v2.0.6) adaptive mobile particle tiering & gyroscope flow', () => {
  it('selects proper particle tier across desktop, flagship/balanced/eco mobile, and reduced-motion', () => {
    const desktop = resolveParticleBudget({ width: 1440, height: 900, cores: 8, deviceMemory: 16 });
    assert.equal(desktop.tier, 'ultra');
    assert.equal(desktop.particleCount, 89000);
    assert.equal(desktop.fluidTrails, true);

    const phone375Eco = resolveParticleBudget({ width: 375, height: 812, cores: 4, deviceMemory: 3, coarsePointer: true });
    assert.equal(phone375Eco.tier, 'mobile_eco');
    assert.equal(phone375Eco.particleCount, 12000);
    assert.equal(phone375Eco.fluidTrails, false);

    const phone390Bal = resolveParticleBudget({ width: 390, height: 844, cores: 4, deviceMemory: 4, coarsePointer: true });
    assert.equal(phone390Bal.tier, 'mobile_balanced');
    assert.equal(phone390Bal.particleCount, 18000);

    const phone430High = resolveParticleBudget({ width: 430, height: 932, cores: 8, deviceMemory: 8, dpr: 3, coarsePointer: true });
    assert.equal(phone430High.tier, 'mobile_high');
    assert.equal(phone430High.particleCount, 28000);

    const ecoMotion = resolveParticleBudget({ width: 1440, height: 900, reducedMotion: true });
    assert.equal(ecoMotion.tier, 'reduced_motion');
    assert.equal(ecoMotion.particleCount, 12000);
  });

  it('auto-downshifts active particle draw count when sustained mobile FPS drops below threshold', () => {
    const gov = new MobileFpsGovernor({ initialCount: 18000, minCount: 8000, lowFpsThreshold: 34, sampleWindowSec: 1.0 });
    // Simulate 60fps for 1.1s -> should NOT downshift
    for (let i = 0; i < 66; i++) gov.recordFrame(1 / 60);
    assert.equal(gov.activeCount, 18000);
    assert.equal(gov.downshifts, 0);

    // Simulate sluggish 22fps for 1.1s -> MUST smoothly downshift
    let triggered = false;
    for (let i = 0; i < 25; i++) {
      const res = gov.recordFrame(1 / 22);
      if (res.changed) triggered = true;
    }
    assert.equal(triggered, true);
    assert.ok(gov.activeCount < 18000 && gov.activeCount >= 8000, `expected downshifted count, got ${gov.activeCount}`);
  });

  it('maps gyroscope beta/gamma angles into smooth deadzoned gravity flow and handles landscape rotation', () => {
    // Inside deadzone -> exact zero drift
    const still = computeGyroGravityFlow({ beta: 46, gamma: 1.5, neutralBeta: 45, neutralGamma: 0 });
    assert.equal(still.gx, 0);
    assert.equal(still.gy, 0);
    assert.equal(still.pointerX, 0.5);

    // Strong right & forward tilt -> bounded within [-1, 1]
    const tilted = computeGyroGravityFlow({ beta: 85, gamma: 40, neutralBeta: 45, neutralGamma: 0 });
    assert.ok(tilted.gx > 0.8 && tilted.gx <= 1);
    assert.ok(tilted.gy > 0.8 && tilted.gy <= 1);
    assert.ok(tilted.pointerX > 0.78 && tilted.pointerX <= 0.92);

    // 90-deg landscape remap swaps axes cleanly
    const land = computeGyroGravityFlow({ beta: 65, gamma: 0, neutralBeta: 45, neutralGamma: 0, orientationAngle: 90 });
    assert.ok(land.gx > 0.4, `expected positive gx on 90-deg landscape tilt, got ${land.gx}`);
    assert.equal(land.gy, 0);
  });
});
