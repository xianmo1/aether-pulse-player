import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PRESET_TO_WEB_FORMATION,
  hexToNormalizedRgb,
  parseIncomingStageDeepLink,
} from '../website/share-deeplink.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('share-deeplink (v2.4.1) viral share-card to playable stage deep-link loop', () => {
  it('maps all 25 player particle universes to valid Website 2.0 formation indices (0..21)', () => {
    const keys = Object.keys(PRESET_TO_WEB_FORMATION);
    assert.equal(keys.length, 25);
    for (const k of keys) {
      const idx = PRESET_TO_WEB_FORMATION[k];
      assert.ok(Number.isInteger(idx) && idx >= 0 && idx <= 21, `${k} out of range: ${idx}`);
    }
    assert.equal(PRESET_TO_WEB_FORMATION.star_mandala, 21);
    assert.equal(PRESET_TO_WEB_FORMATION.glass_fountain, 20);
    assert.equal(PRESET_TO_WEB_FORMATION.flux_torus, 19);
    assert.equal(PRESET_TO_WEB_FORMATION.coral_reef, 18);
    assert.equal(PRESET_TO_WEB_FORMATION.crystal_tree, 17);
    assert.equal(PRESET_TO_WEB_FORMATION.astrolabe, 16);
    assert.equal(PRESET_TO_WEB_FORMATION.saturn, 12);
    assert.equal(PRESET_TO_WEB_FORMATION.lorenz, 10);
  });

  it('converts hex colors to normalized WebGL RGB floats and parses deep-link params safely', () => {
    assert.deepEqual(hexToNormalizedRgb('#ff0080'), [1, 0, 0.502]);
    assert.deepEqual(hexToNormalizedRgb('invalid', [0.1, 0.2, 0.3]), [0.1, 0.2, 0.3]);

    const parsed = parseIncomingStageDeepLink('?c=38dbff-f28fe0&p=astrolabe&t=%E6%98%9F%E6%B5%B7');
    assert.ok(parsed);
    assert.equal(parsed.title, '星海');
    assert.equal(parsed.formationIdx, 16);
    assert.equal(parsed.hex[0], '#38dbff');
    assert.equal(parsed.hex[1], '#f28fe0');
    assert.equal(parseIncomingStageDeepLink(''), null);
  });

  it('verifies share.html forwards params into btnLaunchStage and sw.js caches share.html', () => {
    const shareHtml = fs.readFileSync(path.join(ROOT, 'website/share.html'), 'utf8');
    const sw = fs.readFileSync(path.join(ROOT, 'website/sw.js'), 'utf8');
    assert.match(shareHtml, /btnLaunchStage.*href\s*=\s*`\.\/index\.html\?/);
    assert.match(sw, /'\.\/share\.html'/);
    assert.match(sw, /'\.\/share-deeplink\.js'/);
  });
});
