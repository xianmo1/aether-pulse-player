import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  computeBpmCompatibility,
  equalPowerCrossfadeGains,
  computeSmartCrossfadePlan,
} from '../public/js/dj-transition.js';

describe('dj-transition (v2.2.1) BPM-aware equal-power crossfade planner', () => {
  it('recognizes direct BPM matches and half/double-time harmonic matches accurately', () => {
    const direct = computeBpmCompatibility(126, 128);
    assert.ok(direct.score > 0.9 && direct.matchType === 'direct');

    const doubleTime = computeBpmCompatibility(140, 70);
    assert.equal(doubleTime.matchType, 'double_time');
    assert.equal(doubleTime.score, 1);

    const clash = computeBpmCompatibility(92, 128);
    assert.ok(clash.score < 0.25);
  });

  it('preserves exact constant-power gain sum (outGain^2 + inGain^2 === 1) across the entire fade', () => {
    for (const t of [0, 0.2, 0.5, 0.8, 1]) {
      const { outGain, inGain } = equalPowerCrossfadeGains(t);
      const power = outGain * outGain + inGain * inGain;
      assert.ok(Math.abs(power - 1.0) < 1e-5, `power dip at t=${t}: ${power}`);
    }
  });

  it('extends blend duration for harmonized BPMs and caps safely on short tracks', () => {
    const lush = computeSmartCrossfadePlan({ currentBpm: 124, nextBpm: 126, baseFadeSec: 3.0, trackDurationSec: 210 });
    const tight = computeSmartCrossfadePlan({ currentBpm: 88, nextBpm: 128, baseFadeSec: 3.0, trackDurationSec: 210 });
    assert.ok(lush.fadeSec > tight.fadeSec * 1.8, `expected lush ${lush.fadeSec}s > tight ${tight.fadeSec}s`);

    const shortTrack = computeSmartCrossfadePlan({ currentBpm: 124, nextBpm: 124, baseFadeSec: 5.0, trackDurationSec: 12 });
    assert.ok(shortTrack.fadeSec <= 12 * 0.22 + 0.01, `short track fade ${shortTrack.fadeSec}s too long`);
  });
});
