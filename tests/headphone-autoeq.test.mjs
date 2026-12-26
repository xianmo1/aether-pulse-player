import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  HEADPHONE_AUTOEQ_PROFILES,
  resolveAutoEqProfile,
  blendAutoEqWithUserEq,
} from '../public/js/headphone-autoeq.js';

describe('headphone-autoeq (v2.2.4) Harman-target headphone & speaker compensation profiles', () => {
  it('provides 5 bounded 5-band compensation curves tailored to common listening hardware', () => {
    const ids = Object.keys(HEADPHONE_AUTOEQ_PROFILES);
    assert.ok(ids.length >= 6);
    for (const id of ids) {
      const p = HEADPHONE_AUTOEQ_PROFILES[id];
      assert.equal(p.gains.length, 5);
      for (const g of p.gains) {
        assert.ok(Number.isFinite(g) && g >= -6 && g <= 6, `${id} gain ${g} out of sane compensation range`);
      }
    }
    // Sony XM5 compensation specifically tames 230Hz warmth & lifts 3.6kHz presence
    assert.ok(HEADPHONE_AUTOEQ_PROFILES.sony_xm5.gains[1] < -2);
    assert.ok(HEADPHONE_AUTOEQ_PROFILES.sony_xm5.gains[3] > 1.5);
  });

  it('blends AutoEQ cleanly with user EQ gains while clamping strictly within [-12, +12] dB', () => {
    const blended = blendAutoEqWithUserEq([10, 0, 0, 11, 0], 'hd600', 1.0);
    assert.equal(blended[0], 12, 'must clamp upper bound at +12 dB');
    assert.equal(blended[1], 1);
    assert.equal(blended[3], 11.5);

    const half = blendAutoEqWithUserEq([0, 0, 0, 0, 0], 'hd600', 0.5);
    assert.equal(half[0], 2.0);
  });

  it('falls back safely to flat zero compensation for unknown hardware profile IDs', () => {
    const unk = resolveAutoEqProfile('nonexistent_cans');
    assert.equal(unk.id, 'off');
    assert.deepEqual(unk.gains, [0, 0, 0, 0, 0]);
  });
});
