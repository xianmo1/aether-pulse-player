import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  linearToDb,
  computeSpectralBalance,
  AudioTelemetryMeter,
} from '../public/js/audio-meter.js';

describe('audio-meter (v2.1.5) dBFS peak-hold ballistics & spectral balance telemetry', () => {
  it('converts amplitudes to accurate dBFS and classifies bass-heavy, bright & vocal tonal balance', () => {
    assert.equal(linearToDb(1.0), 0);
    assert.ok(Math.abs(linearToDb(0.5) - (-6.02)) < 0.05);
    assert.equal(linearToDb(0), -60);

    assert.equal(computeSpectralBalance({ bass: 0.7, mid: 0.3, treble: 0.15 }).tag, '低频饱满');
    assert.equal(computeSpectralBalance({ bass: 0.15, mid: 0.25, treble: 0.6 }).tag, '通透明亮');
    assert.equal(computeSpectralBalance({ bass: 0.2, mid: 0.65, treble: 0.2 }).tag, '人声醇厚');
    assert.equal(computeSpectralBalance({ bass: 0, mid: 0, treble: 0 }).tag, '静默');
  });

  it('holds peak dBFS briefly before decaying smoothly toward RMS floor', () => {
    const meter = new AudioTelemetryMeter({ holdSec: 0.5, decayDbPerSec: 20 });
    const hit = meter.update(0.016, { energy: 0.96, bass: 0.8, mid: 0.4, treble: 0.3 });
    assert.equal(hit.clipping, true);
    assert.ok(hit.peakDb > -0.5);

    // During 0.3s hold window -> peak stays pinned
    let held = null;
    for (let i = 0; i < 15; i++) held = meter.update(0.02, { energy: 0.05, bass: 0.05 });
    assert.equal(held.peakDb, hit.peakDb);

    // After hold expires -> peak smoothly decays downward
    let decayed = null;
    for (let i = 0; i < 40; i++) decayed = meter.update(0.02, { energy: 0.05, bass: 0.05 });
    assert.ok(decayed.peakDb < hit.peakDb - 5, `expected peak decay, got ${decayed.peakDb}`);
  });
});
