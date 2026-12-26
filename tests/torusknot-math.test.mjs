import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  evaluateTorusKnotSpine,
  sampleTorusKnotRibbon,
} from '../public/js/torusknot-math.js';

describe('torusknot-math (v2.1.0) 15th particle universe braided 3D Torus Knot Mobius', () => {
  it('forms a closed periodic (3,5) 3D torus knot spine bounded inside the toroidal shell', () => {
    const start = evaluateTorusKnotSpine(0);
    const end = evaluateTorusKnotSpine(Math.PI * 2);
    assert.ok(Math.hypot(start[0] - end[0], start[1] - end[1], start[2] - end[2]) < 1e-9, 'torus knot must close seamlessly');

    let minR = Infinity;
    let maxR = 0;
    for (let i = 0; i < 120; i++) {
      const [x, y, z] = evaluateTorusKnotSpine((i / 120) * Math.PI * 2);
      assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z));
      const radial = Math.hypot(x, z);
      minR = Math.min(minR, radial);
      maxR = Math.max(maxR, radial);
    }
    assert.ok(minR > 0.8 && maxR < 2.1, `expected toroidal annulus [0.8, 2.1], got [${minR.toFixed(2)}, ${maxR.toFixed(2)}]`);
  });

  it('expands Mobius ribbon width with bass energy while remaining finite and centered on spine', () => {
    const quiet = sampleTorusKnotRibbon(0.25, 1.0, { time: 0, bass: 0 });
    const loud = sampleTorusKnotRibbon(0.25, 1.0, { time: 0, bass: 0.9 });
    const spine = evaluateTorusKnotSpine(0.25 * Math.PI * 2);
    const dQuiet = Math.hypot(quiet[0] - spine[0], quiet[1] - spine[1], quiet[2] - spine[2]);
    const dLoud = Math.hypot(loud[0] - spine[0], loud[1] - spine[1], loud[2] - spine[2]);
    assert.ok(dLoud > dQuiet * 1.3, `expected bass-driven Mobius ribbon bloom (${dLoud} vs ${dQuiet})`);
  });
});
