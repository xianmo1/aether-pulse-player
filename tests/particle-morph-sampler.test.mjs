import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeLyricForSculpt,
  computeLyricMorphPhase,
  sampleMaskPoints,
} from '../public/js/particle-morph-sampler.js';

describe('particle-morph-sampler (v1.7.1) lyric Chinese contour sculpting', () => {
  it('normalizes lyric lines cleanly by removing timestamps/brackets and clamping length', () => {
    assert.equal(normalizeLyricForSculpt('[00:12.34]《星云律动》在夜空绽放'), '星云律动在夜空绽放');
    assert.equal(normalizeLyricForSculpt('   '), '');
    const longLine = '一二三四五六七八九十甲乙丙丁戊己庚辛';
    assert.equal(Array.from(normalizeLyricForSculpt(longLine, 12)).length, 12);
  });

  it('transitions smoothly through gather -> hold -> disperse phases across lyric progress', () => {
    const start = computeLyricMorphPhase(0.0);
    assert.equal(start.phase, 'gather');
    assert.equal(start.strength, 0);
    assert.equal(start.disperse, 0);

    const midGather = computeLyricMorphPhase(0.11);
    assert.equal(midGather.phase, 'gather');
    assert.ok(midGather.strength > 0.5 && midGather.strength < 1.0);

    const hold = computeLyricMorphPhase(0.5);
    assert.equal(hold.phase, 'hold');
    assert.equal(hold.strength, 1.0);
    assert.equal(hold.disperse, 0);

    const disperseMid = computeLyricMorphPhase(0.9);
    assert.equal(disperseMid.phase, 'disperse');
    assert.ok(disperseMid.disperse > 0.4 && disperseMid.disperse < 0.7);
    assert.ok(disperseMid.strength < 0.7);

    const end = computeLyricMorphPhase(1.0);
    assert.equal(end.phase, 'disperse');
    assert.equal(end.disperse, 1.0);
    assert.ok(end.strength <= 0.1);
  });

  it('samples opaque glyph strokes evenly into 3D morph targets while preserving ambient nebula halo', () => {
    // Build synthetic 40x20 alpha mask with a bold horizontal + vertical cross stroke ("十")
    const W = 40;
    const H = 20;
    const mask = new Uint8Array(W * H);
    for (let x = 8; x < 32; x++) mask[10 * W + x] = 255;
    for (let y = 2; y < 18; y++) mask[y * W + 20] = 255;

    const maxParticles = 1000;
    const res = sampleMaskPoints(mask, W, H, maxParticles, {
      stride: 1,
      sculptRatio: 0.35,
      scaleX: 2.0,
      scaleY: 0.8,
      yOffset: 0.3,
      step: 1,
    });

    assert.equal(res.buffer.length, maxParticles * 4);
    assert.equal(res.activeCount, 350);
    assert.ok(res.sampledPixels >= 35);

    // Sculpted particles (0..349) have w=1.0 and bounded coordinates; remaining halo particles have w=0
    let sculptedFlagged = 0;
    let haloFlagged = 0;
    for (let i = 0; i < maxParticles; i++) {
      const x = res.buffer[i * 4 + 0];
      const y = res.buffer[i * 4 + 1];
      const w = res.buffer[i * 4 + 3];
      if (w === 1.0) {
        sculptedFlagged++;
        assert.ok(Math.abs(x) <= 2.1, `x=${x} within bounds`);
        assert.ok(y >= -0.6 && y <= 1.2, `y=${y} within bounds`);
      } else {
        haloFlagged++;
      }
    }
    assert.equal(sculptedFlagged, 350);
    assert.equal(haloFlagged, 650);

    // Empty mask safely returns activeCount = 0 with zero NaN
    const empty = sampleMaskPoints(new Uint8Array(W * H), W, H, 100, { stride: 1 });
    assert.equal(empty.activeCount, 0);
  });
});
