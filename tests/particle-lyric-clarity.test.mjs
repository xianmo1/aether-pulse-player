import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  LYRIC_CLARITY_DEFAULTS,
  resolveLyricClarityProfile,
  formatLyricDisplayLayout,
  sampleMaskPoints,
} from '../public/js/particle-morph-sampler.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const readText = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('Batch 6: particle lyric clarity defaults & adaptive line layout', () => {
  it('resolves calibrated clarity profiles for desktop, fullscreen, and mobile', () => {
    const desktop = resolveLyricClarityProfile({ viewportWidth: 1440 });
    assert.equal(desktop.tier, 'desktop');
    assert.equal(desktop.density, 0.68);
    assert.ok(desktop.sculptRatio <= 0.12);
    assert.ok(desktop.maxSculptParticles <= 10000);
    assert.equal(desktop.sampleStep, 3);
    assert.ok(desktop.coreAlpha > desktop.edgeAlpha);
    assert.ok(desktop.bgDimFactor <= 0.35);

    const fsProf = resolveLyricClarityProfile({ viewportWidth: 1920, isFullscreen: true });
    assert.equal(fsProf.tier, 'fullscreen');
    assert.equal(fsProf.density, 0.68);
    assert.ok(fsProf.sculptRatio <= 0.12);
    assert.ok(fsProf.maxSculptParticles <= 11500);
    assert.equal(fsProf.sampleStep, 3);
    assert.ok(fsProf.coreAlpha > fsProf.edgeAlpha);
    assert.ok(fsProf.bgDimFactor <= 0.35);

    const mob = resolveLyricClarityProfile({ viewportWidth: 390, isMobile: true });
    assert.equal(mob.tier, 'mobile');
    assert.equal(mob.density, 0.58);
    assert.ok(mob.sculptRatio <= 0.1);
    assert.ok(mob.maxSculptParticles <= 4500);
    assert.equal(mob.sampleStep, 3);
    assert.ok(mob.coreAlpha > mob.edgeAlpha);
    assert.ok(mob.bgDimFactor <= 0.30);
  });

  it('adapts short, normal, and long lyric lines without overscaling or cramming', () => {
    const shortLayout = formatLyricDisplayLayout('星海醒', LYRIC_CLARITY_DEFAULTS.desktop);
    assert.equal(shortLayout.bucket, 'short');
    assert.equal(shortLayout.lineCount, 1);
    assert.ok(shortLayout.fontScale < 1);
    assert.ok(shortLayout.canvasFontPx <= 56);

    const normalLayout = formatLyricDisplayLayout('微光在静谧的夜色里苏醒', LYRIC_CLARITY_DEFAULTS.desktop);
    assert.equal(normalLayout.bucket, 'normal');
    assert.equal(normalLayout.lineCount, 1);
    assert.equal(normalLayout.fontScale, 1);

    const longText = '霓虹碎影落在繁星梦境里，每一次呼吸都在宇宙回响';
    const longLayout = formatLyricDisplayLayout(longText, LYRIC_CLARITY_DEFAULTS.desktop);
    assert.equal(longLayout.bucket, 'long');
    assert.equal(longLayout.lineCount, 2);
    assert.ok(longLayout.lines[0].endsWith('，'), `expected split after comma, got: ${longLayout.lines[0]}`);
    assert.ok(longLayout.lines[0].length > 0 && longLayout.lines[1].length > 0);
    assert.ok(longLayout.fontScale >= 0.80 && longLayout.fontScale <= 0.92);
  });

  it('encodes continuous stroke core weights when encodeEdgeWeight=true and preserves w=1.0 by default', () => {
    const W = 24;
    const H = 24;
    const mask = new Uint8Array(W * H);
    // Solid 8x8 square: interior pixels have 4 neighbors, corners/edges have fewer
    for (let y = 8; y < 16; y++) {
      for (let x = 8; x < 16; x++) {
        mask[y * W + x] = 255;
      }
    }

    const legacy = sampleMaskPoints(mask, W, H, 1000, {
      stride: 1,
      sculptRatio: 0.2,
      step: 1,
    });
    for (let i = 0; i < legacy.activeCount; i++) {
      assert.equal(legacy.buffer[i * 4 + 3], 1.0);
    }

    const weighted = sampleMaskPoints(mask, W, H, 2000, {
      stride: 1,
      sculptRatio: 0.5,
      maxSculptParticles: 120,
      step: 1,
      encodeEdgeWeight: true,
    });
    assert.equal(weighted.activeCount, 120);
    let minW = Infinity;
    let maxW = -Infinity;
    for (let i = 0; i < weighted.activeCount; i++) {
      const w = weighted.buffer[i * 4 + 3];
      assert.ok(w >= 0.55 && w <= 1.0, `w=${w} out of [0.55, 1.0]`);
      minW = Math.min(minW, w);
      maxW = Math.max(maxW, w);
    }
    assert.ok(maxW > minW, `expected interior weight (${maxW}) > edge weight (${minW})`);
  });

  it('wires player default density slider, shader uniforms, and website phrase-wrap spans', () => {
    const html = readText('public/index.html');
    assert.match(html, /id="densityVal">68%</);
    assert.match(html, /id="densitySlider"[^>]*value="68"/);

    const engine = readText('public/js/particle-engine.js');
    assert.match(engine, /uniform\s+vec4\s+uLyricSafeZone;/);
    assert.match(engine, /uniform\s+float\s+uBgLyricDim;/);
    assert.match(engine, /out\s+float\s+vSculptCore;/);
    assert.match(engine, /in\s+float\s+vSculptCore;/);
    assert.match(engine, /this\.density\s*=\s*LYRIC_CLARITY_DEFAULTS\.desktop\.density;/);

    const app = readText('public/js/app.js');
    assert.match(app, /const initDensity = isMobile \? 0\.58 : 0\.68;/);
    assert.match(app, /densityVal'\)\.textContent = '58%'/);

    const webHtml = readText('website/index.html');
    assert.match(webHtml, /id="heroMainTitle"[^>]*><span class="hero-title-seg">Apple 液态玻璃<\/span><span class="hero-title-sep"[^>]*> · <\/span><span class="hero-title-seg">实时粒子音乐播放器<\/span><\/h1>/);

    const webCss = readText('website/ui-revolution.css');
    assert.match(webCss, /\.hero-title-seg\s*\{[^}]*white-space:\s*nowrap;/);
  });
});
