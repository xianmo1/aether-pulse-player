import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CRYSTAL_TREE_BRANCH_COUNT,
  evalCrystalTreePoint,
} from '../public/js/crystal-tree-math.js';

describe('crystal-tree-math (v2.5.0) 21st GPU particle universe Crystal Prism Tree', () => {
  it('flares trunk radius wider at the roots than at the slender upper stem', () => {
    const [rx, ry, rz] = evalCrystalTreePoint({ layer: 0.10, r0: 0.02, ang: 0 });
    const [mx, my, mz] = evalCrystalTreePoint({ layer: 0.10, r0: 0.65, ang: 0 });
    const rootR = Math.hypot(rx, rz);
    const midR = Math.hypot(mx, mz);
    assert.ok(ry < my, 'Roots must sit strictly below upper stem');
    assert.ok(rootR > midR * 2.0, `Expected root flare (${rootR}) > 2x mid stem (${midR})`);
  });

  it('distributes all 6 radial arching canopy branches symmetrically around the crown', () => {
    assert.equal(CRYSTAL_TREE_BRANCH_COUNT, 6);
    const tips = [];
    for (let b = 0; b < CRYSTAL_TREE_BRANCH_COUNT; b++) {
      const p = evalCrystalTreePoint({ layer: 0.40, r0: 0.98, elev: (b + 0.5) / 6, ang: 0, time: 0 });
      tips.push(p);
      assert.ok(p[1] > 1.2, `Branch ${b} should arch above crown`);
      assert.ok(Math.hypot(p[0], p[2]) > 1.4, `Branch ${b} should reach outward`);
    }
    // Opposing branches (0 vs 3) should sit roughly opposite in XZ
    assert.ok(tips[0][0] * tips[3][0] + tips[0][2] * tips[3][2] < 0);
  });

  it('expands canopy blossoms outward under bass & kick beat impulses while staying finite', () => {
    const rest = evalCrystalTreePoint({ layer: 0.72, r0: 0.8, elev: 0.95, ang: 1.0, bass: 0, beat: 0 });
    const drop = evalCrystalTreePoint({ layer: 0.72, r0: 0.8, elev: 0.95, ang: 1.0, bass: 1.0, beat: 1.0 });
    const restDist = Math.hypot(rest[0], rest[1] - 1.92, rest[2]);
    const dropDist = Math.hypot(drop[0], drop[1] - 1.92, drop[2]);
    assert.ok(dropDist > restDist * 1.45, 'Canopy crown should bloom significantly on bass/beat');
    for (const v of [...rest, ...drop]) assert.ok(Number.isFinite(v));
  });

  it('animates drifting starlight firefly motes smoothly across vertical cycle without NaN', () => {
    const p0 = evalCrystalTreePoint({ layer: 0.95, r0: 0.6, elev: 0.5, ang: 0.7, time: 0 });
    const p1 = evalCrystalTreePoint({ layer: 0.95, r0: 0.6, elev: 0.5, ang: 0.7, time: 2.0 });
    assert.notDeepEqual(p0, p1);
    for (const v of [...p0, ...p1]) assert.ok(Number.isFinite(v) && Math.abs(v) < 6);
  });

  it('handles extreme and missing parameters gracefully without producing NaN', () => {
    const p = evalCrystalTreePoint();
    assert.equal(p.length, 3);
    for (const v of p) assert.ok(Number.isFinite(v));
  });
});
