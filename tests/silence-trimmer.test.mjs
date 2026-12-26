import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { linearRmsToDbfs, TrailingSilenceTrimmer } from '../public/js/silence-trimmer.js';

describe('silence-trimmer (v2.4.2) audiophile smart trailing-silence skipper', () => {
  it('converts RMS amplitudes to bounded dBFS cleanly', () => {
    assert.equal(linearRmsToDbfs(0), -120);
    assert.equal(linearRmsToDbfs(1), 0);
    assert.ok(linearRmsToDbfs(0.001) <= -59 && linearRmsToDbfs(0.001) >= -61);
  });

  it('never false-triggers mid-song or on short tracks, and resets when music resumes', () => {
    const trimmer = new TrailingSilenceTrimmer({ sustainSec: 1.5, thresholdDbfs: -50 });
    trimmer.setEnabled(true);

    // Mid-song quiet passage (50% progress) must NOT skip
    for (let i = 0; i < 20; i++) {
      assert.equal(
        trimmer.update({ dt: 0.2, currentTime: 100 + i * 0.2, duration: 220, rmsEnergy: 0.0001, trackUid: 'a' }),
        false
      );
    }

    // Short jingle (<45s) must NOT skip
    for (let i = 0; i < 20; i++) {
      assert.equal(
        trimmer.update({ dt: 0.2, currentTime: 25 + i * 0.1, duration: 30, rmsEnergy: 0, trackUid: 'short' }),
        false
      );
    }

    // Tail window where audible chord appears before sustain threshold resets accumulator
    trimmer.update({ dt: 0.2, currentTime: 205, duration: 220, rmsEnergy: 0, trackUid: 'b' });
    trimmer.update({ dt: 0.2, currentTime: 205.2, duration: 220, rmsEnergy: 0.05, trackUid: 'b' });
    assert.equal(trimmer.silentAccumSec, 0);
  });

  it('triggers exactly once after sustained dead silence in the trailing 18s window', () => {
    const trimmer = new TrailingSilenceTrimmer({ sustainSec: 1.0, thresholdDbfs: -50 });
    trimmer.setEnabled(true);

    let fires = 0;
    for (let i = 0; i < 12; i++) {
      if (trimmer.update({ dt: 0.2, currentTime: 205 + i * 0.2, duration: 220, rmsEnergy: 0.0002, trackUid: 'live1' })) {
        fires += 1;
      }
    }
    assert.equal(fires, 1);

    // Resetting for next track arms again cleanly
    trimmer.reset();
    let firesNext = 0;
    for (let i = 0; i < 8; i++) {
      if (trimmer.update({ dt: 0.2, currentTime: 206 + i * 0.2, duration: 220, rmsEnergy: 0.0001, trackUid: 'live2' })) {
        firesNext += 1;
      }
    }
    assert.equal(firesNext, 1);
  });
});
