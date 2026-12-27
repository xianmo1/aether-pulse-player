import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  LUFS_FLOOR,
  kWeightingGainDb,
  estimateTruePeakDb,
  computeSpectralKFactor,
  LufsLoudnessTracker,
} from '../public/js/lufs-meter.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('lufs-meter (v2.5.5) ITU-R BS.1770 K-weighted LUFS & 4x True Peak telemetry', () => {
  it('models ITU-R BS.1770 K-weighting curve accurately across sub-bass, midband, and upper presence', () => {
    const sub20 = kWeightingGainDb(20);
    const mid250 = kWeightingGainDb(250);
    const shelf1682 = kWeightingGainDb(1682);
    const high8k = kWeightingGainDb(8000);

    assert.ok(sub20 < -10, `20 Hz sub-bass should roll off steeply, got ${sub20} dB`);
    assert.ok(Math.abs(mid250) < 0.25, `250 Hz midband should be near 0 dB, got ${mid250} dB`);
    assert.ok(shelf1682 > 1.8 && shelf1682 < 2.2, `1682 Hz transition should be ~+2 dB, got ${shelf1682} dB`);
    assert.ok(high8k > 3.6 && high8k <= 4.05, `8 kHz upper band should shelf near +4 dB, got ${high8k} dB`);
  });

  it('detects inter-sample True Peak overshoot (> 0 dBTP) via 4x Catmull-Rom interpolation', () => {
    // Classic Nyquist/4 hot waveform: individual samples stay at ±0.95 (< 0 dBFS),
    // but reconstructed analog crest between two +0.95 samples exceeds 1.0 (> 0 dBTP)!
    const hotWave = new Float32Array([-0.95, 0.95, 0.95, -0.95, -0.95, 0.95, 0.95, -0.95]);
    const res = estimateTruePeakDb(hotWave);
    assert.ok(res.samplePeakDb < 0, `sample peak should be < 0 dBFS, got ${res.samplePeakDb}`);
    assert.ok(res.truePeakDbTp > res.samplePeakDb, '4x True Peak must exceed raw sample peak on inter-sample crest');
    assert.equal(res.interSampleOver, true);
  });

  it('tracks Momentary, Short-Term, and Gated Integrated LUFS cleanly and resets on track change', () => {
    const tracker = new LufsLoudnessTracker();
    // Silence stays cleanly gated at floor
    const silent = tracker.update(0.1, { timeData: new Float32Array(256) });
    assert.equal(silent.integratedLufs, LUFS_FLOOR);
    assert.equal(silent.dynamicsTag, '静默');

    // Steady ~0.2828 amplitude sine (-14 dBFS RMS -> ~ -14.7 LUFS)
    const sine = new Float32Array(1024);
    for (let i = 0; i < sine.length; i++) {
      sine[i] = 0.2828 * Math.sin((2 * Math.PI * i) / 32);
    }
    let snap = null;
    for (let k = 0; k < 40; k++) {
      snap = tracker.update(0.1, { timeData: sine });
    }
    assert.ok(snap.momentaryLufs > -16 && snap.momentaryLufs < -12.5, `expected ~-14.7 LUFS, got ${snap.momentaryLufs}`);
    assert.ok(snap.integratedLufs > -16 && snap.integratedLufs < -12.5);
    assert.ok(Number.isFinite(snap.truePeakDbTp) && snap.truePeakDbTp < -9);

    // Bright FFT spectrum boosts K-factor > 1.0 vs sub-bass spectrum < 1.0
    const brightBins = new Uint8Array(512);
    brightBins[180] = 220;
    const subBins = new Uint8Array(512);
    subBins[1] = 220;
    assert.ok(computeSpectralKFactor(brightBins, 48000, 1024) > computeSpectralKFactor(subBins, 48000, 1024));

    tracker.reset();
    assert.equal(tracker.integratedCount, 0);
  });

  it('is wired into public/js/app.js telemetry HUD', () => {
    const appJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    assert.match(appJs, /import\s*\{\s*LufsLoudnessTracker\s*\}\s*from\s*'\.\/lufs-meter\.js'/);
    assert.match(appJs, /dBTP/);
  });
});
