import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_SLEEP_FADE_SEC, computeSleepFadeCurve } from '../public/js/sleep-fader.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('sleep-fader (v2.7.4) perceptual logarithmic sleep timer fade-out & v2.7.0 SHA-256 sync', () => {
  it('stays at unity before fade window and decreases monotonically down a perceptual curve', () => {
    const before = computeSleepFadeCurve(120, DEFAULT_SLEEP_FADE_SEC);
    assert.equal(before.fading, false);
    assert.equal(before.audioGain, 1);
    assert.equal(before.visualDim, 1);

    let prevGain = 1.01;
    let prevDim = 1.01;
    for (let s = DEFAULT_SLEEP_FADE_SEC - 1; s >= 0; s -= 5) {
      const c = computeSleepFadeCurve(s, DEFAULT_SLEEP_FADE_SEC);
      assert.equal(c.fading, true);
      assert.ok(c.audioGain <= prevGain, `audioGain must decrease monotonically at ${s}s`);
      assert.ok(c.visualDim <= prevDim, `visualDim must decrease monotonically at ${s}s`);
      prevGain = c.audioGain;
      prevDim = c.visualDim;
    }

    const mid = computeSleepFadeCurve(DEFAULT_SLEEP_FADE_SEC * 0.5, DEFAULT_SLEEP_FADE_SEC);
    // Perceptual curve should be noticeably below linear 0.5 at midpoint (~0.217)
    assert.ok(mid.audioGain < 0.3, `midpoint perceptual gain should be < 0.3, got ${mid.audioGain}`);
    const end = computeSleepFadeCurve(0, DEFAULT_SLEEP_FADE_SEC);
    assert.ok(end.audioGain <= 0.01 && end.visualDim >= 0.2);
  });

  it('is wired into public/js/audio-engine.js sleepInterval', () => {
    const eng = fs.readFileSync(path.join(ROOT, 'public/js/audio-engine.js'), 'utf8');
    assert.match(eng, /import\s*\{\s*computeSleepFadeCurve\s*\}\s*from\s*'\.\/sleep-fader\.js'/);
    assert.match(eng, /computeSleepFadeCurve\(/);
  });

  it('verifies website/version.json is synced to >=2.7.0 across all 10 official platform artifacts', () => {
    const ver = JSON.parse(fs.readFileSync(path.join(ROOT, 'website/version.json'), 'utf8'));
    assert.match(ver.version, /^(?:2\.(?:[7-9]|[1-9]\d+)|[3-9]\.\d+)\.\d+/);
    assert.equal(Object.keys(ver.assets).length, 10);
    for (const [k, a] of Object.entries(ver.assets)) {
      assert.match(a.sha256, /^[0-9a-f]{64}$/, `invalid sha256 on ${k}`);
    }
  });
});
