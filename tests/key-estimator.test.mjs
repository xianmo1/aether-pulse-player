import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  spectrumBinsToChroma12,
  estimateMusicalKey,
} from '../public/js/key-estimator.js';

describe('key-estimator (v2.2.3) Krumhansl-Schmuckler musical key & Camelot DJ wheel', () => {
  it('accurately identifies C Major (8B) and A Minor (8A) tonal triads with high correlation', () => {
    // Strong C-E-G triad + supporting F/D scale tones
    const cMaj = [1.0, 0.0, 0.3, 0.0, 0.85, 0.4, 0.0, 0.9, 0.0, 0.25, 0.0, 0.3];
    const resMaj = estimateMusicalKey(cMaj);
    assert.equal(resMaj.key, 'C');
    assert.equal(resMaj.mode, 'major');
    assert.equal(resMaj.camelot, '8B');
    assert.ok(resMaj.confidence > 0.75);

    // Strong A-C-E triad + D/G minor tones
    const aMin = [0.85, 0.0, 0.35, 0.0, 0.9, 0.35, 0.0, 0.4, 0.0, 1.0, 0.0, 0.25];
    const resMin = estimateMusicalKey(aMin);
    assert.equal(resMin.key, 'Am');
    assert.equal(resMin.mode, 'minor');
    assert.equal(resMin.camelot, '8A');
    assert.ok(resMin.confidence > 0.75);
  });

  it('projects 440Hz FFT bin cleanly onto pitch class A (index 9) and handles silence safely', () => {
    const bins = new Float32Array(512);
    // For 48000Hz / 1024 FFT, binHz = 46.875 -> 440Hz is near bin 9 (421.9Hz) or 10 (468.75Hz); use 44100/2048 -> bin 20 = 430.7, bin 21 = 452.2
    const sr = 44000;
    const fftSize = 1000; // exact 44 Hz per bin -> bin 10 = exact 440 Hz (A4)!
    bins[10] = 1.0;
    const chroma = spectrumBinsToChroma12(bins, sr, fftSize);
    assert.equal(chroma[9], 1.0, '440 Hz must map exactly to pitch class A (index 9)');

    const silent = estimateMusicalKey(new Float32Array(12));
    assert.equal(silent.key, '--');
    assert.equal(silent.camelot, '--');
  });
});
