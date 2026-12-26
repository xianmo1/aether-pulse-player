import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { computePrismPostFxParams, formatTelemetryHud } from '../public/js/prism-postfx.js';

describe('prism-postfx (v1.8.4) optical chromatic prism bloom & telemetry HUD', () => {
  it('returns zero dispersion when disabled and stays softly bounded under extreme beats', () => {
    const off = computePrismPostFxParams({ beatPulse: 1.8, snarePulse: 1.2, energy: 1.0, enabled: false });
    assert.equal(off.chromaticShift, 0);
    assert.equal(off.bloomLift, 0);

    const idle = computePrismPostFxParams({ beatPulse: 0, snarePulse: 0, energy: 0.1, enabled: true });
    const kick = computePrismPostFxParams({ beatPulse: 1.4, snarePulse: 0.6, energy: 0.85, enabled: true });
    const extreme = computePrismPostFxParams({ beatPulse: 99, snarePulse: 99, energy: 99, enabled: true });

    assert.ok(kick.chromaticShift > idle.chromaticShift);
    assert.ok(kick.bloomLift > idle.bloomLift);
    assert.ok(extreme.chromaticShift <= 0.0072, 'chromatic shift must stay comfortably subtle');
    assert.ok(extreme.bloomLift <= 0.42, 'bloom lift must not clip or strobe');
  });

  it('formats crisp telemetry HUD metrics for FPS, GPU particles, BPM, formation, camera & spatial mode', () => {
    const line = formatTelemetryHud({
      fps: 119.6,
      activeParticles: 89250,
      bpm: 124,
      moodLabel: '燃情高能',
      presetName: '声波地形',
      cameraMode: 'beat_snap',
      spatialMode: 'nebula_hall',
      prismOn: true,
    });
    assert.match(line, /120 FPS/);
    assert.match(line, /89\.3K GPU 粒子/);
    assert.match(line, /124 BPM · 燃情高能/);
    assert.match(line, /形态:声波地形/);
    assert.match(line, /运镜:beat_snap/);
    assert.match(line, /声场:nebula_hall/);
    assert.match(line, /棱镜辉光/);
  });
});
