import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  BINAURAL_MODES,
  computeBinauralFrequencies,
} from '../public/js/binaural-beats.js';

describe('binaural-beats (v2.1.3) zero-asset stereo brainwave beat synthesizer', () => {
  it('computes exact symmetric left/right ear frequencies whose difference equals target brainwave Hz', () => {
    for (const id of ['alpha', 'theta', 'delta', 'gamma']) {
      const spec = computeBinauralFrequencies(id);
      const cfg = BINAURAL_MODES[id];
      assert.equal(spec.mode, id);
      assert.ok(Math.abs((spec.rightHz - spec.leftHz) - cfg.beatHz) < 1e-6, `${id} delta mismatch`);
      assert.ok(Math.abs(((spec.leftHz + spec.rightHz) * 0.5) - cfg.carrierHz) < 1e-6, `${id} center mismatch`);
      assert.ok(spec.gain > 0 && spec.gain <= 0.08, `${id} gain should stay subtle and gentle`);
    }
  });

  it('returns silent zeroed output cleanly for off and unknown modes', () => {
    const off = computeBinauralFrequencies('off');
    assert.equal(off.mode, 'off');
    assert.equal(off.leftHz, 0);
    assert.equal(off.rightHz, 0);
    assert.equal(off.gain, 0);

    const unk = computeBinauralFrequencies('nonexistent');
    assert.equal(unk.mode, 'off');
    assert.equal(unk.gain, 0);
  });
});
