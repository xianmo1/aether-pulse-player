import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MOOD_PALETTES,
  estimateBpmFromOnsets,
  estimateSpectralMode,
  selectMoodPalette,
  MoodPaletteTracker,
} from '../public/js/mood-palette.js';

describe('mood-palette (v1.7.6) real-time BPM & tonal mode emotion auto-palette', () => {
  it('estimates tempo accurately across slow, mid, and high-BPM onset click trains', () => {
    for (const targetBpm of [74, 102, 128, 150]) {
      const periodMs = 60000 / targetBpm;
      const onsets = Array.from({ length: 12 }, (_, i) => 1000 + i * periodMs);
      const est = estimateBpmFromOnsets(onsets);
      assert.ok(
        Math.abs(est.bpm - targetBpm) <= 2,
        `expected ~${targetBpm} BPM, got ${est.bpm} (conf=${est.confidence})`
      );
      assert.ok(est.confidence > 0.6);
    }
    assert.equal(estimateBpmFromOnsets([100, 500]).bpm, 0);
  });

  it('distinguishes bright major-like spectra from dark bass-heavy minor spectra', () => {
    const brightBins = Float32Array.from({ length: 64 }, (_, i) => (i > 24 ? 0.85 : 0.12));
    const darkBins = Float32Array.from({ length: 64 }, (_, i) => (i < 12 ? 0.92 : 0.08));

    const bRes = estimateSpectralMode(brightBins);
    const dRes = estimateSpectralMode(darkBins);
    assert.equal(bRes.mode, 'major');
    assert.equal(dRes.mode, 'minor');
    assert.ok(bRes.brightness > dRes.brightness + 0.35);
  });

  it('selects distinct emotional color palettes across BPM and tonal quadrants', () => {
    assert.equal(selectMoodPalette({ bpm: 132, mode: 'major' }).id, 'euphoric');
    assert.equal(selectMoodPalette({ bpm: 128, mode: 'minor' }).id, 'cyber_drive');
    assert.equal(selectMoodPalette({ bpm: 84, mode: 'minor' }).id, 'midnight_blue');
    assert.equal(selectMoodPalette({ bpm: 82, mode: 'major' }).id, 'ethereal_heal');
    assert.equal(selectMoodPalette({ bpm: 108, mode: 'major' }).id, 'golden_warmth');

    for (const pal of Object.values(MOOD_PALETTES)) {
      assert.equal(pal.rgb.length, 3);
      assert.equal(pal.hex.length, 3);
    }
  });

  it('tracks live beats smoothly and debounces mood palette transitions cleanly', () => {
    const tracker = new MoodPaletteTracker({ switchCooldownMs: 1500 });
    const brightBins = Float32Array.from({ length: 64 }, (_, i) => (i > 26 ? 0.8 : 0.15));
    const period = 60000 / 136; // 136 BPM energetic major

    let switched = false;
    for (let i = 0; i < 14; i++) {
      const res = tracker.update(2000 + i * period, { beat: true, bins64: brightBins, energy: 0.85 });
      if (res.changed) switched = true;
    }
    assert.equal(switched, true);
    assert.equal(tracker.currentMood.id, 'euphoric');
    assert.ok(tracker.bpm >= 122);
  });
});
