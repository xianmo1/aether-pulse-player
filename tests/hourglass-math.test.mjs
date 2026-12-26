import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  HOURGLASS_GEOMETRY,
  hourglassGlassRadius,
  sampleHourglassParticle,
} from '../public/js/hourglass-math.js';

describe('hourglass-math (v2.1.5) 18th particle universe Celestial Starlight Hourglass', () => {
  it('pinches symmetrically to a narrow waist at y=0 and flares smoothly toward both bulbs', () => {
    const waist = hourglassGlassRadius(0);
    const upper = hourglassGlassRadius(1.2);
    const lower = hourglassGlassRadius(-1.2);
    const rim = hourglassGlassRadius(HOURGLASS_GEOMETRY.halfHeight);
    assert.ok(Math.abs(waist - HOURGLASS_GEOMETRY.waistRadius) < 1e-6);
    assert.ok(Math.abs(upper - lower) < 1e-9, 'hourglass bulbs must be vertically symmetric');
    assert.ok(rim > upper && upper > waist * 4, `expected smooth flare (${waist} < ${upper} < ${rim})`);
  });

  it('pours the falling starlight sand stream continuously downward into the lower cone mound', () => {
    const t0 = sampleHourglassParticle('stream', 0.2, 0.5, { time: 0.0 });
    const t1 = sampleHourglassParticle('stream', 0.2, 0.5, { time: 0.4 });
    assert.ok(t1.pos[1] < t0.pos[1], 'sand stream particles should descend over time');
    assert.ok(t0.pos.every(Number.isFinite) && t1.pos.every(Number.isFinite));

    const apex = sampleHourglassParticle('pile', 0.0, 0);
    const base = sampleHourglassParticle('pile', 1.0, 0);
    assert.ok(apex.pos[1] > base.pos[1] + 0.5, 'accumulation pile apex must sit above its base');
  });
});
