import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  TILT_LOW_FREQ_HZ,
  TILT_HIGH_FREQ_HZ,
  TILT_MAX_DB,
  clampTiltDb,
  computeBaxandallTiltParams,
} from '../public/js/master-tone.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('master-tone (v2.8.2) studio Baxandall single-knob tone tilt equalizer', () => {
  it('snaps near-zero deadzone cleanly to unity bypass and clamps extremes safely at ±6 dB', () => {
    const flat = computeBaxandallTiltParams(0.08);
    assert.equal(flat.tiltDb, 0);
    assert.equal(flat.lowGainDb, 0);
    assert.equal(flat.highGainDb, 0);
    assert.equal(flat.label, '平直 0.0dB');
    assert.equal(clampTiltDb(NaN), 0);
    assert.equal(clampTiltDb(99), TILT_MAX_DB);
    assert.equal(clampTiltDb(-99), -TILT_MAX_DB);
  });

  it('pivots low-shelf and high-shelf strictly symmetrically for Analog Warmth and Crystal Air', () => {
    const warm = computeBaxandallTiltParams(-3.5);
    assert.equal(warm.lowFreqHz, TILT_LOW_FREQ_HZ);
    assert.equal(warm.highFreqHz, TILT_HIGH_FREQ_HZ);
    assert.equal(warm.lowGainDb, 3.5);
    assert.equal(warm.highGainDb, -3.5);
    assert.match(warm.label, /温暖/);

    const air = computeBaxandallTiltParams(4.0);
    assert.equal(air.lowGainDb, -4.0);
    assert.equal(air.highGainDb, 4.0);
    assert.match(air.label, /通透/);
    assert.equal(air.lowGainDb + air.highGainDb, 0, 'tilt shelves must stay strictly zero-sum');
  });

  it('is wired into audio-engine.js, public/index.html (#tiltSlider), and app.js', () => {
    const eng = fs.readFileSync(path.join(ROOT, 'public/js/audio-engine.js'), 'utf8');
    const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const appJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    assert.match(eng, /setToneTiltDb\(/);
    assert.match(html, /id="tiltSlider"/);
    assert.match(appJs, /setToneTiltDb/);
  });
});
