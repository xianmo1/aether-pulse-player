import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  resolveCrossfeedPreset,
  computeCrossfeedMetrics,
} from '../public/js/crossfeed-dsp.js';

describe('crossfeed-dsp (v2.1.6) audiophile BS2B headphone crossfeed spatial naturalizer', () => {
  it('provides transparent unity bypass in off mode and safe fallback on unknown mode', () => {
    const off = computeCrossfeedMetrics('off');
    assert.equal(off.id, 'off');
    assert.equal(off.directGain, 1);
    assert.equal(off.crossGain, 0);
    assert.equal(off.delaySec, 0);

    const unk = resolveCrossfeedPreset('unknown_mode');
    assert.equal(unk.id, 'off');
  });

  it('uses physically realistic head-shadow cutoff, sub-millisecond ITD delay & clipping-safe gain sum across active presets', () => {
    for (const mode of ['gentle', 'studio', 'warm']) {
      const m = computeCrossfeedMetrics(mode);
      assert.ok(m.cutoffHz >= 450 && m.cutoffHz <= 800, `${mode} head-shadow cutoff out of range`);
      assert.ok(m.delaySec >= 0.0002 && m.delaySec <= 0.00045, `${mode} ITD delay should match human head width (~0.26-0.35ms)`);
      assert.ok(m.energyNorm <= 1.02, `${mode} energy norm ${m.energyNorm} could clip`);
      assert.ok(m.crosstalkDb < -4 && m.crosstalkDb > -15, `${mode} crosstalk dB ${m.crosstalkDb}`);
    }
  });
});
