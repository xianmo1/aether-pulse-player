import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { sampleImagePointCloud } from '../public/js/particle-morph-sampler.js';

describe('cover-pointcloud (v1.7.2) 3D RGB luminance-relief album cover reconstruction', () => {
  it('extrudes bright pixels forward in Z-depth and preserves true RGB color channels', () => {
    // 16x16 synthetic cover: left half deep blue (dim), right half bright warm gold
    const W = 16;
    const H = 16;
    const rgba = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = (y * W + x) * 4;
        if (x < 8) {
          rgba[idx] = 20;
          rgba[idx + 1] = 45;
          rgba[idx + 2] = 160;
          rgba[idx + 3] = 255;
        } else {
          rgba[idx] = 250;
          rgba[idx + 1] = 210;
          rgba[idx + 2] = 90;
          rgba[idx + 3] = 255;
        }
      }
    }

    const maxParticles = 600;
    const res = sampleImagePointCloud(rgba, W, H, maxParticles, {
      cloudRatio: 0.75,
      scale: 1.6,
      reliefDepth: 0.9,
      step: 1,
    });

    assert.equal(res.positions.length, maxParticles * 4);
    assert.equal(res.colors.length, maxParticles * 4);
    assert.equal(res.activeCount, 450);
    assert.equal(res.sampledPixels, W * H);

    let leftZSum = 0, leftN = 0, leftBlueSum = 0;
    let rightZSum = 0, rightN = 0, rightRedSum = 0;
    let haloCount = 0;

    for (let i = 0; i < maxParticles; i++) {
      const off = i * 4;
      const x = res.positions[off + 0];
      const z = res.positions[off + 2];
      const w = res.positions[off + 3];
      const r = res.colors[off + 0];
      const b = res.colors[off + 2];
      if (w === 1.0) {
        if (x < 0) {
          leftZSum += z;
          leftBlueSum += b;
          leftN++;
        } else {
          rightZSum += z;
          rightRedSum += r;
          rightN++;
        }
      } else {
        haloCount++;
      }
    }

    assert.equal(haloCount, 150);
    assert.ok(leftN > 150 && rightN > 150, 'evenly sampled both halves of cover');
    assert.ok(rightZSum / rightN > leftZSum / leftN + 0.35, 'brighter pixels extrude cleanly in Z relief');
    assert.ok(rightRedSum / rightN > 0.85, 'preserves warm red/gold RGB channel');
    assert.ok(leftBlueSum / leftN > 0.55, 'preserves deep blue RGB channel');
  });

  it('handles pitch-black or transparent images safely without NaN', () => {
    const empty = sampleImagePointCloud(new Uint8Array(16 * 16 * 4), 16, 16, 200);
    assert.equal(empty.activeCount, 0);
    assert.equal(empty.sampledPixels, 0);
    assert.ok(empty.positions.every((v) => Number.isFinite(v)));
  });
});
