import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PARTICLE_PRESETS } from '../public/js/particle-engine.js';
import {
  DEFAULT_RECENT_MORPHS,
  MORPH_GROUPS,
  MORPH_ITEMS,
  filterMorphItems,
  getMorphGridColumns,
  pushRecentMorph,
  toggleFavoriteMorph,
} from '../public/js/morph-catalog.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('morph-drawer (ui-revolution Batch 2) catalog parity, filtering & DOM/CSS discipline', () => {
  it('maintains exact 25/25 bijection across morph-catalog.js, PARTICLE_PRESETS, and public/index.html (9+7+9)', () => {
    assert.equal(MORPH_ITEMS.length, 25);
    assert.equal(PARTICLE_PRESETS.length, 25);
    assert.deepEqual(
      MORPH_GROUPS.map((g) => g.id),
      ['cosmos', 'terrain', 'fluid']
    );

    const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const htmlIds = [...html.matchAll(/data-preset="([^"]+)"/g)].map((m) => m[1]);
    const catalogIds = MORPH_ITEMS.map((m) => m.id);
    const engineIds = PARTICLE_PRESETS.map((p) => p.id);

    assert.equal(new Set(catalogIds).size, 25, 'duplicate IDs in MORPH_ITEMS');
    assert.deepEqual([...catalogIds].sort(), [...engineIds].sort());
    assert.deepEqual([...catalogIds].sort(), [...htmlIds].sort());

    assert.equal(MORPH_ITEMS.filter((m) => m.group === 'cosmos').length, 9);
    assert.equal(MORPH_ITEMS.filter((m) => m.group === 'terrain').length, 7);
    assert.equal(MORPH_ITEMS.filter((m) => m.group === 'fluid').length, 9);
    assert.equal(DEFAULT_RECENT_MORPHS.length, 5);
  });

  it('filters by Chinese name, English id, pinyin initials, group label, and favoritesOnly', () => {
    assert.deepEqual(
      filterMorphItems('曼陀罗').map((m) => m.id),
      ['star_mandala']
    );
    assert.deepEqual(
      filterMorphItems('aurora').map((m) => m.id),
      ['aurora_curtain']
    );
    assert.deepEqual(
      filterMorphItems('lzmf').map((m) => m.id),
      ['tesseract']
    );
    assert.equal(filterMorphItems('地形').length, 7);
    assert.deepEqual(
      filterMorphItems('', { favoritesOnly: true, favoriteIds: ['saturn', 'lotus'] }).map((m) => m.id),
      ['saturn', 'lotus']
    );
    assert.deepEqual(
      filterMorphItems('星', { favoritesOnly: true, favoriteIds: ['saturn', 'dna'] }).map((m) => m.id),
      ['saturn']
    );
  });

  it('deduplicates MRU recent list capped at 5 and toggles favorites cleanly', () => {
    const r1 = pushRecentMorph(['supernova', 'galaxy', 'terrain', 'aurora_curtain', 'star_mandala'], 'lotus', 5);
    assert.deepEqual(r1, ['lotus', 'supernova', 'galaxy', 'terrain', 'aurora_curtain']);

    const r2 = pushRecentMorph(r1, 'terrain', 5);
    assert.deepEqual(r2, ['terrain', 'lotus', 'supernova', 'galaxy', 'aurora_curtain']);

    const r3 = pushRecentMorph(r2, 'does_not_exist', 5);
    assert.deepEqual(r3, r2);

    let favs = toggleFavoriteMorph([], 'saturn');
    assert.deepEqual(favs, ['saturn']);
    favs = toggleFavoriteMorph(favs, 'dna');
    assert.deepEqual(favs, ['saturn', 'dna']);
    favs = toggleFavoriteMorph(favs, 'saturn');
    assert.deepEqual(favs, ['dna']);
    assert.deepEqual(toggleFavoriteMorph(favs, 'invalid_id'), ['dna']);
  });

  it('returns responsive grid column counts 6 / 5 / 4 / 3 across viewport tiers', () => {
    assert.equal(getMorphGridColumns(1920), 6);
    assert.equal(getMorphGridColumns(1440), 6);
    assert.equal(getMorphGridColumns(1280), 5);
    assert.equal(getMorphGridColumns(1024), 4);
    assert.equal(getMorphGridColumns(769), 4);
    assert.equal(getMorphGridColumns(430), 3);
    assert.equal(getMorphGridColumns(360), 3);
  });

  it('keeps #morphDrawer detached outside #fxRail with 35vh cap, solid tiles, and all 5 scene buttons preserved', () => {
    const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const css = fs.readFileSync(path.join(ROOT, 'public/ui-revolution.css'), 'utf8');
    const js = fs.readFileSync(path.join(ROOT, 'public/js/ui-revolution.js'), 'utf8');

    const railOpenIdx = html.indexOf('id="fxRail"');
    const railCloseIdx = html.indexOf('</aside>', railOpenIdx);
    const backdropIdx = html.indexOf('id="morphDrawerBackdrop"');
    const drawerIdx = html.indexOf('id="morphDrawer"');
    assert.ok(railOpenIdx > 0 && railCloseIdx > railOpenIdx);
    assert.ok(backdropIdx > railCloseIdx, '#morphDrawerBackdrop must sit outside #fxRail');
    assert.ok(drawerIdx > railCloseIdx, '#morphDrawer must sit outside #fxRail');

    const sceneBtns = [...html.matchAll(/data-scene="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(sceneBtns.length, 5, 'all 5 original scene preset buttons must remain intact');

    assert.match(css, /\.ap-morph-drawer\s*\{[^}]*max-height:\s*min\(35vh,/s);
    assert.match(css, /\.ap-morph-tile\s*\{[^}]*backdrop-filter:\s*none\s*!important/s);
    assert.match(css, /body\.ap-ui-rev\.ap-morph-ready\s+#presetPills\s*\{\s*display:\s*none\s*!important;\s*\}/);

    assert.match(js, /window\.__AETHER_MORPH_STATE__/);
    assert.match(js, /setupFxRailAccordions/);
    assert.match(js, /addEventListener\(\s*'keydown',[\s\S]*,\s*true\s*\)/);
  });
});
