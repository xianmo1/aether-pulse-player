import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TrailingSilenceTrimmer } from '../public/js/silence-trimmer.js';
import { StageChoreographer } from '../public/js/stage-choreographer.js';
import { buildListeningPersona } from '../public/js/taste-card.js';
import { computeSmartCrossfadePlan } from '../public/js/dj-transition.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('v2.9.42 silence-trimmer NaN guard, zero-alloc choreographer, case-insensitive taste-card & short-track DJ fade', () => {
  it('never false-triggers TrailingSilenceTrimmer when currentTime is NaN or negative before audio metadata loads', () => {
    const trimmer = new TrailingSilenceTrimmer({ sustainSec: 0.4 });
    trimmer.setEnabled(true);
    for (let i = 0; i < 15; i++) {
      assert.equal(
        trimmer.update({ dt: 0.2, currentTime: NaN, duration: 220, rmsEnergy: 0, trackUid: 'nan_track' }),
        false
      );
      assert.equal(
        trimmer.update({ dt: 0.2, currentTime: -1, duration: 220, rmsEnergy: 0, trackUid: 'neg_track' }),
        false
      );
    }
    const trimSrc = fs.readFileSync(path.join(ROOT, 'public/js/silence-trimmer.js'), 'utf8');
    assert.equal(trimSrc.includes('.toFixed('), false, 'silence-trimmer hot loop must not allocate .toFixed() strings');
  });

  it('reuses steady output object at 60 FPS in StageChoreographer while honoring cooldown at nowMs=0', () => {
    const dir = new StageChoreographer({ switchCooldownMs: 5000 });
    const a = dir.update(0, 0.016, { energy: 0.15, bass: 0.1 });
    const b = dir.update(16, 0.016, { energy: 0.15, bass: 0.1 });
    assert.equal(a, b, 'unchanged frames should reuse pre-allocated output object');
    assert.equal(a.changed, false);

    const choreoSrc = fs.readFileSync(path.join(ROOT, 'public/js/stage-choreographer.js'), 'utf8');
    assert.equal(choreoSrc.includes('.toFixed('), false, 'stage-choreographer must not allocate .toFixed() strings');
  });

  it('deduplicates case-variant & placeholder artists in buildListeningPersona and respects maxSafeFade on ultra-short tracks', () => {
    const p = buildListeningPersona({
      history: [
        { artist: 'Aether', platform: 'qq', playCount: 2 },
        { artist: 'aether / Guest', platform: 'netease', playCount: 1 },
        { artist: '未知歌手', platform: 'local', playCount: 1 },
      ],
      favorites: [{ artist: 'AETHER', platform: 'qq' }],
    });
    assert.equal(p.uniqueArtists, 1, 'case variants and unknown placeholders must not inflate unique artist count');

    const ultraShort = computeSmartCrossfadePlan({ currentBpm: 120, nextBpm: 120, baseFadeSec: 3.0, trackDurationSec: 2.5 });
    assert.ok(ultraShort.fadeSec <= 2.5 * 0.22 + 0.01, `fade ${ultraShort.fadeSec}s exceeded 22% of 2.5s track`);
  });
});
