import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  STEREO_WIDTH_PRESETS,
  resolveStereoWidthPreset,
  computeMidSideMatrix,
} from '../public/js/stereo-width.js';

describe('stereo-width (v2.5.1) studio Mid-Side stereo width & mono check DSP', () => {
  it('provides exact unity bypass for natural (width=1) and exact 0.5/0.5 mono fold-down (width=0)', () => {
    const nat = computeMidSideMatrix('natural');
    assert.equal(nat.isBypass, true);
    assert.equal(nat.sameGain, 1);
    assert.equal(nat.crossGain, 0);

    const mono = computeMidSideMatrix('mono');
    assert.equal(mono.isMono, true);
    assert.equal(mono.sameGain, 0.5);
    assert.equal(mono.crossGain, 0.5);
  });

  it('produces opposite-phase cross-channel cancellation when widening and preserves bounded RMS power', () => {
    const cinema = computeMidSideMatrix('cinema');
    const wide = computeMidSideMatrix('nebula_wide');
    assert.ok(cinema.sameGain > 0.9 && cinema.crossGain < 0 && cinema.sameGain - cinema.crossGain > 1.0);
    assert.ok(wide.crossGain < cinema.crossGain && (wide.sameGain - wide.crossGain) > (cinema.sameGain - cinema.crossGain));
    // For uncorrelated L/R signals, output variance per channel = sameGain^2 + crossGain^2 === 1.0
    const powerWide = wide.sameGain ** 2 + wide.crossGain ** 2;
    assert.ok(Math.abs(powerWide - 1.0) < 0.01, `Expected unit RMS power, got ${powerWide}`);
  });

  it('clamps out-of-range widths and falls back safely on unknown mode IDs', () => {
    assert.equal(resolveStereoWidthPreset('unknown').id, 'natural');
    assert.equal(Object.keys(STEREO_WIDTH_PRESETS).length, 4);
    assert.equal(computeMidSideMatrix(-5).width, 0);
    assert.equal(computeMidSideMatrix(99).width, 2);
  });
});
