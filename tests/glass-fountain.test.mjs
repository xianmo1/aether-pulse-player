import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  FOUNTAIN_ARC_COUNT,
  FOUNTAIN_BASIN_Y,
  evalGlassFountainPoint,
} from '../public/js/glass-fountain-math.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('glass-fountain-math (v2.8.0) 24th GPU particle universe Prismatic Glass Fountain', () => {
  it('surges the central crystal spire higher on bass and beat impulses', () => {
    const calmTop = evalGlassFountainPoint({ r0: 0.5, ang: 0, elev: 0.99, layer: 0.1, bass: 0, beat: 0 });
    const dropTop = evalGlassFountainPoint({ r0: 0.5, ang: 0, elev: 0.99, layer: 0.1, bass: 1, beat: 1 });
    assert.ok(dropTop[1] > calmTop[1] + 0.85, 'central fountain spire must surge higher on drum beats');
  });

  it('distributes 8 symmetric ballistic parabolic liquid-light fountain arcs around the azimuth', () => {
    assert.equal(FOUNTAIN_ARC_COUNT, 8);
    const angles = [];
    for (let i = 0; i < FOUNTAIN_ARC_COUNT; i++) {
      const p = evalGlassFountainPoint({ r0: 0.5, ang: 0, elev: (i + 0.5) / FOUNTAIN_ARC_COUNT, layer: 0.4, time: 0 });
      angles.push(Math.atan2(p[2], p[0]));
      assert.ok(p[1] >= FOUNTAIN_BASIN_Y, 'parabolic arc must not sink below basin floor');
    }
    assert.equal(new Set(angles.map((a) => a.toFixed(2))).size, FOUNTAIN_ARC_COUNT);
  });

  it('follows true ballistic rise-then-fall parabolic altitude along flight fraction s', () => {
    const pLaunch = evalGlassFountainPoint({ r0: 0.05, ang: 0, elev: 0.06, layer: 0.4, time: 0 });
    const pApex = evalGlassFountainPoint({ r0: 0.38, ang: 0, elev: 0.06, layer: 0.4, time: 0 });
    const pDrop = evalGlassFountainPoint({ r0: 0.95, ang: 0, elev: 0.06, layer: 0.4, time: 0 });
    assert.ok(pApex[1] > pLaunch[1], 'ballistic arc must rise toward apex after launch');
    assert.ok(pApex[1] > pDrop[1] + 0.8, 'ballistic arc must cascade downward after apex');
  });

  it('raises splash crown on beats and keeps floating refractive mist droplets strictly finite', () => {
    const calmSplash = evalGlassFountainPoint({ r0: 0.51, ang: 0.5, elev: 1.0, layer: 0.75, time: 0, beat: 0 });
    const beatSplash = evalGlassFountainPoint({ r0: 0.51, ang: 0.5, elev: 1.0, layer: 0.75, time: 0, beat: 1.0 });
    assert.ok(beatSplash[1] > calmSplash[1] + 0.25, 'impact splash crown must jump upward on beats');

    const mist = evalGlassFountainPoint({ r0: 0.6, ang: 2.1, elev: 0.4, layer: 0.95, time: 3.2, specVal: 0.6 });
    assert.ok(mist.every((v) => Number.isFinite(v)));
  });

  it('is fully wired across Player, Website 2.0 (#20), i18n, scene presets, and share deep-links', () => {
    const playerHtml = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const webHtml = fs.readFileSync(path.join(ROOT, 'website/index.html'), 'utf8');
    const i18n = fs.readFileSync(path.join(ROOT, 'public/js/i18n.js'), 'utf8');
    assert.match(playerHtml, /data-preset="glass_fountain"/);
    assert.match(webHtml, /data-form="20"/);
    assert.match(i18n, /'preset\.glass_fountain'/);
  });
});
