import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  AMBIENT_CHANNELS,
  generatePinkNoiseSamples,
  generateBrownNoiseSamples,
  generateVinylCrackleSamples,
} from '../public/js/ambient-mixer.js';

describe('ambient-mixer (v1.9.5) zero-asset procedural soundscape synthesis', () => {
  it('synthesizes bounded, finite pink & brown noise buffers with realistic spectral tilt', () => {
    const pink = generatePinkNoiseSamples(8192, 123);
    const brown = generateBrownNoiseSamples(8192, 456);
    assert.equal(pink.length, 8192);
    assert.equal(brown.length, 8192);

    let pinkDiff = 0;
    let brownDiff = 0;
    for (let i = 1; i < 8192; i++) {
      assert.ok(Number.isFinite(pink[i]) && Math.abs(pink[i]) <= 0.75);
      assert.ok(Number.isFinite(brown[i]) && Math.abs(brown[i]) <= 0.78);
      pinkDiff += Math.abs(pink[i] - pink[i - 1]);
      brownDiff += Math.abs(brown[i] - brown[i - 1]);
    }
    // Brown noise (-6 dB/oct) must be smoother sample-to-sample than pink noise (-3 dB/oct)
    assert.ok(brownDiff < pinkDiff * 0.5, 'brown noise should be significantly smoother than pink noise');
  });

  it('synthesizes vinyl crackle with sparse high-amplitude pops over a quiet noise floor', () => {
    const vinyl = generateVinylCrackleSamples(16384, 789, 0.002);
    let pops = 0;
    let sumSq = 0;
    for (let i = 0; i < vinyl.length; i++) {
      const a = Math.abs(vinyl[i]);
      assert.ok(Number.isFinite(vinyl[i]) && a <= 0.91);
      if (a > 0.25) pops++;
      sumSq += vinyl[i] * vinyl[i];
    }
    const rms = Math.sqrt(sumSq / vinyl.length);
    assert.ok(pops >= 5 && pops < 500, `expected sparse crackle pops, got ${pops}`);
    assert.ok(rms < 0.15, `expected quiet warm vinyl bed RMS, got ${rms}`);
    assert.equal(Object.keys(AMBIENT_CHANNELS).length, 4);
  });
});
