import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  MOBILE_NAV_TABS,
  computeMobileLayoutBudget,
  computeSpatialLyricOffset,
} from '../public/js/mobile-layout.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('mobile-layout & HarmonyOS window timing (ui-revolution Batch 4)', () => {
  it('computes non-overlapping vertical layout budgets across 430x932, 390x844, and 360x800', () => {
    assert.deepEqual(
      MOBILE_NAV_TABS.map((t) => t.id),
      ['home', 'library', 'search', 'me']
    );

    for (const [vw, vh, st, sb] of [
      [430, 932, 47, 34],
      [390, 844, 47, 34],
      [360, 800, 28, 16],
    ]) {
      const b = computeMobileLayoutBudget(vw, vh, { safeTop: st, safeBottom: sb });
      assert.equal(b.hasOverlap, false, `unexpected overlap at ${vw}x${vh}`);
      assert.ok(b.coverWellSize >= 200, `cover too small at ${vw}x${vh}: ${b.coverWellSize}`);
      assert.ok(b.stageHeight >= 450, `stageHeight too short at ${vw}x${vh}: ${b.stageHeight}`);
      assert.ok(b.topBarBottom < b.stageTop);
      assert.ok(b.stageBottom <= b.dockTop);
      assert.ok(b.dockBottom <= b.navTop);
    }
  });

  it('prevents wrapped active 3D lyrics & subtitles from overlapping the next line below', () => {
    // Single-line active lyric keeps canonical 100px stride
    assert.equal(computeSpatialLyricOffset(0, { baseStep: 100, activeHeight: 56 }), 0);
    assert.equal(computeSpatialLyricOffset(-1, { baseStep: 100, activeHeight: 56 }), -100);
    assert.equal(computeSpatialLyricOffset(1, { baseStep: 100, activeHeight: 56 }), 100);

    // Wrapped 2-line active lyric + subtitle (112px tall) pushes offset=1 safely past activeBottom
    const nextY = computeSpatialLyricOffset(1, { baseStep: 100, activeHeight: 112, baseLineHeight: 56 });
    assert.ok(nextY >= 166, `expected wrapped next line pushed >= 166px, got ${nextY}`);
    assert.equal(computeSpatialLyricOffset(-1, { baseStep: 100, activeHeight: 112, baseLineHeight: 56 }), -100);
  });

  it('sequences HarmonyOS EntryAbility dark background & loadContent cleanly and expands Index.ets safe area', () => {
    const entrySrc = fs.readFileSync(
      path.join(ROOT, 'harmonyos/entry/src/main/ets/entryability/EntryAbility.ets'),
      'utf8'
    );
    const indexSrc = fs.readFileSync(
      path.join(ROOT, 'harmonyos/entry/src/main/ets/pages/Index.ets'),
      'utf8'
    );

    assert.match(entrySrc, /win\.setWindowLayoutFullScreen\(true\)/);
    assert.match(entrySrc, /win\.setWindowBackgroundColor\('#060914'\)/);
    assert.match(entrySrc, /try\s*\{\s*win\.setWindowDecorVisible\(false\);\s*\}\s*catch/);
    assert.match(entrySrc, /this\.hideWindowDecor\(win,\s*'pre-load'\)/);
    assert.match(entrySrc, /this\.hideWindowDecor\(win,\s*'post-load'\)/);
    assert.match(entrySrc, /win\.on\('avoidAreaChange'/);

    const getMainIdx = entrySrc.indexOf('windowStage.getMainWindow(');
    const applyIdx = entrySrc.indexOf('this.applyDarkEdgeToEdge(win)');
    const loadCallIdx = entrySrc.indexOf('loadMainContent(win)');
    assert.ok(getMainIdx > 0 && applyIdx > getMainIdx && loadCallIdx > applyIdx,
      'EntryAbility must apply dark edge-to-edge before calling loadMainContent(win)');
    assert.match(entrySrc, /windowStage\.loadContent\('pages\/Index'/);

    assert.match(indexSrc, /\.expandSafeArea\(\[SafeAreaType\.SYSTEM\],\s*\[SafeAreaEdge\.TOP,\s*SafeAreaEdge\.BOTTOM\]\)/);
    assert.match(indexSrc, /@Watch\('onSafeInsetChange'\)/);
  });

  it('coordinates mobile CSS bands, 35vh bottom morph sheet, and real drawer wiring in ui-revolution', () => {
    const css = fs.readFileSync(path.join(ROOT, 'public/ui-revolution.css'), 'utf8');
    const js = fs.readFileSync(path.join(ROOT, 'public/js/ui-revolution.js'), 'utf8');

    assert.match(css, /\.ap-mobile-bottom-nav\s*\{[\s\S]*z-index:\s*50/);
    assert.match(css, /#playerDock\s*\{[\s\S]*bottom:\s*calc\(68px \+ var\(--safe-bottom\)\)/);
    assert.match(css, /#morphDrawer\s*\{[\s\S]*max-height:\s*min\(35vh,/);
    assert.match(css, /#libraryDrawer\s*\{[\s\S]*bottom:\s*calc\(68px \+ var\(--safe-bottom\)\)/);
    assert.match(js, /window\.__AETHER_MOBILE_STATE__/);
    assert.match(js, /openLibraryTab\('playlists'\)/);
    assert.match(js, /openLibraryTab\('custom'\)/);
  });
});
