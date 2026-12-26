import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  JELLYFISH_TENTACLE_COUNT,
  sampleJellyfishBellPoint,
  sampleJellyfishTentaclePoint,
} from '../public/js/jellyfish-math.js';

describe('jellyfish-math (v1.9.8) 12th particle universe bioluminescent space jellyfish', () => {
  it('sculpts a ribbed hemispherical bell canopy whose apex sits above its outer rim', () => {
    const apex = sampleJellyfishBellPoint(0.02, 0, 0.5, 0.4);
    const rim = sampleJellyfishBellPoint(0.98, 0, 0.5, 0.4);
    assert.ok(apex[1] > rim[1] + 0.5, 'jellyfish apex must sit well above rim');
    assert.ok(Math.hypot(rim[0], rim[2]) > Math.hypot(apex[0], apex[2]) * 5, 'rim radius must exceed apex');
  });

  it('streams 16 trailing tentacles continuously downward with finite audio-reactive sway', () => {
    assert.equal(JELLYFISH_TENTACLE_COUNT, 16);
    for (let i = 0; i < JELLYFISH_TENTACLE_COUNT; i++) {
      const top = sampleJellyfishTentaclePoint(i, 0.05, 1.2, 0.5);
      const tip = sampleJellyfishTentaclePoint(i, 0.98, 1.2, 0.5);
      assert.ok(top[1] > tip[1] + 1.8, `tentacle ${i} must trail downward`);
      for (const c of [...top, ...tip]) {
        assert.ok(Number.isFinite(c) && Math.abs(c) < 5);
      }
    }
  });
});
