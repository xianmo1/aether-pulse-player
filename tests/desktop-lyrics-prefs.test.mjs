import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DESKTOP_LYRICS_THEMES,
  sanitizeDesktopLyricsPrefs,
  nextDesktopLyricsTheme,
} from '../public/js/desktop-lyrics-prefs.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('desktop-lyrics-prefs (v2.8.1) floating lyrics themes, font scale persistence & compact toggle', () => {
  it('sanitizes scale bounds, theme IDs, and bilingual visibility safely', () => {
    assert.deepEqual(sanitizeDesktopLyricsPrefs({}), { scale: 1.0, themeId: 'album', showSub: true });
    assert.deepEqual(sanitizeDesktopLyricsPrefs({ scale: 9, themeId: 'unknown', showSub: false }), {
      scale: 1.65,
      themeId: 'album',
      showSub: false,
    });
    assert.equal(sanitizeDesktopLyricsPrefs({ scale: 0.2 }).scale, 0.7);
  });

  it('cycles deterministically across all 4 desktop glow themes including high-contrast pill mode', () => {
    assert.equal(DESKTOP_LYRICS_THEMES.length, 4);
    assert.equal(nextDesktopLyricsTheme('album').id, 'contrast');
    assert.equal(nextDesktopLyricsTheme('contrast').id, 'amber');
    assert.equal(nextDesktopLyricsTheme('amber').id, 'aurora');
    assert.equal(nextDesktopLyricsTheme('aurora').id, 'album');
    const contrast = DESKTOP_LYRICS_THEMES.find((t) => t.id === 'contrast');
    assert.notEqual(contrast.pillBg, 'transparent');
  });

  it('wires persistent font scale, theme cycling (#btnTheme), and translation toggle (#btnTrans) into electron/desktop-lyrics.html', () => {
    const html = fs.readFileSync(path.join(ROOT, 'electron/desktop-lyrics.html'), 'utf8');
    assert.match(html, /id="btnTheme"/);
    assert.match(html, /id="btnTrans"/);
    assert.match(html, /aether_desktop_lyrics_prefs_v1/);
  });
});
