import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  parseReplayGainDb,
  parseReplayGainPeak,
  computeReplayGainLinear,
} from '../public/js/replaygain.js';

describe('replaygain (v2.2.5) audiophile ReplayGain tag parser & peak-safe normalizer', () => {
  it('parses standard ReplayGain dB & linear peak strings accurately and rejects malformed values', () => {
    assert.equal(parseReplayGainDb('-6.02 dB'), -6.02);
    assert.equal(parseReplayGainDb('+3.5db'), 3.5);
    assert.equal(parseReplayGainDb('not-a-gain'), null);
    assert.equal(parseReplayGainPeak('0.988123'), 0.988123);
    assert.equal(parseReplayGainPeak('-0.5'), null);
  });

  it('attenuates loud masters accurately and enforces ceiling protection against inter-sample clipping', () => {
    const quiet = computeReplayGainLinear({ trackGainDb: -6.02, trackPeak: 0.98 });
    assert.equal(quiet.applied, true);
    assert.equal(quiet.peakLimited, false);
    assert.ok(Math.abs(quiet.linearGain - 0.5) < 0.01);

    // Boosted track whose peak would exceed 1.0 -> must engage peak limiter cleanly!
    const boosted = computeReplayGainLinear({ trackGainDb: 6.0, trackPeak: 0.9, preventClipping: true });
    assert.equal(boosted.peakLimited, true);
    assert.ok(boosted.linearGain * 0.9 <= 0.9905, `peak limiter failed: ${boosted.linearGain * 0.9}`);

    // Missing tags -> unity passthrough
    const none = computeReplayGainLinear({});
    assert.equal(none.applied, false);
    assert.equal(none.linearGain, 1.0);
  });
});
