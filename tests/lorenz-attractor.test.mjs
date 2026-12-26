import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  rk4LorenzStep,
  integrateLorenzTrajectory,
} from '../public/js/lorenz-attractor.js';

describe('lorenz-attractor (v2.0.5) 14th particle universe RK4 chaos butterfly', () => {
  it('stays bounded on the strange attractor manifold and visits both left & right butterfly wings', () => {
    const pts = integrateLorenzTrajectory(1500, { dt: 0.009 });
    assert.equal(pts.length, 4500);
    let leftCount = 0;
    let rightCount = 0;
    for (let i = 0; i < 1500; i++) {
      const x = pts[i * 3 + 0];
      const y = pts[i * 3 + 1];
      const z = pts[i * 3 + 2];
      assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z));
      assert.ok(Math.abs(x) < 4 && Math.abs(y) < 4 && Math.abs(z) < 4);
      if (x < -0.4) leftCount++;
      if (x > 0.4) rightCount++;
    }
    assert.ok(leftCount > 100 && rightCount > 100, `expected both chaos wings visited (L=${leftCount}, R=${rightCount})`);
  });

  it('exhibits sensitive dependence on initial conditions (chaos butterfly divergence)', () => {
    let a = [1.0, 1.0, 20.0];
    let b = [1.0001, 1.0, 20.0];
    for (let i = 0; i < 1800; i++) {
      a = rk4LorenzStep(a, 0.01);
      b = rk4LorenzStep(b, 0.01);
    }
    const dist = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    assert.ok(dist > 1.0, `expected chaotic divergence > 1.0, got ${dist}`);
  });
});
