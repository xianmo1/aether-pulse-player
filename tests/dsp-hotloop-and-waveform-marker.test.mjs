import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { computeSpectralKFactor, kWeightingPowerFactor } from '../public/js/lufs-meter.js';
import { renderWaveformCanvas, synthesizeMusicalWaveform } from '../public/js/waveform-peaks.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('DSP hot-loop zero-alloc optimization & waveform A-point marker/gradient cache (v2.9.25)', () => {
  it('computes identical spectral K-weighting factors using memoized Float32Array LUT without per-frame transcendental churn', () => {
    const bins = new Uint8Array(512);
    bins[10] = 200; // ~468Hz
    bins[80] = 180; // ~3750Hz
    const k1 = computeSpectralKFactor(bins, 48000, 1024);
    const k2 = computeSpectralKFactor(bins, 48000, 1024);
    assert.equal(k1, k2);
    assert.ok(k1 > 1.0 && k1 < 2.5);
    assert.ok(kWeightingPowerFactor(4000) > kWeightingPowerFactor(100));

    const lufsSrc = fs.readFileSync(path.join(ROOT, 'public/js/lufs-meter.js'), 'utf8');
    assert.ok(lufsSrc.includes('_kWeightTableCache'));
  });

  it('inlines Goniometer Mid/Side vector projection inside the 60FPS render loop for zero per-sample object allocations', () => {
    const gonSrc = fs.readFileSync(path.join(ROOT, 'public/js/goniometer.js'), 'utf8');
    const renderBody = gonSrc.slice(gonSrc.indexOf('export function renderGoniometerOverlay'));
    assert.ok(!renderBody.includes('projectGoniometerPoint('), 'renderGoniometerOverlay must inline M/S projection');
  });

  it('renders a visible A-point marker before B is set and caches LinearGradient across frames in renderWaveformCanvas', () => {
    let gradCalls = 0;
    const rects = [];
    const mockCtx = {
      clearRect() {},
      createLinearGradient() {
        gradCalls += 1;
        return { addColorStop() {} };
      },
      fillRect(x, y, w, h) {
        rects.push({ x, y, w, h, fill: this.fillStyle });
      },
      fillStyle: '',
    };
    const canvas = { width: 400, height: 20, getContext: () => mockCtx };
    const peaks = synthesizeMusicalWaveform('track-1', 32);

    renderWaveformCanvas(canvas, peaks, { progress: 0.25, loopStartRatio: 0.4, loopEndRatio: null });
    assert.ok(
      rects.some((r) => r.w === 2 && r.h === 20 && r.x >= 158 && r.x <= 160),
      'must render a 2px vertical marker at A point (40% of 400px = 160px)'
    );
    assert.equal(gradCalls, 1);

    // Second frame with identical dimensions & colors must reuse cached gradient
    renderWaveformCanvas(canvas, peaks, { progress: 0.5, loopStartRatio: 0.4, loopEndRatio: 0.7 });
    assert.equal(gradCalls, 1, 'identical gradient dimensions/colors must reuse cached CanvasGradient');

    // Accent change must rebuild cached gradient
    renderWaveformCanvas(canvas, peaks, { progress: 0.6, accentA: '#ff57ad', accentB: '#ffc757' });
    assert.equal(gradCalls, 2);
  });
});
