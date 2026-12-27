import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  PRESET_TO_WEB_FORMATION,
  PRESET_DISPLAY_NAMES,
  WEB_FORMATION_TO_PRESET,
  buildWebsiteShareLandingUrl,
  parseIncomingStageDeepLink,
} from '../website/share-deeplink.js';
import { I18N_DICT } from '../public/js/i18n.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('share deep-link bijection, share.html conversion polish & i18n parity (v2.9.23)', () => {
  it('round-trips EVERY Website 2.0 formation (0..21) strictly back to its exact index including #3 blackhole', () => {
    for (let idx = 0; idx <= 21; idx++) {
      const preset = WEB_FORMATION_TO_PRESET[idx];
      assert.ok(preset, `formation ${idx} must map to a preset`);
      assert.equal(
        PRESET_TO_WEB_FORMATION[preset],
        idx,
        `formation ${idx} (${preset}) must round-trip strictly to ${idx}`
      );
      const url = buildWebsiteShareLandingUrl({ formationIdx: idx, bpm: 120 });
      const parsed = parseIncomingStageDeepLink(new URL(url).search);
      assert.equal(parsed.formationIdx, idx);
    }
    assert.equal(Object.keys(PRESET_DISPLAY_NAMES).length, 25);
  });

  it('localizes share.html universe/theme badges, renders BPM pill, and includes execCommand clipboard fallback', () => {
    const html = fs.readFileSync(path.join(ROOT, 'website/share.html'), 'utf8');
    assert.match(html, /import\s*\{\s*PRESET_DISPLAY_NAMES\s*\}\s*from\s*'\.\/share-deeplink\.js'/);
    assert.match(html, /p\.get\('b'\)/);
    assert.match(html, /Midnight Vinyl/);
    assert.match(html, /execCommand\('copy'\)/);
  });

  it('keeps bilingual nav.cmdPaletteTitle synced to 25 universes across zh-CN and en', () => {
    assert.match(I18N_DICT['zh-CN']['nav.cmdPaletteTitle'], /25/);
    assert.match(I18N_DICT.en['nav.cmdPaletteTitle'], /25/);
  });
});
