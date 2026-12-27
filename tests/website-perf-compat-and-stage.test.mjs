import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { expandBins16To64, parseStageSyncPacket } from '../public/js/stage-sync-bridge.js';

describe('website GPU hot-loop, Safari <16 roundRect elimination & stage-sync zero-GC (v2.9.16)', () => {
  it('reuses caller Float32Array in expandBins16To64 & parseStageSyncPacket with zero heap churn', () => {
    const scratch = new Float32Array(64);
    const out = expandBins16To64([0, 0.5, 1, 0.5], scratch);
    assert.equal(out, scratch, 'Expected expandBins16To64 to reuse supplied Float32Array');
    assert.equal(out[0], 0);
    assert.ok(out[63] > 0.49 && out[63] < 0.51);

    const parsed = parseStageSyncPacket({ v: 2, metrics: { bins16: [0.2, 0.8] } }, scratch);
    assert.equal(parsed.metrics.bins64, scratch);
    assert.ok(Math.abs(parsed.metrics.bins64[0] - 0.2) < 1e-5);
    assert.ok(Math.abs(parsed.metrics.bins64[63] - 0.8) < 1e-5);
  });

  it('removes all browser-breaking ctx.roundRect calls across website/ & public/js/', () => {
    const files = [
      'website/widgets.js',
      'website/main.js',
      ...fs.readdirSync(path.resolve('public/js')).filter((f) => f.endsWith('.js')).map((f) => `public/js/${f}`),
    ];
    for (const f of files) {
      const src = fs.readFileSync(path.resolve(f), 'utf8');
      assert.doesNotMatch(src, /\.roundRect\(/, `Found Safari <16 incompatible ctx.roundRect() in ${f}`);
    }
  });

  it('hoists website WebGL2 render passes off render() and gates terrain uploads on formation #6', () => {
    const src = fs.readFileSync(path.resolve('website/webgl-stage.js'), 'utf8');
    assert.match(src, /_drawParts\(gl,/);
    assert.match(src, /_drawNebula\(gl,/);
    assert.doesNotMatch(src, /const drawParts = \(\) =>/);
    assert.doesNotMatch(src, /const drawNebula = \(\) =>/);
    assert.match(src, /const terrainActive = this\.formA === 6 \|\| this\.formB === 6;/);
  });
});
