import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  extractPcmWaveformPeaks,
  synthesizeMusicalWaveform,
} from '../public/js/waveform-peaks.js';
import * as playerResilience from '../public/js/resilience.js';
import * as webResilience from '../website/resilience.js';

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

    // Step 27: ARIA accessible names, image alt, dialog semantics, slider valuetext & rate-limited live regions
    const webHtml = fs.readFileSync(path.join(ROOT, 'website/index.html'), 'utf8');
    const lyricsJs = fs.readFileSync(path.join(ROOT, 'public/js/lyrics-engine.js'), 'utf8');

    // 1. Zero icon-only <button> lacking aria-label across HTML & dynamic templates
    const findUnnamedButtons = (src) =>
      [...src.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)]
        .filter((m) => {
          const inner = m[2].replace(/<[^>]+>/g, ' ').replace(/\$\{[^}]+\}/g, '').replace(/\s+/g, ' ').trim();
          return !/aria-label(ledby)?=/i.test(m[1]) && !/[A-Za-z0-9\u4e00-\u9fff]/.test(inner);
        })
        .map((m) => m[1].trim().slice(0, 60));
    assert.deepEqual(findUnnamedButtons(playerHtml), [], 'public/index.html must have zero unnamed icon buttons');
    assert.deepEqual(findUnnamedButtons(webHtml), [], 'website/index.html must have zero unnamed icon buttons');
    assert.deepEqual(findUnnamedButtons(shareHtml), [], 'website/share.html must have zero unnamed icon buttons');
    assert.match(lyricsJs, /id="pipPrev"[^>]*aria-label=/);
    assert.match(lyricsJs, /id="pipPlay"[^>]*aria-label=/);
    assert.match(lyricsJs, /id="pipNext"[^>]*aria-label=/);
    for (const cls of ['act-album', 'act-play-next', 'act-q-up', 'act-q-down', 'act-cache-del', 'act-up', 'act-remove', 'act-add']) {
      assert.match(playerAppJs, new RegExp(`track-act-btn[^"]*${cls}[^>]*aria-label=`));
    }

    // 2. Zero <img> missing alt attribute across all 3 surfaces
    for (const [name, html] of [['public/index.html', playerHtml], ['website/index.html', webHtml], ['website/share.html', shareHtml]]) {
      const imgsNoAlt = [...html.matchAll(/<img\b([^>]*)>/gi)].filter((m) => !/\balt=/i.test(m[1]));
      assert.equal(imgsNoAlt.length, 0, `${name} must have alt attribute on every img`);
    }

    // 3. Zero unlabeled <input>/<select>/<textarea> in player & website HTML
    const findUnlabeledFields = (html) => {
      const labelFors = new Set([...html.matchAll(/<label[^>]*\bfor="([^"]+)"/gi)].map((m) => m[1]));
      const wrappedHtml = html.replace(/<label\b[^>]*>[\s\S]*?<\/label>/gi, '');
      return [...wrappedHtml.matchAll(/<(input|select|textarea)\b([^>]*)>/gi)]
        .filter((m) => {
          const attrs = m[2];
          if (/type="hidden"/i.test(attrs)) return false;
          const id = (attrs.match(/\bid="([^"]+)"/i) || [])[1] || '';
          return !/aria-label(ledby)?=/i.test(attrs) && !(id && labelFors.has(id));
        })
        .map((m) => m[0].slice(0, 60));
    };
    assert.deepEqual(findUnlabeledFields(playerHtml), [], 'public/index.html must label every form field');
    assert.deepEqual(findUnlabeledFields(webHtml), [], 'website/index.html must label every form field');

    // 4. Full role="dialog" + aria-modal + valid aria-labelledby on modals/drawers; role="menu" on #qualityMenu
    const checkDialog = (html, id) => {
      const m = html.match(new RegExp(`<[^>]*id="${id}"[^>]*>`));
      assert.ok(m, `Missing element #${id}`);
      const tag = m[0];
      assert.match(tag, /role="dialog"/i, `#${id} must have role="dialog"`);
      assert.match(tag, /aria-modal="(true|false)"/i, `#${id} must have aria-modal`);
      const lbl = tag.match(/aria-labelledby="([^"]+)"/i);
      assert.ok(lbl && html.includes(`id="${lbl[1]}"`), `#${id} must have valid aria-labelledby`);
    };
    for (const id of [
      'morphDrawer', 'libraryDrawer', 'accountModal', 'playlistPickerModal',
      'lanSyncModal', 'lanConfirmModal', 'studioModal', 'updateModal',
      'insightsModal', 'lyricSyncerModal', 'commandPaletteModal',
    ]) checkDialog(playerHtml, id);
    checkDialog(webHtml, 'ceremonyModal');
    assert.match(playerHtml, /id="qualityMenu"[^>]*role="menu"/);

    // 5. All sliders have accessible name + aria-valuetext + dynamic JS sync
    for (const [name, html] of [['public/index.html', playerHtml], ['website/index.html', webHtml]]) {
      const sliders = [...html.matchAll(/<[^>]*(type="range"|role="slider")[^>]*>/gi)].map((m) => m[0]);
      assert.ok(sliders.length > 0, `${name} should contain sliders`);
      for (const s of sliders) {
        assert.match(s, /aria-valuetext=/i, `${name} slider missing aria-valuetext: ${s}`);
      }
    }
    assert.match(playerAppJs, /function syncVolumeAria\(/);
    assert.match(playerAppJs, /function syncProgressAria\(/);
    assert.match(webMainJs, /function syncDockProgressAria\(/);

    // 6. Rate-limited aria-live="polite" regions on all 3 surfaces
    assert.match(playerHtml, /id="playbackLiveRegion"[^>]*role="status"[^>]*aria-live="polite"/);
    assert.match(playerAppJs, /function announcePlayback\(/);
    assert.match(webHtml, /id="webPlaybackLive"[^>]*role="status"[^>]*aria-live="polite"/);
    assert.match(webMainJs, /function announceWebStatus\(/);
    assert.match(shareHtml, /id="shareLiveRegion"[^>]*role="status"[^>]*aria-live="polite"/);

    // Step 28: Semantic text token contrast ratios (WCAG 2.1 AA >= 4.5:1 over dark & glass surfaces)
    const parseCssColor = (val) => {
      const hex = val.match(/^#([0-9a-f]{6})$/i);
      if (hex) {
        const n = parseInt(hex[1], 16);
        return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
      }
      const rgb = val.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/i);
      assert.ok(rgb, `Unparseable CSS token color: ${val}`);
      return { r: +rgb[1], g: +rgb[2], b: +rgb[3], a: rgb[4] === undefined ? 1 : +rgb[4] };
    };
    const compositeOver = (fg, bg) => {
      const a = fg.a + bg.a * (1 - fg.a);
      return {
        r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a,
        g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a,
        b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a,
        a,
      };
    };
    const relLum = (c) => {
      const ch = [c.r, c.g, c.b].map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
    };
    const contrastRatio = (fg, bg) => {
      const f = compositeOver(fg, bg);
      const l1 = relLum(f);
      const l2 = relLum(bg);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };
    const readToken = (css, name) => {
      const m = css.match(new RegExp(`${name}\\s*:\\s*([^;]+);`));
      assert.ok(m, `Missing CSS token ${name}`);
      return parseCssColor(m[1].trim());
    };

    const playerTokensCss = fs.readFileSync(path.join(ROOT, 'public/design-tokens.css'), 'utf8');
    const pStage = parseCssColor('#070811');
    const pGlassBar = compositeOver(parseCssColor('rgba(14, 16, 28, 0.62)'), pStage);
    const pCard = compositeOver(parseCssColor('rgba(18, 20, 34, 0.88)'), pStage);
    for (const tk of ['--ap-text-primary', '--ap-text-secondary', '--ap-text-tertiary', '--ap-text-placeholder']) {
      const col = readToken(playerTokensCss, tk);
      assert.ok(contrastRatio(col, pStage) >= 4.5, `${tk} must be >=4.5:1 on stage`);
      assert.ok(contrastRatio(col, pGlassBar) >= 4.5, `${tk} must be >=4.5:1 on glass bar`);
      assert.ok(contrastRatio(col, pCard) >= 4.5, `${tk} must be >=4.5:1 on card`);
      assert.ok(contrastRatio(col, pStage) >= 4.5 && readToken(playerRevCss, tk).a === col.a, `${tk} must stay synced in ui-revolution.css`);
    }
    const lyricMain = readToken(playerTokensCss, '--ap-lyric-inactive-main');
    const lyricTrans = readToken(playerTokensCss, '--ap-lyric-inactive-trans');
    assert.ok(contrastRatio({ ...lyricMain, a: lyricMain.a * 0.60 }, pStage) >= 4.5, 'inactive lyric main at 0.60 floor must be >=4.5:1');
    assert.ok(contrastRatio({ ...lyricTrans, a: lyricTrans.a * 0.60 }, pStage) >= 4.5, 'inactive lyric trans at 0.60 floor must be >=4.5:1');
    assert.match(lyricsJs, /Math\.max\(0\.60,\s*0\.86 - absOff \* 0\.12\)/);
    assert.doesNotMatch(playerRevCss, /\.float-lyric-line:not\(\.is-active\)\s+\.float-lyric-main\s*\{[^}]*opacity:\s*0\.72/);

    const wStage = parseCssColor('#040712');
    const wGlass = compositeOver(parseCssColor('rgba(14, 20, 42, 0.40)'), wStage);
    for (const tk of ['--text-dim', '--text-muted', '--web-text-placeholder']) {
      const col = readToken(webCss, tk);
      assert.ok(contrastRatio(col, wGlass) >= 4.5, `website ${tk} must be >=4.5:1 on glass`);
    }
    for (const tk of ['--web-text-primary', '--web-text-secondary', '--web-text-tertiary', '--web-text-placeholder']) {
      const col = readToken(webRevCss, tk);
      assert.ok(contrastRatio(col, wGlass) >= 4.5, `website overlay ${tk} must be >=4.5:1 on glass`);
    }

    const sBg = parseCssColor('#050814');
    const sCard = compositeOver(parseCssColor('rgba(18, 24, 46, 0.94)'), sBg);
    for (const tk of ['--share-text-primary', '--share-text-secondary', '--share-text-muted']) {
      const col = readToken(shareHtml, tk);
      assert.ok(contrastRatio(col, sCard) >= 4.5, `share.html ${tk} must be >=4.5:1 on card`);
    }

    // Step 29: prefers-reduced-motion & prefers-reduced-transparency across all 3 surfaces
    const playerBaseCss = fs.readFileSync(path.join(ROOT, 'public/styles.css'), 'utf8');
    for (const [label, css] of [
      ['public/styles.css', playerBaseCss],
      ['public/ui-revolution.css', playerRevCss],
      ['website/styles.css', webCss],
      ['website/ui-revolution.css', webRevCss],
      ['website/share.html', shareHtml],
    ]) {
      assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/, `${label} missing prefers-reduced-motion block`);
      assert.match(css, /animation-duration:\s*0\.01ms\s*!important/, `${label} missing reduced-motion animation clamp`);
      assert.match(css, /transition-duration:\s*0s\s*!important/, `${label} missing reduced-motion transition clamp`);
      assert.match(css, /scroll-behavior:\s*auto\s*!important/, `${label} missing reduced-motion scroll-behavior clamp`);
      assert.match(css, /@media\s*\(prefers-reduced-transparency:\s*reduce\)/, `${label} missing prefers-reduced-transparency block`);
      assert.match(css, /backdrop-filter:\s*none\s*!important/, `${label} missing reduced-transparency backdrop-filter disable`);
    }
    assert.match(webCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{\s*html\s*\{[^}]*scroll-behavior:\s*auto\s*!important/);
    assert.match(webRevCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{\s*html\s*\{[^}]*scroll-behavior:\s*auto\s*!important/);
    for (const sel of ['#updateBanner', '#qualityMenu', '.modal-shell', '#coverShowcase']) {
      assert.ok(playerBaseCss.includes(sel) && playerRevCss.includes(sel), `Player reduced-transparency must cover ${sel}`);
    }
    for (const sel of ['#miniPlayer', '.glass-surface', '.stage-live-pill']) {
      assert.ok(webCss.includes(sel) && webRevCss.includes(sel), `Website reduced-transparency must cover ${sel}`);
    }
    assert.match(shareHtml, /\.pill,\s*\.btn-glass,\s*\.lang-btn\s*\{[^}]*backdrop-filter:\s*none\s*!important/);
    assert.match(playerAppJs, /reducedMotionQuery/);
    assert.match(playerAppJs, /let prefersReducedMotion = Boolean\(reducedMotionQuery\?\.matches\)/);
    assert.match(playerAppJs, /function requestStaticRender\(\)/);
    assert.match(webMainJs, /webReducedMotionQuery/);
    assert.match(webMainJs, /const webScrollBehavior = \(\) => \(prefersReducedMotion \? 'auto' : 'smooth'\)/);
    assert.match(webMainJs, /function requestWebStaticFrame\(\)/);
    assert.doesNotMatch(webMainJs, /behavior:\s*['"]smooth['"]/);
    assert.match(webWidgetsJs, /prefers-reduced-motion:\s*reduce/);
    assert.match(shareHtml, /reducedMotionMq/);
    assert.match(playerRevJs, /want === el\.classList\.contains\('ap-topbar-collapsed'\)/);

    // Step 30: forced-colors (Windows High Contrast) & 200% zoom reflow breakpoints
    for (const [label, css] of [
      ['public/design-tokens.css', playerTokensCss],
      ['public/styles.css', playerBaseCss],
      ['public/ui-revolution.css', playerRevCss],
      ['website/styles.css', webCss],
      ['website/ui-revolution.css', webRevCss],
      ['website/share.html', shareHtml],
    ]) {
      assert.match(css, /@media\s*\(forced-colors:\s*active\)/, `${label} missing forced-colors media block`);
      for (const kw of ['Canvas', 'CanvasText', 'ButtonText', 'Highlight']) {
        assert.ok(css.includes(kw), `${label} missing system color keyword ${kw}`);
      }
    }
    for (const [label, css] of [
      ['public/styles.css', playerBaseCss],
      ['public/ui-revolution.css', playerRevCss],
      ['website/styles.css', webCss],
      ['website/ui-revolution.css', webRevCss],
      ['website/share.html', shareHtml],
    ]) {
      for (const kw of ['ButtonFace', 'HighlightText', 'LinkText']) {
        assert.ok(css.includes(kw), `${label} missing system color keyword ${kw}`);
      }
      assert.match(css, /forced-color-adjust:\s*none/, `${label} missing forced-color-adjust protection`);
    }
    assert.match(playerRevCss, /@media\s*\(max-width:\s*768px\)\s*and\s*\(max-height:\s*560px\)/);
    assert.match(playerRevCss, /@media\s*\(max-width:\s*360px\)/);
    assert.match(playerRevCss, /@media\s*\(max-width:\s*280px\)/);
    assert.match(playerRevCss, /#playerDock\s+\.dock-controls-row\s*\{[^}]*flex-wrap:\s*wrap/);
    assert.match(playerRevCss, /\.lyrics-viewport\s*\{[^}]*overflow-y:\s*auto/);
    assert.match(playerRevJs, /window\.innerWidth\s*<=\s*280/);
    assert.match(webCss, /\.mini-player\s*\{[^}]*visibility:\s*hidden/);
    assert.match(webCss, /\.mini-player\.visible\s*\{[^}]*visibility:\s*visible/);
    assert.match(webCss, /@media\s*\(max-width:\s*300px\)[\s\S]*\.nav-bar\s*\{[^}]*flex-wrap:\s*wrap/);
    assert.match(shareHtml, /@media\s*\(max-width:\s*300px\)/);

    // Step 31: touch target size & spacing tokens + anti-shrinking static assertions
    const readPxToken = (css, name) => {
      const m = css.match(new RegExp(`${name}\\s*:\\s*([\\d.]+)px\\s*;`));
      assert.ok(m, `Missing numeric px token ${name}`);
      return Number(m[1]);
    };
    assert.ok(readPxToken(playerTokensCss, '--ap-hit-mobile') >= 44);
    assert.ok(readPxToken(playerTokensCss, '--ap-hit-desktop') >= 24);
    assert.ok(readPxToken(playerTokensCss, '--ap-hit-min-desktop') >= 24);
    assert.ok(readPxToken(playerTokensCss, '--ap-hit-comfort') >= 44);
    assert.ok(readPxToken(playerTokensCss, '--ap-hit-gap-mobile') >= 4);
    assert.ok(readPxToken(playerTokensCss, '--ap-hit-gap-desktop') >= 4);
    for (const [label, css] of [['website/styles.css', webCss], ['website/ui-revolution.css', webRevCss]]) {
      assert.ok(readPxToken(css, '--web-hit-mobile') >= 44, `${label} --web-hit-mobile < 44`);
      assert.ok(readPxToken(css, '--web-hit-desktop') >= 24, `${label} --web-hit-desktop < 24`);
      assert.ok(readPxToken(css, '--web-hit-min-desktop') >= 24, `${label} --web-hit-min-desktop < 24`);
      assert.ok(readPxToken(css, '--web-hit-comfort') >= 44, `${label} --web-hit-comfort < 44`);
      assert.ok(readPxToken(css, '--web-hit-gap') >= 4, `${label} --web-hit-gap < 4`);
    }
    assert.ok(readPxToken(shareHtml, '--share-hit-min') >= 44);
    assert.ok(readPxToken(shareHtml, '--share-hit-gap') >= 8);

    // Key controls bind to shared tokens rather than shrinking hardcoded values
    assert.match(playerBaseCss, /\.progress-track\s*\{[^}]*min-height:\s*var\(--ap-hit-desktop/);
    assert.doesNotMatch(playerBaseCss, /\.progress-track\s*\{[^}]*(?<!min-|max-)height:\s*(?:[0-9]|1[0-9]|2[0-3])px\b/);
    assert.match(playerBaseCss, /\.advanced-auth\s*\{[^}]*display:\s*block/);
    assert.match(playerBaseCss, /\.advanced-auth\s+summary\s*\{[^}]*min-height:\s*var\(--ap-hit-comfort/);
    assert.match(playerRevCss, /#playerDock\s+\.ctrl-btn\s*\{[^}]*min-height:\s*var\(--ap-hit-comfort\)/);
    assert.match(playerRevCss, /\.ap-morph-close-btn\s*\{[^}]*min-height:\s*var\(--ap-hit-comfort\)/);
    assert.match(playerRevCss, /\.q-option\s*\{[^}]*min-height:\s*var\(--ap-hit-comfort\)/);
    assert.match(playerRevCss, /@media\s*\(max-width:\s*768px\)[\s\S]*?\.progress-track\s*\{[^}]*min-height:\s*var\(--ap-hit-mobile\)/);
    assert.match(webCss, /\.dock-progress-bar\s*\{[^}]*min-height:\s*var\(--web-hit-desktop/);
    assert.doesNotMatch(webCss, /\.dock-progress-bar\s*\{[^}]*(?<!min-|max-)height:\s*(?:[0-9]|1[0-9]|2[0-3])px\b/);
    assert.match(webCss, /\.mini-icon-btn\s*\{[^}]*min-height:\s*var\(--web-hit-comfort/);
    assert.match(webCss, /\.faq-item\s+summary[\s\S]*?min-height:\s*var\(--web-hit-comfort/);
    assert.match(shareHtml, /\.brand\s*\{[^}]*min-height:\s*var\(--share-hit-min\)/);
    assert.match(shareHtml, /\.lang-btn\s*\{[^}]*min-height:\s*var\(--share-hit-min\)/);
    assert.match(shareHtml, /\.cta-stack\s*\{[^}]*gap:\s*var\(--share-hit-gap\)/);

    // Anti-shrinking scanner across critical interactive rule blocks (fails if lowered < 24px)
    const assertNoSubMinPx = (label, css, re) => {
      for (const m of css.matchAll(re)) {
        const body = m[1] || '';
        for (const dm of body.matchAll(/(?:^|[;\s])(?:min-)?(?:height|width)\s*:\s*([\d.]+)px\b/g)) {
          assert.ok(Number(dm[1]) >= 24, `${label} rule dropped below 24px: ${dm[0].trim()}`);
        }
      }
    };
    assertNoSubMinPx('playerBaseCss .progress-track', playerBaseCss, /\.progress-track\s*\{([^}]*)\}/g);
    assertNoSubMinPx('playerBaseCss .close-btn', playerBaseCss, /\.close-btn\s*\{([^}]*)\}/g);
    assertNoSubMinPx('playerRevCss .ap-mobile-nav-btn', playerRevCss, /\.ap-mobile-nav-btn\s*\{([^}]*)\}/g);
    assertNoSubMinPx('webCss .dock-progress-bar', webCss, /\.dock-progress-bar\s*\{([^}]*)\}/g);
    assertNoSubMinPx('webCss .mini-icon-btn', webCss, /\.mini-icon-btn\s*\{([^}]*)\}/g);

    // Step 32: first-screen performance & resource loading non-tautological guards
    // 1) Pre-applied overlay classes prevent initial layout shift (CLS)
    assert.match(playerHtml, /<body[^>]*\bclass="[^"]*\bap-ui-rev\b/);
    assert.match(webHtml, /<body[^>]*\bclass="[^"]*\bap-web-rev\b/);

    // 2) Every <img> across all 3 HTML surfaces carries numeric width/height > 0 & decoding="async"
    for (const [label, html] of [
      ['public/index.html', playerHtml],
      ['website/index.html', webHtml],
      ['website/share.html', shareHtml],
    ]) {
      const imgs = [...html.matchAll(/<img\b([^>]*)>/gi)].map((m) => m[1]);
      assert.ok(imgs.length > 0, `${label} should contain <img> tags`);
      for (const attrs of imgs) {
        const w = Number((attrs.match(/\bwidth="(\d+)"/i) || [])[1] || 0);
        const h = Number((attrs.match(/\bheight="(\d+)"/i) || [])[1] || 0);
        assert.ok(w > 0 && h > 0, `${label} <img> missing positive width/height: ${attrs.slice(0, 80)}`);
        assert.match(attrs, /\bdecoding="async"/i, `${label} <img> missing decoding="async": ${attrs.slice(0, 80)}`);
      }
    }

    // 3) Below-the-fold media must be lazy-loaded; hero LCP cover must be fetchpriority="high" & not lazy
    const findImgTag = (html, needle) => {
      const m = [...html.matchAll(/<img\b[^>]*>/gi)].map((x) => x[0]).find((t) => t.includes(needle));
      assert.ok(m, `Missing <img> matching ${needle}`);
      return m;
    };
    for (const needle of ['preview-desktop.png', 'preview-mobile.png', 'preview-lyric-video.gif', 'demo-stage-worlds.gif', 'id="miniCover"']) {
      assert.match(findImgTag(webHtml, needle), /\bloading="lazy"/i, `website <img> ${needle} must use loading="lazy"`);
    }
    for (const needle of ['id="ncmQrImg"', 'id="qqQrImg"', 'id="kgQrImg"', 'id="ncmAvatar"', 'id="qqAvatar"', 'id="kgAvatar"']) {
      assert.match(findImgTag(playerHtml, needle), /\bloading="lazy"/i, `player <img> ${needle} must use loading="lazy"`);
    }
    const stageCoverTag = findImgTag(playerHtml, 'id="stageCoverImg"');
    assert.match(stageCoverTag, /\bfetchpriority="high"/i);
    assert.doesNotMatch(stageCoverTag, /\bloading="lazy"/i);

    // 4) Dynamic JS <img> templates carry width/height & decoding="async"
    assert.match(playerAppJs, /class="track-thumb"[^>]*width="40"[^>]*height="40"[^>]*decoding="async"/);
    assert.match(webMainJs, /<img src="\$\{coverUrls\[idx\]\}"[^>]*width="72"[^>]*height="72"[^>]*loading="lazy"[^>]*decoding="async"/);

    // 5) Preload / modulepreload hints: >=1 per surface, zero duplicate (rel, href), every local file exists
    for (const [label, html, baseDir] of [
      ['public/index.html', playerHtml, path.join(ROOT, 'public')],
      ['website/index.html', webHtml, path.join(ROOT, 'website')],
      ['website/share.html', shareHtml, path.join(ROOT, 'website')],
    ]) {
      const seen = new Set();
      let count = 0;
      for (const m of html.matchAll(/<link\b([^>]*)>/gi)) {
        const attrs = m[1];
        const rel = ((attrs.match(/\brel="([^"]+)"/i) || [])[1] || '').toLowerCase();
        if (rel !== 'preload' && rel !== 'modulepreload') continue;
        const href = (attrs.match(/\bhref="([^"]+)"/i) || [])[1] || '';
        assert.ok(href, `${label} preload missing href`);
        const key = `${rel}|${href}`;
        assert.ok(!seen.has(key), `${label} duplicate preload hint: ${key}`);
        seen.add(key);
        count++;
        if (!/^https?:/i.test(href)) {
          const cleanRel = href.split('?')[0].replace(/^\.?\//, '');
          assert.ok(fs.existsSync(path.join(baseDir, cleanRel)), `${label} preload target missing on disk: ${href}`);
        }
      }
      assert.ok(count >= 1, `${label} must declare at least 1 preload/modulepreload hint`);
    }

    // 6) Zero external Google Fonts blocking; any @font-face must specify font-display: swap
    for (const [label, src] of [
      ['public/index.html', playerHtml],
      ['public/design-tokens.css', playerTokensCss],
      ['public/styles.css', playerBaseCss],
      ['public/ui-revolution.css', playerRevCss],
      ['website/index.html', webHtml],
      ['website/styles.css', webCss],
      ['website/ui-revolution.css', webRevCss],
      ['website/share.html', shareHtml],
    ]) {
      assert.doesNotMatch(src, /fonts\.(googleapis|gstatic)\.com/i, `${label} must not reference external Google Fonts`);
      for (const fm of src.matchAll(/@font-face\s*\{([^}]*)\}/gi)) {
        assert.match(fm[1], /font-display\s*:\s*swap/i, `${label} @font-face missing font-display: swap`);
      }
    }

    // 7) Service Worker CORE_SHELL consistency, file existence & cache invalidation
    const swSrc = fs.readFileSync(path.join(ROOT, 'website/sw.js'), 'utf8');
    const cacheNameMatch = swSrc.match(/const\s+CACHE_NAME\s*=\s*['"]([^'"]+)['"]/);
    assert.ok(cacheNameMatch && cacheNameMatch[1].length > 0, 'website/sw.js must define non-empty CACHE_NAME');
    assert.match(swSrc, /activate[\s\S]*?caches\s*\.keys\(\)[\s\S]*?caches\s*\.delete\(/);
    const shellBlock = (swSrc.match(/const\s+CORE_SHELL\s*=\s*\[([\s\S]*?)\];/) || [])[1] || '';
    const shellEntries = [...shellBlock.matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]);
    assert.ok(shellEntries.length >= 12, 'website/sw.js CORE_SHELL unexpectedly small');
    for (const entry of shellEntries) {
      if (entry === './') continue;
      const cleanRel = entry.split('?')[0].replace(/^\.\//, '');
      assert.ok(fs.existsSync(path.join(ROOT, 'website', cleanRel)), `SW CORE_SHELL missing file: ${entry}`);
    }
    const shellSet = new Set(shellEntries);
    for (const m of webHtml.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"/gi)) {
      if (!/^https?:/i.test(m[1])) {
        assert.ok(shellSet.has(m[1]), `website/index.html stylesheet missing from SW CORE_SHELL: ${m[1]}`);
      }
    }
    for (const m of webHtml.matchAll(/<script\b[^>]*src="([^"]+)"/gi)) {
      if (!/^https?:/i.test(m[1])) {
        assert.ok(shellSet.has(m[1]), `website/index.html script missing from SW CORE_SHELL: ${m[1]}`);
      }
    }

    // Step 33: deterministic offline & failure-state resilience regression assertions (zero network)
    for (const [label, mod] of [['public/js/resilience.js', playerResilience], ['website/resilience.js', webResilience]]) {
      // 1) Throwing storage & corrupted JSON never crash, always return safe defaults
      const brokenStorage = {
        getItem() { throw new Error('SecurityError'); },
        setItem() { throw new Error('QuotaExceededError'); },
        removeItem() { throw new Error('SecurityError'); },
      };
      assert.equal(mod.safeStorageGet('k', 'fb', { storage: brokenStorage }), 'fb', `${label} safeStorageGet must fall back`);
      assert.equal(mod.safeStorageSet('k', 'v', { storage: brokenStorage }), false, `${label} safeStorageSet must return false`);
      assert.equal(mod.safeStorageRemove('k', { storage: brokenStorage }), false, `${label} safeStorageRemove must return false`);
      assert.deepEqual(mod.safeStorageReadJson('k', { ok: 1 }, { storage: brokenStorage }), { ok: 1 });

      const mapStore = new Map([
        ['badJson', '{broken'],
        ['nullVal', 'null'],
        ['badType', '42'],
        ['eqCorrupt', '[null, 123, {"bad":true}, {"id":"e1","name":"Warm","gains":[1,0,-1,2,3]}]'],
      ]);
      const mockKv = { getItem: (k) => mapStore.get(k) ?? null, setItem: (k, v) => mapStore.set(k, v), removeItem: (k) => mapStore.delete(k) };
      assert.deepEqual(mod.safeStorageReadJson('badJson', [], { storage: mockKv, validate: Array.isArray }), []);
      assert.deepEqual(mod.safeStorageReadJson('nullVal', {}, { storage: mockKv, validate: mod.isPlainObject }), {});
      assert.deepEqual(mod.safeStorageReadJson('badType', {}, { storage: mockKv, validate: mod.isPlainObject }), {});
      const eqSanitized = mod.safeStorageReadJson('eqCorrupt', [], { storage: mockKv, sanitize: mod.sanitizeCustomEqProfiles });
      assert.equal(eqSanitized.length, 1);
      assert.equal(eqSanitized[0].id, 'e1');

      // 2) Retry limiter caps attempts with exponential backoff and supports reset
      const limiter = mod.createRetryLimiter({ maxAttempts: 2, baseDelayMs: 500, maxDelayMs: 4000 });
      const r1 = limiter.recordFailure('track:1');
      assert.equal(r1.allowed, true);
      assert.equal(r1.delayMs, 500);
      const r2 = limiter.recordFailure('track:1');
      assert.equal(r2.allowed, true);
      assert.equal(r2.delayMs, 1000);
      const r3 = limiter.recordFailure('track:1');
      assert.equal(r3.allowed, false);
      assert.equal(r3.exhausted, true);
      limiter.reset('track:1');
      assert.equal(limiter.canAttempt('track:1'), true);

      // 3) Poller backoff caps delay and exhausts cleanly after maxConsecutiveFailures
      const backoff = mod.createPollerBackoff({ baseMs: 600, maxMs: 2000, maxConsecutiveFailures: 3 });
      assert.equal(backoff.recordFailure().delayMs, 1200);
      assert.equal(backoff.recordFailure().delayMs, 2000);
      assert.equal(backoff.recordFailure().exhausted, true);
      backoff.recordSuccess();
      assert.equal(backoff.isExhausted(), false);
      assert.equal(backoff.nextDelayMs(), 600);

      // 4) Single-shot global image fallback prevents infinite error loops
      let capturedHandler = null;
      const fakeDoc = {
        addEventListener: (t, fn) => { if (t === 'error') capturedHandler = fn; },
        removeEventListener: () => {},
      };
      mod.installGlobalImageFallback(fakeDoc);
      assert.equal(typeof capturedHandler, 'function');
      const fakeImg = { tagName: 'IMG', src: '/broken.png', getAttribute: () => '/broken.png', dataset: {} };
      capturedHandler({ target: fakeImg });
      assert.equal(fakeImg.src, mod.FALLBACK_COVER_DATA_URL);
      assert.equal(fakeImg.dataset.apFallbackApplied, '1');
      fakeImg.src = '/still-broken.png';
      capturedHandler({ target: fakeImg });
      assert.equal(fakeImg.src, '/still-broken.png', `${label} must not loop on second img error`);

      // 5) Distinguishable loading / empty / error state cards with recovery controls
      assert.match(mod.buildEmptyOrErrorStateHtml({ state: 'loading', message: '加载中' }), /data-state="loading"/);
      assert.match(mod.buildEmptyOrErrorStateHtml({ state: 'empty', message: '空', actions: [{ label: '重试', id: 'r1' }] }), /data-state="empty"[\s\S]*id="r1"/);
      assert.match(mod.buildEmptyOrErrorStateHtml({ state: 'error', message: '失败', actions: [{ label: '重试', primary: true }] }), /data-state="error"[\s\S]*mini-btn accent/);
    }

    // 6) Static wiring across all 3 surfaces & offline-cache-client
    const offlineCacheJs = fs.readFileSync(path.join(ROOT, 'public/js/offline-cache-client.js'), 'utf8');
    const webSynthJs = fs.readFileSync(path.join(ROOT, 'website/audio-synth.js'), 'utf8');
    assert.match(offlineCacheJs, /function isIdbAvailable\(\)\s*\{\s*try\s*\{/);
    assert.match(playerAppJs, /sanitizeCustomEqProfiles/);
    assert.match(playerAppJs, /installGlobalImageFallback/);
    assert.match(playerAppJs, /installNetworkMonitor/);
    assert.match(playerAppJs, /audioRetryLimiter/);
    assert.match(playerAppJs, /wpPollerBackoff/);
    assert.match(playerAppJs, /searchListEl\.dataset\.state = 'empty'/);
    assert.match(playerRevCss, /\.ap-resilience-banner/);
    assert.match(webMainJs, /installGlobalImageFallback/);
    assert.match(webMainJs, /installNetworkMonitor/);
    assert.match(webMainJs, /synth\.onLocalAudioError/);
    assert.match(webMainJs, /下载线路测速全部超时/);
    assert.match(webSynthJs, /this\.localAudioEl\.addEventListener\('error'/);
    assert.match(webRevCss, /\.ap-resilience-banner/);
    assert.match(shareHtml, /installGlobalImageFallback/);
    assert.match(shareHtml, /installNetworkMonitor/);
    const pkgVerForSw = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
    assert.match(swSrc, new RegExp(`'\\./resilience\\.js\\?v=${pkgVerForSw.replace(/\./g, '\\.')}'`));

    // Step 34: long text containment, tooltips & unified empty-state regression assertions
    for (const [label, mod] of [['public/js/resilience.js', playerResilience], ['website/resilience.js', webResilience]]) {
      const attrs = new Map();
      const fakeEl = {
        textContent: '',
        setAttribute: (k, v) => attrs.set(k, v),
        removeAttribute: (k) => attrs.delete(k),
      };
      const longMixed = '🌌' + 'SuperLongUnbrokenToken1234567890'.repeat(3) + '_星海脉动';
      mod.setTextWithTooltip(fakeEl, longMixed);
      assert.equal(fakeEl.textContent, longMixed, `${label} setTextWithTooltip must preserve full text`);
      assert.equal(attrs.get('title'), longMixed, `${label} setTextWithTooltip must set full title`);
      mod.setTextWithTooltip(fakeEl, '!', { prefix: '符号：' });
      assert.equal(attrs.get('title'), '符号：!');
      mod.setTextWithTooltip(fakeEl, '   ');
      assert.equal(attrs.has('title'), false, `${label} setTextWithTooltip must clear title on empty text`);
    }

    // Shared containment tokens & critical selector bindings
    assert.match(playerTokensCss, /--ap-text-wrap:\s*anywhere/);
    assert.match(playerTokensCss, /--ap-min-flex-width:\s*0/);
    assert.match(playerRevCss, /#dockTrackArtist[\s\S]*?text-overflow:\s*ellipsis/);
    assert.match(playerRevCss, /\.float-lyric-main[\s\S]*?overflow-wrap:\s*var\(--ap-text-wrap/);
    assert.match(playerRevCss, /\.pc-profile > div[\s\S]*?min-width:\s*var\(--ap-min-flex-width/);
    assert.match(webRevCss, /--web-text-wrap:\s*anywhere/);
    assert.match(webRevCss, /--web-min-flex-width:\s*0/);
    assert.match(webRevCss, /\.hero-stage-interactive[\s\S]*?min-width:\s*var\(--web-min-flex-width/);
    assert.match(webRevCss, /\.lyric-active[\s\S]*?overflow-wrap:\s*var\(--web-text-wrap/);
    assert.match(shareHtml, /--share-text-wrap:\s*anywhere/);
    assert.match(shareHtml, /--share-min-flex-width:\s*0/);
    assert.match(shareHtml, /\.track-title,\s*\.track-artist,\s*\.quote-block[\s\S]*?overflow-wrap:\s*var\(--share-text-wrap/);

    // Tooltips & unified empty states wired across all 3 surfaces
    assert.match(playerAppJs, /setTextWithTooltip\(\$\('trackTitle'\)/);
    assert.match(playerAppJs, /setTextWithTooltip\(\$\('dockTrackArtist'\)/);
    assert.match(playerAppJs, /setTextWithTooltip\(\$\('ncmNickname'\)/);
    assert.match(playerAppJs, /class="track-title-text" title="/);
    assert.match(playerAppJs, /class="track-sub" title="/);
    assert.match(playerAppJs, /emptyMessage: res\.active/);
    assert.match(playerAppJs, /还没有自定义播放列表，可立即新建歌单/);
    assert.match(playerAppJs, /暂无已缓存歌曲，播放任意在线完整歌曲后将自动后台缓存/);
    assert.match(playerAppJs, /暂未扫描到本地曲目，可添加本机音乐目录/);
    assert.match(webMainJs, /setTextWithTooltip\(\$\('dockTitle'\)/);
    assert.match(webMainJs, /setTextWithTooltip\(\$\('miniTitle'\)/);
    assert.match(shareHtml, /setTextWithTooltip\(document\.getElementById\('shareTitle'\)/);

    // Step 35: Chinese IME composition guard & semantic form input attribute assertions
    for (const [label, mod] of [['public/js/resilience.js', playerResilience], ['website/resilience.js', webResilience]]) {
      const listeners = new Map();
      const fakeWin = {
        addEventListener: (t, fn) => {
          const arr = listeners.get(t) || [];
          arr.push(fn);
          listeners.set(t, arr);
        },
        removeEventListener: (t, fn) => {
          listeners.set(t, (listeners.get(t) || []).filter((f) => f !== fn));
        },
      };
      const api = mod.installImeFormGuard(fakeWin);
      const fire = (type, ev) => {
        for (const fn of listeners.get(type) || []) fn(ev);
      };
      const inp = { dataset: {} };
      const makeKey = (key, keyCode, isComposing) => {
        let prevented = false;
        let stopped = false;
        const ev = {
          target: inp,
          key,
          keyCode,
          which: keyCode,
          isComposing,
          preventDefault: () => { prevented = true; },
          stopImmediatePropagation: () => { stopped = true; },
        };
        fire('keydown', ev);
        return { prevented, stopped };
      };
      fire('compositionstart', { target: inp });
      const imeEnter = makeKey('Enter', 229, true);
      assert.equal(imeEnter.prevented && imeEnter.stopped, true, `${label} must block IME Enter`);
      const imeEsc = makeKey('Escape', 229, true);
      assert.equal(imeEsc.prevented && imeEsc.stopped, true, `${label} must block IME Escape`);
      fire('compositionend', { target: inp });
      const normEnter = makeKey('Enter', 13, false);
      assert.equal(normEnter.prevented || normEnter.stopped, false, `${label} must allow normal Enter after compositionend`);
      const quirk229 = makeKey('Enter', 229, false);
      assert.equal(quirk229.prevented && quirk229.stopped, true, `${label} must guard keyCode 229 Enter`);
      fire('compositionstart', { target: inp });
      assert.equal(inp.dataset.imeComposing, 'true');
      fire('blur', { target: inp });
      assert.equal(inp.dataset.imeComposing, undefined);
      api.dispose();
    }

    const requiredInputAttrs = ['autocomplete', 'autocapitalize', 'spellcheck', 'inputmode', 'enterkeyhint'];
    for (const [label, html, expectedMin] of [
      ['public/index.html', playerHtml, 24],
      ['website/index.html', webHtml, 1],
    ]) {
      const textInputs = [...html.matchAll(/<(input|textarea)\b([^>]*)>/gi)].filter((m) => {
        const type = ((m[2].match(/\btype="([^"]+)"/i) || [])[1] || (m[1].toLowerCase() === 'textarea' ? 'textarea' : 'text')).toLowerCase();
        return !['checkbox', 'radio', 'range', 'color', 'file', 'hidden'].includes(type);
      });
      assert.ok(textInputs.length >= expectedMin, `${label} expected >= ${expectedMin} text inputs, got ${textInputs.length}`);
      for (const m of textInputs) {
        for (const attr of requiredInputAttrs) {
          assert.match(m[2], new RegExp(`\\b${attr}="[^"]+"`, 'i'), `${label} input missing ${attr}: ${m[0].slice(0, 90)}`);
        }
      }
    }
    for (const id of ['remoteOrbitTextarea', 'inlineRenameInput']) {
      const m = playerAppJs.match(new RegExp(`<(?:input|textarea)[^>]*id="${id}"[^>]*>`));
      assert.ok(m, `Missing dynamic input #${id}`);
      for (const attr of requiredInputAttrs) {
        assert.match(m[0], new RegExp(`\\b${attr}="[^"]+"`, 'i'), `Dynamic #${id} missing ${attr}`);
      }
    }
    assert.match(playerAppJs, /installImeFormGuard\(window\)/);
    assert.match(playerRevJs, /e\.isComposing \|\| e\.keyCode === 229/);
    assert.match(webMainJs, /installImeFormGuard\(window\)/);
    assert.match(shareHtml, /installImeFormGuard\(window\)/);

    // Step 36: landscape short viewports, safe-area tokenization, dynamic viewport & soft keyboard guard
    for (const [label, mod] of [['public/js/resilience.js', playerResilience], ['website/resilience.js', webResilience]]) {
      const styleMap = new Map();
      const bodyClasses = new Set();
      const winListeners = new Map();
      const vvListeners = new Map();
      const docListeners = new Map();
      let scrolledIntoView = 0;
      const activeInput = {
        tagName: 'INPUT',
        type: 'search',
        getBoundingClientRect: () => ({ top: 620, bottom: 664 }),
        scrollIntoView: () => { scrolledIntoView += 1; },
      };
      const add = (m, t, fn) => { const a = m.get(t) || []; a.push(fn); m.set(t, a); };
      const rem = (m, t, fn) => { m.set(t, (m.get(t) || []).filter((f) => f !== fn)); };
      const fire = (m, t, ev = {}) => { for (const fn of m.get(t) || []) fn(ev); };
      const vv = {
        height: 844,
        offsetTop: 0,
        scale: 1,
        addEventListener: (t, fn) => add(vvListeners, t, fn),
        removeEventListener: (t, fn) => rem(vvListeners, t, fn),
      };
      const fakeDoc = {
        activeElement: activeInput,
        documentElement: {
          clientHeight: 844,
          dataset: {},
          style: { setProperty: (k, v) => styleMap.set(k, v) },
        },
        body: {
          classList: {
            toggle: (cls, force) => { if (force) bodyClasses.add(cls); else bodyClasses.delete(cls); },
            remove: (cls) => bodyClasses.delete(cls),
            contains: (cls) => bodyClasses.has(cls),
          },
        },
        addEventListener: (t, fn) => add(docListeners, t, fn),
        removeEventListener: (t, fn) => rem(docListeners, t, fn),
      };
      const fakeWin = {
        innerHeight: 844,
        visualViewport: vv,
        document: fakeDoc,
        addEventListener: (t, fn) => add(winListeners, t, fn),
        removeEventListener: (t, fn) => rem(winListeners, t, fn),
      };
      const vpApi = mod.installViewportKeyboardGuard(fakeWin, { prefix: 't' });
      assert.equal(styleMap.get('--t-vvh'), '844px', `${label} initial --t-vvh`);
      assert.equal(styleMap.get('--t-kb-offset'), '0px', `${label} initial --t-kb-offset`);
      assert.equal(vpApi.getState().kbOpen, false);

      vv.height = 480;
      fire(vvListeners, 'resize');
      assert.equal(styleMap.get('--t-vvh'), '480px', `${label} kb open --t-vvh`);
      assert.equal(styleMap.get('--t-kb-offset'), '364px', `${label} kb open --t-kb-offset`);
      assert.equal(vpApi.getState().kbOpen, true);
      assert.equal(bodyClasses.has('ap-kb-open'), true);
      assert.ok(scrolledIntoView >= 1, `${label} must scroll obscured active input into view`);

      vv.scale = 1.8;
      vv.height = 460;
      fire(vvListeners, 'resize');
      assert.equal(vpApi.getState().kbOpen, false, `${label} must not classify pinch-zoom as soft keyboard`);
      assert.equal(styleMap.get('--t-kb-offset'), '0px');

      vv.scale = 1;
      vv.height = 844;
      fire(vvListeners, 'resize');
      assert.equal(vpApi.getState().kbOpen, false);
      assert.equal(styleMap.get('--t-kb-offset'), '0px');
      assert.equal(bodyClasses.has('ap-kb-open'), false);
      vpApi.dispose();
    }

    for (const [label, src, prefix] of [
      ['public/design-tokens.css', playerTokensCss, 'ap'],
      ['website/ui-revolution.css', webRevCss, 'web'],
      ['website/share.html', shareHtml, 'share'],
    ]) {
      for (const edge of ['top', 'right', 'bottom', 'left']) {
        assert.match(src, new RegExp(`--${prefix}-safe-${edge}:[\\s\\S]*?env\\(safe-area-inset-${edge}`), `${label} missing --${prefix}-safe-${edge}`);
      }
      assert.match(src, new RegExp(`--${prefix}-vvh:\\s*100dvh`), `${label} missing --${prefix}-vvh: 100dvh`);
      assert.match(src, new RegExp(`--${prefix}-kb-offset:\\s*0px`), `${label} missing --${prefix}-kb-offset`);
    }
    assert.doesNotMatch(playerRevCss, /\b100vh\b/, 'public/ui-revolution.css must not use raw 100vh');
    assert.match(playerRevCss, /@media\s*\(orientation:\s*landscape\)\s*and\s*\(max-height:\s*500px\)/);
    assert.match(webRevCss, /@media\s*\(orientation:\s*landscape\)\s*and\s*\(max-height:\s*500px\)/);
    assert.match(shareHtml, /@media\s*\(orientation:\s*landscape\)\s*and\s*\(max-height:\s*520px\)/);
    assert.match(webRevCss, /body\.ap-web-rev\s+\.ceremony-card\s*\{[^}]*max-height:[^}]*overflow-y:\s*auto/s);
    assert.match(playerRevCss, /font-size:\s*max\(16px,/);
    assert.match(webRevCss, /font-size:\s*max\(16px,/);
    assert.match(playerAppJs, /installViewportKeyboardGuard\(window,\s*\{\s*prefix:\s*'ap'\s*\}\)/);
    assert.match(webMainJs, /installViewportKeyboardGuard\(window,\s*\{\s*prefix:\s*'web'\s*\}\)/);
    assert.match(shareHtml, /installViewportKeyboardGuard\(window,\s*\{\s*prefix:\s*'share'\s*\}\)/);
  });
});
