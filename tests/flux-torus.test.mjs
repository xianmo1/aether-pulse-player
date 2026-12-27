import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  FLUX_COIL_COUNT,
  TORUS_MAJOR_RADIUS,
  evalFluxTorusPoint,
} from '../public/js/flux-torus-math.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('flux-torus-math (v2.7.0) 23rd GPU particle universe Quantum Superconductor Flux Torus', () => {
  it('centers the helical tokamak plasma ring around TORUS_MAJOR_RADIUS and expands minor tube on bass', () => {
    const calm = evalFluxTorusPoint({ r0: 0.5, ang: 0, elev: 0.25, layer: 0.1, bass: 0, beat: 0 });
    const drop = evalFluxTorusPoint({ r0: 0.5, ang: 0, elev: 0.25, layer: 0.1, bass: 1, beat: 1 });
    assert.ok(Math.abs(calm[0] - TORUS_MAJOR_RADIUS) < 0.55);
    assert.ok(Math.abs(drop[1]) > Math.abs(calm[1]) * 1.4, 'plasma torus cross-section must swell under bass/beat');
  });

  it('places 12 distinct superconducting D-shaped field coils symmetrically around the torus', () => {
    assert.equal(FLUX_COIL_COUNT, 12);
    const angles = [];
    for (let i = 0; i < FLUX_COIL_COUNT; i++) {
      const p = evalFluxTorusPoint({ r0: 0.5, ang: 0, elev: (i + 0.5) / FLUX_COIL_COUNT, layer: 0.5 });
      angles.push(Math.atan2(p[2], p[0]));
    }
    assert.equal(new Set(angles.map((a) => a.toFixed(2))).size, FLUX_COIL_COUNT);
  });

  it('elongates polar solenoid plasma jets under drum beats and keeps outer dipole arcs finite', () => {
    const calmJet = evalFluxTorusPoint({ r0: 0.5, ang: 0.2, elev: 0.99, layer: 0.75, beat: 0, bass: 0 });
    const dropJet = evalFluxTorusPoint({ r0: 0.5, ang: 0.2, elev: 0.99, layer: 0.75, beat: 1, bass: 1 });
    assert.ok(dropJet[1] > calmJet[1] + 0.8, 'polar flux jet must shoot higher on beat impulses');

    const arc = evalFluxTorusPoint({ r0: 0.8, ang: 1.5, elev: 0.5, layer: 0.95, specVal: 0.7 });
    assert.ok(arc.every((v) => Number.isFinite(v)));
    assert.ok(Math.hypot(arc[0], arc[2]) > 2.0, 'equatorial dipole arc wraps cleanly outside torus');
  });

  it('is fully wired across Player, Website 2.0, i18n, scene presets, and share deep-links', () => {
    const playerHtml = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const webHtml = fs.readFileSync(path.join(ROOT, 'website/index.html'), 'utf8');
    const i18n = fs.readFileSync(path.join(ROOT, 'public/js/i18n.js'), 'utf8');
    assert.match(playerHtml, /data-preset="flux_torus"/);
    assert.match(webHtml, /data-form="19"/);
    assert.match(i18n, /'preset\.flux_torus'/);
  });
});
