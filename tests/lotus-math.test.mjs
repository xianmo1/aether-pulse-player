import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { LOTUS_TIERS, sampleLotusPetalPoint } from '../public/js/lotus-math.js';

describe('lotus-math (v2.0.4) 13th particle universe blooming celestial lotus mandala', () => {
  it('defines 3 concentric petal tiers (8 / 12 / 16) with increasing radial spans', () => {
    assert.equal(LOTUS_TIERS.length, 3);
    assert.deepEqual(LOTUS_TIERS.map((t) => t.petals), [8, 12, 16]);
    assert.ok(LOTUS_TIERS[0].radius < LOTUS_TIERS[1].radius && LOTUS_TIERS[1].radius < LOTUS_TIERS[2].radius);
  });

  it('physically blooms petals wider radially when bass increases while remaining bounded and finite', () => {
    const closedTip = sampleLotusPetalPoint({ tierIndex: 0, petalIndex: 0, u: 0.95, v: 0.5, bass: 0, timeSec: 0 });
    const bloomedTip = sampleLotusPetalPoint({ tierIndex: 0, petalIndex: 0, u: 0.95, v: 0.5, bass: 0.9, timeSec: 0 });

    const rClosed = Math.hypot(closedTip[0], closedTip[2]);
    const rBloomed = Math.hypot(bloomedTip[0], bloomedTip[2]);
    assert.ok(rBloomed > rClosed * 1.4, `expected bass to bloom petal outward (${rClosed} -> ${rBloomed})`);
    for (const c of [...closedTip, ...bloomedTip]) {
      assert.ok(Number.isFinite(c) && Math.abs(c) < 5);
    }
  });
});
