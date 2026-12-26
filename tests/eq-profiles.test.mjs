import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_CUSTOM_EQ_PROFILES,
  normalizeEqGains,
  upsertCustomEqProfile,
  removeCustomEqProfile,
  TapTempoTracker,
} from '../public/js/eq-profiles.js';

describe('eq-profiles & tap-tempo tracker (v1.9.1)', () => {
  it('clamps and quantizes 5-band EQ gains safely to [-12, +12] in 0.5 dB steps', () => {
    assert.deepEqual(normalizeEqGains([18.4, -15, 2.3, 'bad', 5.76]), [12, -12, 2.5, 0, 6]);
    assert.deepEqual(normalizeEqGains([]), [0, 0, 0, 0, 0]);
  });

  it('upserts, deduplicates case-insensitively, caps at MAX_CUSTOM_EQ_PROFILES, and removes cleanly', () => {
    let list = [];
    for (let i = 0; i < MAX_CUSTOM_EQ_PROFILES + 3; i++) {
      const r = upsertCustomEqProfile(list, `配置 ${i}`, [i % 6, 1, 0, 2, 3]);
      list = r.list;
    }
    assert.equal(list.length, MAX_CUSTOM_EQ_PROFILES);

    const updated = upsertCustomEqProfile(list, list[0].name, [6, 5, 4, 3, 2]);
    assert.equal(updated.list.length, MAX_CUSTOM_EQ_PROFILES);
    assert.deepEqual(updated.list[0].gains, [6, 5, 4, 3, 2]);

    const afterDel = removeCustomEqProfile(updated.list, updated.list[0].id);
    assert.equal(afterDel.length, MAX_CUSTOM_EQ_PROFILES - 1);
  });

  it('tracks interactive Tap-Tempo BPM accurately and resets cleanly after an inactivity gap', () => {
    const tracker = new TapTempoTracker({ resetGapMs: 2400 });
    let t = 1000;
    // 120 BPM = 500ms interval
    assert.equal(tracker.tap(t).locked, false);
    t += 500;
    assert.equal(tracker.tap(t).bpm, 120);
    t += 500;
    const locked = tracker.tap(t);
    assert.equal(locked.locked, true);
    assert.equal(locked.bpm, 120);

    // Pause 3.2 seconds -> resets tap window for a new 150 BPM (400ms) tap sequence
    t += 3200;
    assert.equal(tracker.tap(t).taps, 1);
    t += 400;
    tracker.tap(t);
    t += 400;
    const fast = tracker.tap(t);
    assert.equal(fast.bpm, 150);
    assert.equal(fast.locked, true);
  });
});
