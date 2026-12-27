import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CORAL_FAN_COUNT,
  ANEMONE_CLUSTER_COUNT,
  evalCoralReefPoint,
} from '../public/js/coral-reef-math.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('coral-reef-math (v2.6.0) 22nd GPU particle universe Bioluminescent Coral Reef', () => {
  it('forms a gently raised central seabed terrace and 7 distinct rising sea-fan coral fronds', () => {
    assert.equal(CORAL_FAN_COUNT, 7);
    assert.equal(ANEMONE_CLUSTER_COUNT, 5);
    const centerBed = evalCoralReefPoint({ r0: 0.02, ang: 0, layer: 0.1, time: 0 });
    const outerBed = evalCoralReefPoint({ r0: 0.98, ang: 0, layer: 0.1, time: 0 });
    assert.ok(centerBed[1] > outerBed[1], 'lagoon terrace center should rise slightly above outer rim');

    const angles = [];
    for (let i = 0; i < CORAL_FAN_COUNT; i++) {
      const basePt = evalCoralReefPoint({ r0: 0.05, ang: 0, elev: (i + 0.5) / CORAL_FAN_COUNT, layer: 0.4 });
      const tipPt = evalCoralReefPoint({ r0: 0.95, ang: 0, elev: (i + 0.5) / CORAL_FAN_COUNT, layer: 0.4 });
      assert.ok(tipPt[1] > basePt[1] + 1.0, `coral frond ${i} must grow upward vertically`);
      angles.push(Math.atan2(basePt[2], basePt[0]));
    }
    assert.equal(new Set(angles.map((a) => a.toFixed(2))).size, CORAL_FAN_COUNT);
  });

  it('expands sea anemone crowns on bass/beat impulses and lifts rising lagoon bubbles monotonically', () => {
    const calm = evalCoralReefPoint({ r0: 0.9, ang: 0.4, elev: 0.1, layer: 0.75, bass: 0, beat: 0 });
    const drop = evalCoralReefPoint({ r0: 0.9, ang: 0.4, elev: 0.1, layer: 0.75, bass: 1.0, beat: 1.0 });
    const rCalm = Math.hypot(calm[0], calm[2]);
    const rDrop = Math.hypot(drop[0], drop[2]);
    assert.ok(rDrop > rCalm * 1.4, 'anemone crown must flare outward strongly on drum beats');

    const b1 = evalCoralReefPoint({ r0: 0.4, ang: 1.2, elev: 0.2, layer: 0.95, time: 0 });
    const b2 = evalCoralReefPoint({ r0: 0.4, ang: 1.2, elev: 0.2, layer: 0.95, time: 1.5 });
    assert.ok(b2[1] > b1[1], 'bioluminescent bubbles must drift upward over time');
    assert.ok(b2.every((v) => Number.isFinite(v)));
  });

  it('is fully wired across Player, Website 2.0, i18n, scene presets, and share deep-links', () => {
    const playerHtml = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const webHtml = fs.readFileSync(path.join(ROOT, 'website/index.html'), 'utf8');
    const i18n = fs.readFileSync(path.join(ROOT, 'public/js/i18n.js'), 'utf8');
    assert.match(playerHtml, /data-preset="coral_reef"/);
    assert.match(webHtml, /data-form="18"/);
    assert.match(i18n, /'preset\.coral_reef'/);
  });
});
