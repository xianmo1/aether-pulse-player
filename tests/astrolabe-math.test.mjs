import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  ASTROLABE_RINGS,
  sampleAstrolabeRingPoint,
} from '../public/js/astrolabe-math.js';

describe('astrolabe-math (v2.2.0) 20th particle universe Celestial Astrolabe Armillary Sphere', () => {
  it('defines 4 strictly nested concentric astronomical gimbal rings', () => {
    assert.equal(ASTROLABE_RINGS.length, 4);
    for (let i = 1; i < ASTROLABE_RINGS.length; i++) {
      assert.ok(ASTROLABE_RINGS[i].radius > ASTROLABE_RINGS[i - 1].radius + 0.3);
    }
  });

  it('preserves exact Euclidean spherical shell radius under arbitrary 3D gimbal rotation', () => {
    for (let rIdx = 0; rIdx < ASTROLABE_RINGS.length; rIdx++) {
      const sample = sampleAstrolabeRingPoint(rIdx, 1.23, { time: 4.5, bass: 0, bandThickness: 0, elevRand: 0.5 });
      const dist = Math.hypot(sample.pos[0], sample.pos[1], sample.pos[2]);
      assert.ok(Math.abs(dist - ASTROLABE_RINGS[rIdx].radius) < 1e-6, `ring ${rIdx} rotation distorted radius`);
    }
  });

  it('expands gimbaled rings radially under bass impulses while remaining finite', () => {
    const rest = sampleAstrolabeRingPoint(2, 0.7, { time: 1.0, bass: 0, bandThickness: 0 });
    const kick = sampleAstrolabeRingPoint(2, 0.7, { time: 1.0, bass: 0.9, bandThickness: 0 });
    const dRest = Math.hypot(...rest.pos);
    const dKick = Math.hypot(...kick.pos);
    assert.ok(dKick > dRest * 1.07 && kick.pos.every(Number.isFinite));
  });
});
