import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  extractPcmWaveformPeaks,
  synthesizeMusicalWaveform,
} from '../public/js/waveform-peaks.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('waveform-a11y (v2.4.4) Liquid Glass waveform scrubber & keyboard accessibility audit', () => {
  it('extracts normalized bounded peaks from real PCM Float32Array buffers accurately', () => {
    const pcm = new Float32Array(4096);
    for (let i = 0; i < pcm.length; i++) {
      // Quiet first half, loud second half
      const gain = i < 2048 ? 0.1 : 0.9;
      pcm[i] = Math.sin(i * 0.15) * gain;
    }
    const peaks = extractPcmWaveformPeaks(pcm, 32);
    assert.equal(peaks.length, 32);
    for (const v of peaks) {
      assert.ok(Number.isFinite(v) && v >= 0.1199 && v <= 1.0001);
    }
    assert.ok(peaks[24] > peaks[4] * 2, 'Loud second half should peak clearly above quiet first half');
  });

  it('synthesizes deterministic musical-phrase waveform envelopes per track seed', () => {
    const a1 = synthesizeMusicalWaveform('netease:12345', 64);
    const a2 = synthesizeMusicalWaveform('netease:12345', 64);
    const b = synthesizeMusicalWaveform('qq:99999', 64);
    assert.equal(a1.length, 64);
    assert.deepEqual(Array.from(a1), Array.from(a2));
    assert.notDeepEqual(Array.from(a1), Array.from(b));
    for (const v of a1) assert.ok(v >= 0.14 && v <= 1.0);
  });

  it('enforces keyboard :focus-visible rings and ARIA live/slider semantics across player & website', () => {
    const playerHtml = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const playerCss = fs.readFileSync(path.join(ROOT, 'public/styles.css'), 'utf8');
    const playerRevCss = fs.readFileSync(path.join(ROOT, 'public/ui-revolution.css'), 'utf8');
    const playerRevJs = fs.readFileSync(path.join(ROOT, 'public/js/ui-revolution.js'), 'utf8');
    const playerAppJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    const updaterJs = fs.readFileSync(path.join(ROOT, 'public/js/updater-ui.js'), 'utf8');
    const webCss = fs.readFileSync(path.join(ROOT, 'website/styles.css'), 'utf8');
    const webRevCss = fs.readFileSync(path.join(ROOT, 'website/ui-revolution.css'), 'utf8');
    const webWidgetsJs = fs.readFileSync(path.join(ROOT, 'website/widgets.js'), 'utf8');
    const webMainJs = fs.readFileSync(path.join(ROOT, 'website/main.js'), 'utf8');
    const shareHtml = fs.readFileSync(path.join(ROOT, 'website/share.html'), 'utf8');

    assert.match(playerHtml, /id="waveformCanvas"/);
    assert.match(playerHtml, /id="progressTrack"[^>]*role="slider"/);
    assert.match(playerHtml, /id="toast"[^>]*role="status"[^>]*aria-live="polite"/);
    assert.match(playerCss, /:focus-visible/);
    assert.match(webCss, /:focus-visible/);

    // Visual-first DOM Tab order: <header id="topBar"> must precede <main id="lyricsViewport">
    const topBarIdx = playerHtml.indexOf('id="topBar"');
    const viewportIdx = playerHtml.indexOf('id="lyricsViewport"');
    assert.ok(topBarIdx > 0 && viewportIdx > topBarIdx, '#topBar must precede #lyricsViewport in DOM Tab order');

    // Closed/inactive drawers and exit pills must be hidden from Tab order
    assert.match(playerCss, /\.library-drawer\s*\{[^}]*visibility:\s*hidden/);
    assert.match(playerCss, /\.library-drawer\.open\s*\{[^}]*visibility:\s*visible/);
    assert.match(playerCss, /\.zen-exit-btn\s*\{[^}]*visibility:\s*hidden/);
    assert.match(playerCss, /body\.zen-mode\s+\.zen-exit-btn\s*\{[^}]*visibility:\s*visible/);
    assert.match(playerCss, /\.landscape-exit-btn\s*\{[^}]*visibility:\s*hidden/);
    assert.match(playerCss, /body\.landscape-immersive:not\(\.ls-hud-hidden\)\s+\.landscape-exit-btn\s*\{[^}]*visibility:\s*visible/);
    assert.match(playerCss, /@media\s*\(max-width:\s*940px\)[\s\S]*?\.fx-rail\s*\{[^}]*visibility:\s*hidden/);
    assert.match(playerCss, /\.fx-rail\.sheet-open\s*\{[^}]*visibility:\s*visible/);

    // Zero bare outline: none wiping :focus-visible rings (only :focus:not(:focus-visible) permitted)
    const countBareOutlineNone = (css) =>
      (css.replace(/:focus:not\(:focus-visible\)\s*\{[^}]*\}/g, '').match(/outline\s*:\s*none/gi) || []).length;
    assert.equal(countBareOutlineNone(playerCss), 0, 'public/styles.css must not wipe :focus-visible with bare outline: none');
    assert.equal(countBareOutlineNone(playerRevCss), 0, 'public/ui-revolution.css must not wipe :focus-visible with bare outline: none');
    assert.equal(countBareOutlineNone(webCss), 0, 'website/styles.css must not wipe :focus-visible with bare outline: none');
    assert.equal(countBareOutlineNone(webRevCss), 0, 'website/ui-revolution.css must not wipe :focus-visible with bare outline: none');

    // Unified high-contrast Liquid Glass :focus-visible ring across player, website & share page
    assert.match(playerRevCss, /body\.ap-ui-rev\s+:is\([^)]+\):focus-visible\s*\{[^}]*#7be8ff/);
    assert.match(webRevCss, /body\.ap-web-rev\s+:is\([^)]+\):focus-visible\s*\{[^}]*#7be8ff/);
    assert.match(shareHtml, /:focus-visible\s*\{[^}]*#7be8ff/);

    // Focus-in, Escape close, and focus-return logic across overlays
    assert.match(playerRevJs, /if\s*\(popover\.hidden\)\s*openPopover\(true\)/);
    assert.match(playerRevJs, /morphReturnFocusEl/);
    assert.match(playerRevJs, /function closeDrawer\(restoreFocus = false\)/);
    assert.match(playerAppJs, /let libraryReturnFocusEl = null/);
    assert.match(playerAppJs, /let fxSheetReturnFocusEl = null/);
    assert.match(playerAppJs, /closeFxSheet\(true\)/);
    assert.match(playerAppJs, /closeDrawer\(true\)/);
    assert.match(playerAppJs, /e\.key === 'Escape'[\s\S]*?closeDrawer\(true\)/);
    assert.match(updaterJs, /let bannerReturnFocusEl = null/);
    assert.match(updaterJs, /let modalReturnFocusEl = null/);
    assert.match(updaterJs, /focusTarget = \$\('btnUpdBannerOpen'\);[\s\S]*?focusTarget\?\.focus\?\.\(\)/);
    assert.match(updaterJs, /focusTarget = \$\('btnCloseUpdateModal'\);[\s\S]*?focusTarget\?\.focus\?\.\(\)/);
    assert.match(updaterJs, /banner\?\.classList\.contains\('show'\)[\s\S]*?hideUpdateBanner\(true\)/);
    assert.match(webWidgetsJs, /this\._returnFocusEl\s*=/);
    assert.match(webWidgetsJs, /this\.closeBtn\?\.focus\?\.\(\)/);
    assert.match(webWidgetsJs, /close\(restoreFocus = true\)/);
    assert.match(webMainJs, /e\.key === 'Escape'\s*&&\s*ceremony\?\.active[\s\S]*?ceremony\.close\(true\)/);
  });
});
