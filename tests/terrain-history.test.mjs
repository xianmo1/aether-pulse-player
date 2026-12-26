import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AcousticTerrainHistory } from '../public/js/terrain-history.js';

describe('terrain-history (v1.7.3) 3D acoustic wave topography ring buffer', () => {
  it('scrolls spectrum history rows cleanly forward in time without data corruption', () => {
    const hist = new AcousticTerrainHistory({ cols: 32, rows: 16 });
    const loud = new Float32Array(32).fill(0.9);
    const silent = new Float32Array(32).fill(0.0);

    hist.pushSpectrum(loud, { beatBoost: 0.2, mirror: false });
    const row0Initial = hist.sampleElevation(0.5, 0);
    assert.ok(row0Initial > 0.7, 'row 0 captures live loud ridge');
    assert.equal(hist.sampleElevation(0.5, 1 / 15), 0, 'row 1 starts silent');

    // Push two silent slices -> loud ridge scrolls accurately to row 2
    hist.pushSpectrum(silent, { mirror: false });
    hist.pushSpectrum(silent, { mirror: false });
    assert.equal(hist.sampleElevation(0.5, 0), 0);
    assert.equal(hist.sampleElevation(0.5, 1 / 15), 0);
    assert.equal(hist.sampleElevation(0.5, 2 / 15), row0Initial);
  });

  it('produces symmetric mirrored ridges and resets cleanly', () => {
    const hist = new AcousticTerrainHistory({ cols: 64, rows: 32 });
    const ramp = Float32Array.from({ length: 64 }, (_, i) => i / 63);
    hist.pushSpectrum(ramp, { mirror: true });

    const leftVal = hist.sampleElevation(0.15, 0);
    const rightVal = hist.sampleElevation(0.85, 0);
    assert.ok(Math.abs(leftVal - rightVal) < 0.06, `symmetric flanks: left=${leftVal}, right=${rightVal}`);

    hist.reset();
    assert.equal(hist.data.reduce((a, b) => a + b, 0), 0);
  });
});
