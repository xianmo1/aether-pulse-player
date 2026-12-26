import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  SATURN_GEOMETRY,
  sampleSaturnRingPoint,
  sampleSaturnCorePoint,
} from '../public/js/saturn-math.js';

describe('saturn-math (v2.1.1) 16th particle universe Celestial Double-Ring Saturn', () => {
  it('maintains a clean dark Cassini Division gap between inner B-ring and outer A-ring at rest', () => {
    let innerHits = 0;
    let outerHits = 0;
    for (let i = 0; i < 400; i++) {
      const slot = i / 400;
      const sample = sampleSaturnRingPoint(slot, i * 0.37, { time: 2.0, bass: 0 });
      assert.equal(sample.inCassiniGap, false, `unexpected particle inside Cassini gap at r=${sample.radius}`);
      assert.ok(sample.pos.every(Number.isFinite));
      if (sample.isOuter) outerHits++;
      else innerHits++;
    }
    assert.ok(innerHits > 150 && outerHits > 150, `expected balanced inner/outer rings (${innerHits}/${outerHits})`);
  });

  it('sculpts an oblate gas-giant core whose equatorial radius exceeds its polar radius', () => {
    const equator = sampleSaturnCorePoint(0, 0.5, { bass: 0 });
    const pole = sampleSaturnCorePoint(0, 1.0, { bass: 0 });
    const eqDist = Math.hypot(equator[0], equator[1], equator[2]);
    const polDist = Math.hypot(pole[0], pole[1], pole[2]);
    assert.ok(eqDist > polDist * 1.08, `expected oblate planetary bulge (eq=${eqDist}, pol=${polDist})`);
    assert.ok(Math.abs(eqDist - SATURN_GEOMETRY.planetRadius) < 1e-6);
  });
});
