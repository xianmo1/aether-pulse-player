import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { analyzeMicSpectrumFrame } from '../public/js/live-mic-input.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('live-mic-input & website PWA offline shell (v1.8.7)', () => {
  it('suppresses low room-noise hiss below noiseFloor to zero energy', () => {
    const quiet = new Uint8Array(512).fill(6); // 6/255 = 0.023 < 0.045 floor
    const out = analyzeMicSpectrumFrame(quiet, { prevBass: 0, beatDecay: 0, dt: 0.016 });
    assert.equal(out.bass, 0);
    assert.equal(out.mid, 0);
    assert.equal(out.treble, 0);
    assert.equal(out.beat, false);
    assert.equal(out.energy, 0);
  });

  it('detects live kick drum onsets cleanly and populates 64 normalized FFT bins', () => {
    const kick = new Uint8Array(512).fill(28);
    for (let i = 0; i < 40; i++) kick[i] = 220;
    const out = analyzeMicSpectrumFrame(kick, { prevBass: 0.1, beatDecay: 0.05, dt: 0.016, sensitivity: 1.4 });
    assert.equal(out.beat, true);
    assert.ok(out.beatStrength > 1.0);
    assert.ok(out.bass > 0.7);
    assert.equal(out.bins64.length, 64);
    assert.ok(out.bins64[0] > 0.7);
  });

  it('ships a valid Website 2.0 PWA webmanifest and offline service worker', () => {
    const manifestPath = path.join(ROOT, 'website', 'manifest.webmanifest');
    const swPath = path.join(ROOT, 'website', 'sw.js');
    assert.ok(fs.existsSync(manifestPath));
    assert.ok(fs.existsSync(swPath));
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.equal(manifest.display, 'standalone');
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0);
    const sw = fs.readFileSync(swPath, 'utf8');
    assert.match(sw, /self\.addEventListener\('fetch'/);
  });
});
