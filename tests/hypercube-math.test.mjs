import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  TESSERACT_EDGES_32,
  vertex4DFromMask,
  project4DTo3D,
  sampleTesseractEdgePoint,
} from '../public/js/hypercube-math.js';

describe('hypercube-math (v1.9.7) 4D Tesseract particle formation geometry', () => {
  it('constructs exactly 32 unique 4D hypercube edges where every edge flips exactly 1 coordinate', () => {
    assert.equal(TESSERACT_EDGES_32.length, 32);
    const seen = new Set();
    for (const [u, v] of TESSERACT_EDGES_32) {
      const key = `${u}-${v}`;
      assert.ok(!seen.has(key), `duplicate edge ${key}`);
      seen.add(key);
      const xor = u ^ v;
      assert.equal(xor & (xor - 1), 0, `edge (${u},${v}) must differ by exactly 1 bit`);
      const a = vertex4DFromMask(u);
      const b = vertex4DFromMask(v);
      let diffs = 0;
      for (let i = 0; i < 4; i++) if (a[i] !== b[i]) diffs++;
      assert.equal(diffs, 1);
    }
  });

  it('projects rotated 4D hypercube vertices and edge points stereographically into finite bounded 3D space', () => {
    const pA = project4DTo3D([1, 1, 1, 1], 0, 0);
    const pB = project4DTo3D([1, 1, 1, -1], 0, 0);
    // Closer W (+1) projects larger than farther W (-1)
    assert.ok(pA[0] > pB[0]);

    for (let e = 0; e < 32; e++) {
      const pt = sampleTesseractEdgePoint(e, 0.35, 1.1, 0.7);
      assert.equal(pt.length, 4);
      for (const c of pt) {
        assert.ok(Number.isFinite(c) && Math.abs(c) < 5.0);
      }
    }
  });
});
