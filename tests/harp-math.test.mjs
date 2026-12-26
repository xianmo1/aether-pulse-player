import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  HARP_CONFIG,
  harpArchTopY,
  sampleHarpStringPoint,
} from '../public/js/harp-math.js';

describe('harp-math (v2.1.7) 19th particle universe Celestial Standing-Wave Harp', () => {
  it('forms a concert-harp neck taller on the bass side than the treble side', () => {
    const bassTop = harpArchTopY(0);
    const midTop = harpArchTopY(0.5);
    const trebleTop = harpArchTopY(1);
    assert.ok(bassTop > midTop && midTop > trebleTop, `expected tapering arch (${bassTop} > ${midTop} > ${trebleTop})`);
  });

  it('pins string endpoints strictly stationary (v=0, v=1) while vibrating mid-span proportionally to FFT specVal', () => {
    const bottomPin = sampleHarpStringPoint(5, 0.0, { time: 1.7, specVal: 1.0 });
    const topPin = sampleHarpStringPoint(5, 1.0, { time: 1.7, specVal: 1.0 });
    assert.ok(bottomPin.displacement < 1e-9, `bottom endpoint must stay pinned, got ${bottomPin.displacement}`);
    assert.ok(topPin.displacement < 1e-9, `top endpoint must stay pinned, got ${topPin.displacement}`);

    const quietMid = sampleHarpStringPoint(5, 0.5, { time: 0.4, specVal: 0.0 });
    const loudMid = sampleHarpStringPoint(5, 0.5, { time: 0.4, specVal: 0.95 });
    assert.ok(loudMid.displacement > quietMid.displacement * 3, 'strong FFT energy must pluck wider standing wave');
    assert.equal(HARP_CONFIG.stringCount, 24);
  });
});
