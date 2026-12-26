import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildSubHarmonicCurve,
  buildMasteringSoftClipCurve,
  measureExciterHarmonics,
} from '../public/js/bass-exciter.js';

describe('bass-exciter (v2.0.7) psychoacoustic sub-harmonic exciter & soft-clipper', () => {
  it('generates bounded warm 2nd & 3rd bass harmonics anchored cleanly at zero on silence', () => {
    const curve = buildSubHarmonicCurve(2.8, 1025);
    assert.equal(curve.length, 1025);
    assert.equal(curve[512], 0, 'curve center must equal exact 0 for zero idle DC');
    for (let i = 0; i < curve.length; i++) {
      assert.ok(Number.isFinite(curve[i]) && curve[i] >= -1 && curve[i] <= 1);
    }
    const m = measureExciterHarmonics(curve, 0.65);
    assert.ok(m.peakOut <= 1.0, `peak exceeded 0 dBFS: ${m.peakOut}`);
    assert.ok(m.secondHarmonic > 0.015, `expected audible 2nd harmonic warmth, got ${m.secondHarmonic}`);
    assert.ok(m.thirdHarmonic > 0.02, `expected audible 3rd harmonic punch, got ${m.thirdHarmonic}`);
  });

  it('produces symmetric monotonic mastering soft-clipper curve preserving linear center', () => {
    const clip = buildMasteringSoftClipCurve(1.2, 513);
    assert.equal(clip[256], 0);
    assert.ok(Math.abs(clip[0] + clip[512]) < 1e-6, 'soft-clipper must be odd-symmetric');
    for (let i = 1; i < clip.length; i++) {
      assert.ok(clip[i] >= clip[i - 1], 'soft-clipper must be monotonically non-decreasing');
    }
  });
});
