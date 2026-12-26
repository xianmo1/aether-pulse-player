import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GravityWellBreather, computeDepthTier } from '../public/js/gravity-well.js';

describe('gravity-well (v1.7.4) damped-spring beat breathing & 3-tier depth layering', () => {
  it('pulls inward under sustained bass, recoils smoothly on beat, and decays stably to rest', () => {
    const gw = new GravityWellBreather();

    // Sustained sub-bass without beat builds inward gravitational pull
    let state;
    for (let i = 0; i < 30; i++) {
      state = gw.step(1 / 60, { bass: 0.9, beat: false, energy: 0.7 });
    }
    assert.ok(state.pull > 0.25, `expected inward gravity pull > 0.25, got ${state.pull}`);

    // Kick drum impulse triggers smooth elastic outward recoil
    gw.step(1 / 60, { bass: 0.9, beat: true, beatPulse: 1.0, energy: 0.9 });
    let peakRecoil = 0;
    for (let i = 0; i < 20; i++) {
      const s = gw.step(1 / 60, { bass: 0.4, beat: false, energy: 0.5 });
      if (s.recoil > peakRecoil) peakRecoil = s.recoil;
      assert.ok(Number.isFinite(s.displacement));
    }
    assert.ok(peakRecoil > 0.15, `expected outward elastic beat recoil > 0.15, got ${peakRecoil}`);

    // Decays smoothly back to zero in silence over 3 seconds
    for (let i = 0; i < 180; i++) {
      state = gw.step(1 / 60, { bass: 0, beat: false, energy: 0 });
    }
    assert.ok(Math.abs(state.displacement) < 0.01, `expected calm rest near 0, got ${state.displacement}`);
  });

  it('classifies camera distances into foreground bokeh, mid starlight, and far cosmic dust', () => {
    assert.equal(computeDepthTier(1.6), 'foreground');
    assert.equal(computeDepthTier(3.4), 'mid');
    assert.equal(computeDepthTier(6.2), 'far');
    assert.equal(computeDepthTier(NaN), 'far');
  });
});
