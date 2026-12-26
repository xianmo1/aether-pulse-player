import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  SPATIAL_PRESETS,
  resolveSpatialPreset,
  computeMidSideGains,
  computeOrbitPanAngle,
  generateRoomImpulseData,
} from '../public/js/spatial-audio.js';

describe('spatial-audio (v1.8.3) algorithmic 3D room reverb & M/S stereo width', () => {
  it('exposes 5 presets including 8D spatial orbit with smooth sinusoidal stereo panning', () => {
    const keys = ['off', 'intimate', 'theater', 'nebula_hall', 'orbit_8d'];
    for (const k of keys) {
      assert.ok(SPATIAL_PRESETS[k], `missing preset ${k}`);
    }
    assert.equal(resolveSpatialPreset('unknown').id, 'off');
    assert.ok(SPATIAL_PRESETS.off.wet < SPATIAL_PRESETS.intimate.wet);
    assert.ok(SPATIAL_PRESETS.intimate.wet < SPATIAL_PRESETS.theater.wet);
    assert.ok(SPATIAL_PRESETS.theater.wet < SPATIAL_PRESETS.nebula_hall.wet);
    assert.ok(SPATIAL_PRESETS.theater.durationSec < SPATIAL_PRESETS.nebula_hall.durationSec);

    assert.equal(computeOrbitPanAngle(1.0, 0), 0);
    const quarter = computeOrbitPanAngle(1 / (4 * 0.14), 0.14, 0.76);
    const threeQuarter = computeOrbitPanAngle(3 / (4 * 0.14), 0.14, 0.76);
    assert.ok(quarter > 0.7 && quarter <= 0.76, `expected right peak near +0.76, got ${quarter}`);
    assert.ok(threeQuarter < -0.7 && threeQuarter >= -0.76, `expected left peak near -0.76, got ${threeQuarter}`);
  });

  it('computes energy-preserving Mid/Side matrix gains without NaN or clipping', () => {
    const mono = computeMidSideGains(0);
    assert.equal(mono.sideGain, 0);
    assert.ok(mono.midGain > 1.0 && mono.midGain < 1.5);

    const unity = computeMidSideGains(1.0);
    assert.equal(unity.midGain, 1);
    assert.equal(unity.sideGain, 1);

    const wide = computeMidSideGains(1.48);
    assert.ok(wide.sideGain > wide.midGain);
    const totalEnergy = wide.midGain * wide.midGain + wide.sideGain * wide.sideGain;
    assert.ok(Math.abs(totalEnergy - 2.0) < 0.01, `expected constant M/S energy ~2.0, got ${totalEnergy}`);
  });

  it('synthesizes stereo-decorrelated exponentially decaying impulse responses within [-0.71, 0.71]', () => {
    const ir = generateRoomImpulseData(44100, SPATIAL_PRESETS.nebula_hall);
    assert.equal(ir.left.length, ir.right.length);
    assert.ok(ir.length > 44100 * 2.5);

    let peak = 0;
    let earlyEnergy = 0;
    let tailEnergy = 0;
    let dot = 0;
    let normL = 0;
    let normR = 0;

    for (let i = 0; i < ir.length; i++) {
      const l = ir.left[i];
      const r = ir.right[i];
      assert.ok(Number.isFinite(l) && Number.isFinite(r));
      peak = Math.max(peak, Math.abs(l), Math.abs(r));
      if (i < ir.length * 0.15) earlyEnergy += l * l + r * r;
      if (i > ir.length * 0.85) tailEnergy += l * l + r * r;
      dot += l * r;
      normL += l * l;
      normR += r * r;
    }

    assert.ok(peak <= 0.72 && peak >= 0.68, `expected normalized peak ~0.707, got ${peak}`);
    assert.ok(earlyEnergy > tailEnergy * 25, 'reverb impulse must decay strongly toward tail');
    const corr = Math.abs(dot / Math.sqrt(normL * normR));
    assert.ok(corr < 0.25, `L/R channels should be stereo-decorrelated (|corr|=${corr})`);
  });
});
