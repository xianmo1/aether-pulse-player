import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  classifyCoverAspect,
  computeCoverDisplayBox,
  computeDesktopStageClearance,
} from '../public/js/cover-layout.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('cover-showcase (ui-revolution Batch 3) full 1:1 cover, aspect safety & #fxRail clearance', () => {
  it('classifies square, portrait, landscape & invalid dimensions accurately', () => {
    assert.equal(classifyCoverAspect(500, 500), 'square');
    assert.equal(classifyCoverAspect(400, 410), 'square');
    assert.equal(classifyCoverAspect(400, 600), 'portrait');
    assert.equal(classifyCoverAspect(600, 900), 'portrait');
    assert.equal(classifyCoverAspect(800, 450), 'landscape');
    assert.equal(classifyCoverAspect(1200, 675), 'landscape');
    assert.equal(classifyCoverAspect(0, 0), 'square');
  });

  it('computes unclipped contain display boxes across square, portrait & landscape covers', () => {
    const sq = computeCoverDisplayBox(300, 500, 500);
    assert.equal(sq.mode, 'square');
    assert.equal(sq.width, 300);
    assert.equal(sq.height, 300);
    assert.equal(sq.croppedRatio, 0);
    assert.equal(sq.needsAmbientFill, false);

    const pt = computeCoverDisplayBox(300, 400, 600);
    assert.equal(pt.mode, 'portrait');
    assert.equal(pt.height, 300);
    assert.equal(pt.width, 200);
    assert.equal(pt.offsetX, 50);
    assert.equal(pt.offsetY, 0);
    assert.equal(pt.croppedRatio, 0);
    assert.equal(pt.needsAmbientFill, true);

    const ls = computeCoverDisplayBox(300, 800, 450);
    assert.equal(ls.mode, 'landscape');
    assert.equal(ls.width, 300);
    assert.ok(ls.height > 168 && ls.height < 169);
    assert.ok(ls.offsetY > 65 && ls.offsetY < 66);
    assert.equal(ls.croppedRatio, 0);
    assert.equal(ls.needsAmbientFill, true);
  });

  it('guarantees generous clearance between narrowed #fxRail and .lyrics-viewport at 1440px and 1024px', () => {
    const d1440 = computeDesktopStageClearance(1440);
    assert.equal(d1440.overlapping, false);
    assert.equal(d1440.fxRailRight, 212);
    assert.equal(d1440.effectiveStageLeft, 264);
    assert.ok(d1440.gapPx >= 40, `expected gapPx >= 40 at 1440px, got ${d1440.gapPx}`);

    const d1024 = computeDesktopStageClearance(1024);
    assert.equal(d1024.overlapping, false);
    assert.equal(d1024.fxRailRight, 200);
    assert.equal(d1024.effectiveStageLeft, 260);
    assert.ok(d1024.gapPx >= 44, `expected gapPx >= 44 at 1024px, got ${d1024.gapPx}`);
  });

  it('separates #coverTopPill and #coverMeta outside #coverWell and enforces contain/1:1/wrap CSS rules', () => {
    const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const css = fs.readFileSync(path.join(ROOT, 'public/ui-revolution.css'), 'utf8');
    const js = fs.readFileSync(path.join(ROOT, 'public/js/ui-revolution.js'), 'utf8');

    const pillIdx = html.indexOf('id="coverTopPill"');
    const wellOpenIdx = html.indexOf('id="coverWell"');
    const ambientIdx = html.indexOf('id="stageCoverAmbient"');
    const wellImgIdx = html.indexOf('id="stageCoverImg"');
    const metaIdx = html.indexOf('id="coverMeta"');

    assert.ok(pillIdx > 0 && pillIdx < wellOpenIdx, '#coverTopPill must sit before #coverWell');
    assert.ok(ambientIdx > wellOpenIdx && ambientIdx < wellImgIdx, '#stageCoverAmbient must sit inside #coverWell before #stageCoverImg');
    assert.ok(metaIdx > wellImgIdx, '#coverMeta must sit after #coverWell artwork');

    for (const id of [
      'btnCrossMatch',
      'btnOpenCurrentAlbum',
      'btnAddCurrentToCustom',
      'btnStageStudio',
      'btnBurstNow',
    ]) {
      assert.match(html, new RegExp(`id="${id}"`), `missing cover action button #${id}`);
    }

    assert.match(css, /#fxRail\s*\{[^}]*width:\s*196px/s);
    assert.match(css, /#fxRail\s*\{[^}]*width:\s*184px/s);
    assert.match(css, /\.lyrics-viewport\s*\{[^}]*left:\s*248px;[^}]*padding-left:\s*16px/s);
    assert.match(css, /\.lyrics-viewport\s*\{[^}]*left:\s*248px;[^}]*padding-left:\s*12px/s);
    assert.match(css, /#coverWell\s*\{[^}]*aspect-ratio:\s*1\s*\/\s*1\s*!important/s);
    assert.match(css, /#stageCoverImg\s*\{[^}]*object-fit:\s*contain\s*!important/s);
    assert.match(css, /\.cover-top-pill\s*\{[^}]*backdrop-filter:\s*none\s*!important/s);
    assert.match(css, /#coverShowcase\s+\.cover-meta-actions\s*\{[^}]*flex-wrap:\s*wrap/s);
    assert.match(css, /#coverShowcase\s+\.cover-meta-actions\s+\.cover-ghost-btn\s*\{[^}]*backdrop-filter:\s*none\s*!important/s);

    assert.match(js, /setupCoverShowcase/);
    assert.match(js, /window\.__AETHER_COVER_STATE__/);
  });
});
