import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { stepLyricSpring } from '../public/js/lyrics-engine.js';
import {
  SCENE_PRESETS,
  encodeSceneCode,
  decodeSceneCode,
  sanitizeSceneConfig,
} from '../public/js/scene-presets.js';

describe('scene-presets & kinetic lyric spring (v1.8.6)', () => {
  it('converges spring lyric scroll smoothly from line 0 to line 1 and snaps on large seeks', () => {
    let val = 0;
    let vel = 0;
    let midSample = 0;
    for (let i = 0; i < 90; i++) {
      const next = stepLyricSpring(val, vel, 1, 1 / 60);
      val = next.value;
      vel = next.velocity;
      if (i === 8) midSample = val;
    }
    assert.ok(midSample > 0.1 && midSample < 0.98, `expected smooth mid-transition, got ${midSample}`);
    assert.ok(Math.abs(val - 1.0) < 0.01, `expected convergence to 1.0, got ${val}`);

    const seekJump = stepLyricSpring(1, 0, 18, 1 / 60);
    assert.equal(seekJump.value, 18);
    assert.equal(seekJump.velocity, 0);
  });

  it('exposes 5 curated studio scene presets with valid sanitized parameters', () => {
    const keys = Object.keys(SCENE_PRESETS);
    assert.equal(keys.length, 5);
    for (const k of keys) {
      const clean = sanitizeSceneConfig(SCENE_PRESETS[k]);
      assert.equal(clean.preset, SCENE_PRESETS[k].preset);
      assert.equal(clean.cameraMode, SCENE_PRESETS[k].cameraMode);
      assert.equal(clean.spatialMode, SCENE_PRESETS[k].spatialMode);
    }
  });

  it('round-trips AETHER1 shareable scene codes cleanly and rejects invalid inputs', () => {
    const code = encodeSceneCode({
      preset: 'terrain',
      theme: 'mood',
      cameraMode: 'beat_snap',
      spatialMode: 'nebula_hall',
      glassMode: 'clear',
      lyricSculpt: true,
      fluidTrails: true,
      prismBloom: false,
      density: 0.92,
    });
    assert.ok(code.startsWith('AETHER1:'));
    const decoded = decodeSceneCode(code);
    assert.deepEqual(decoded, {
      preset: 'terrain',
      theme: 'mood',
      cameraMode: 'beat_snap',
      spatialMode: 'nebula_hall',
      glassMode: 'clear',
      lyricSculpt: true,
      fluidTrails: true,
      prismBloom: false,
      density: 0.92,
    });

    assert.equal(decodeSceneCode('INVALID_CODE'), null);
    assert.equal(decodeSceneCode('AETHER1:!!!not-base64!!!'), null);
  });
});
