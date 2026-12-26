import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CAMERA_MODES, CinematicCameraRig } from '../public/js/camera-rig.js';

describe('camera-rig (v1.8.2) beat-synced 3D cinematic camera choreography', () => {
  it('supports all 4 camera modes and continuously orbits yaw in orbit mode', () => {
    assert.equal(Object.keys(CAMERA_MODES).length, 4);
    const rig = new CinematicCameraRig({ mode: 'orbit' });
    let state;
    for (let i = 0; i < 120; i++) {
      state = rig.step(1 / 60, { energy: 0.6, bass: 0.5 });
    }
    assert.ok(state.yaw > 0.7, `orbit mode sweeps yaw continuously, got ${state.yaw}`);
    assert.ok(Number.isFinite(state.pitch) && Number.isFinite(state.zoomOffset));
  });

  it('performs smooth damped camera angle transitions on beats in beat_snap mode', () => {
    const rig = new CinematicCameraRig({ mode: 'beat_snap' });
    rig.step(1 / 60, { beat: true, beatPulse: 1.0 });
    let s1;
    for (let i = 0; i < 40; i++) s1 = rig.step(1 / 60, { beat: false });

    rig.step(1 / 60, { beat: true, beatPulse: 1.0 });
    let s2;
    for (let i = 0; i < 40; i++) s2 = rig.step(1 / 60, { beat: false });

    assert.ok(Math.abs(s2.yaw - s1.yaw) > 0.35, `beat_snap switches camera angle cleanly: ${s1.yaw} -> ${s2.yaw}`);
    assert.ok(s2.zoomOffset >= -1.1 && s2.zoomOffset <= 1.2);
  });
});
