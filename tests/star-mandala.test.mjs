import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  MANDALA_PETAL_FOLD,
  MANDALA_ORB_COUNT,
  evalStarMandalaPoint,
} from '../public/js/star-mandala-math.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('star-mandala-math (v2.9.0 — 100th Test Suite!) 25th GPU universe Celestial Star Mandala', () => {
  it('forms a 9-fold rose-curve mandala core with periodic maxima every 2pi/9 radians', () => {
    assert.equal(MANDALA_PETAL_FOLD, 9);
    const crest0 = evalStarMandalaPoint({ r0: 0.9, ang: 0, layer: 0.1, time: 0 });
    const trough = evalStarMandalaPoint({ r0: 0.9, ang: Math.PI / 9, layer: 0.1, time: 0 });
    const crest1 = evalStarMandalaPoint({ r0: 0.9, ang: (2 * Math.PI) / 9, layer: 0.1, time: 0 });
    const rC0 = Math.hypot(crest0[0], crest0[1]);
    const rTr = Math.hypot(trough[0], trough[1]);
    const rC1 = Math.hypot(crest1[0], crest1[1]);
    assert.ok(rC0 > rTr * 10, 'rose crest must vastly exceed trough radius');
    assert.ok(Math.abs(rC0 - rC1) < 1e-4, 'adjacent 9-fold rose petals must match identically');
  });

  it('expands the mandala core radially under bass and beat impulses', () => {
    const calm = evalStarMandalaPoint({ r0: 0.8, ang: 0, layer: 0.1, bass: 0, beat: 0 });
    const drop = evalStarMandalaPoint({ r0: 0.8, ang: 0, layer: 0.1, bass: 1, beat: 1 });
    assert.ok(Math.hypot(drop[0], drop[1]) > Math.hypot(calm[0], calm[1]) * 1.4);
  });

  it('places 9 distinct planetary orb jewels evenly around the celestial mandala ring', () => {
    assert.equal(MANDALA_ORB_COUNT, 9);
    const angles = [];
    for (let i = 0; i < MANDALA_ORB_COUNT; i++) {
      const p = evalStarMandalaPoint({ r0: 0.01, ang: 0, elev: (i + 0.5) / MANDALA_ORB_COUNT, layer: 0.45, time: 0 });
      angles.push(Math.atan2(p[1], p[0]));
    }
    assert.equal(new Set(angles.map((a) => a.toFixed(2))).size, MANDALA_ORB_COUNT);
  });

  it('keeps outer 18-fold rosette halo outside the inner core and responds to FFT spectrum energy', () => {
    const quiet = evalStarMandalaPoint({ r0: 0.5, ang: Math.PI / 18, elev: 0.5, layer: 0.75, specVal: 0 });
    const loud = evalStarMandalaPoint({ r0: 0.5, ang: Math.PI / 18, elev: 0.5, layer: 0.75, specVal: 1 });
    const rQ = Math.hypot(quiet[0], quiet[1]);
    const rL = Math.hypot(loud[0], loud[1]);
    assert.ok(rQ > 2.1, `rosette halo should wrap outside inner core, got ${rQ}`);
    assert.ok(rL > rQ * 1.15, 'rosette halo must breathe outward with FFT energy');
  });

  it('lifts background stardust filaments monotonically and keeps all outputs finite', () => {
    const f1 = evalStarMandalaPoint({ r0: 0.5, ang: 1.0, elev: 0.2, layer: 0.95, time: 0 });
    const f2 = evalStarMandalaPoint({ r0: 0.5, ang: 1.0, elev: 0.2, layer: 0.95, time: 2.0 });
    assert.ok(f2[1] > f1[1], 'ascending stardust filaments must rise over time');
    assert.ok(f2.every((v) => Number.isFinite(v)));
  });

  it('is fully wired across Player, Website 2.0 (#21), i18n, scene presets, and >=2.8.0 version.json', () => {
    const playerHtml = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const webHtml = fs.readFileSync(path.join(ROOT, 'website/index.html'), 'utf8');
    const i18n = fs.readFileSync(path.join(ROOT, 'public/js/i18n.js'), 'utf8');
    const ver = JSON.parse(fs.readFileSync(path.join(ROOT, 'website/version.json'), 'utf8'));
    assert.match(playerHtml, /data-preset="star_mandala"/);
    assert.match(webHtml, /data-form="21"/);
    assert.match(i18n, /'preset\.star_mandala'/);
    assert.match(ver.version, /^(?:2\.(?:[8-9]|[1-9]\d+)|[3-9]\.\d+)\.\d+/);
  });
});
