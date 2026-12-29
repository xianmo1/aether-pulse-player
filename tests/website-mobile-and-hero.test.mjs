import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  resolveParticleBudget,
  resolveHeroParticleProfile,
} from '../website/mobile-stage-utils.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('website mobile layout & Hero particle density calibration (ui-revolution Batch 5)', () => {
  it('reduces Hero particle density & brightness cleanly on desktop and more strongly on mobile', () => {
    const deskBudget = resolveParticleBudget({ width: 1440, height: 900, cores: 8, deviceMemory: 16 });
    const deskHero = resolveHeroParticleProfile(deskBudget);
    assert.equal(deskBudget.particleCount, 89000);
    assert.equal(deskHero.activeDrawCount, 64080);
    assert.equal(deskHero.reductionPct, 28);
    assert.equal(deskHero.brightnessScale, 0.76);
    assert.equal(deskHero.nebulaDimScale, 0.78);

    const mobHigh = resolveHeroParticleProfile(
      resolveParticleBudget({ width: 430, height: 932, cores: 8, deviceMemory: 8, dpr: 3, coarsePointer: true })
    );
    assert.equal(mobHigh.activeDrawCount, 13440);
    assert.ok(mobHigh.reductionPct >= 45 && mobHigh.brightnessScale <= 0.56 && mobHigh.nebulaDimScale <= 0.62);

    const mobBal = resolveHeroParticleProfile(
      resolveParticleBudget({ width: 390, height: 844, cores: 4, deviceMemory: 4, coarsePointer: true })
    );
    assert.equal(mobBal.activeDrawCount, 9000);
    assert.ok(mobBal.reductionPct >= 45 && mobBal.brightnessScale <= 0.56 && mobBal.nebulaDimScale <= 0.62);

    const mobEco = resolveHeroParticleProfile(
      resolveParticleBudget({ width: 360, height: 800, cores: 4, deviceMemory: 3, coarsePointer: true })
    );
    assert.equal(mobEco.activeDrawCount, 6600);
    assert.ok(mobEco.reductionPct >= 45 && mobEco.brightnessScale <= 0.54 && mobEco.nebulaDimScale <= 0.60);
  });

  it('wires uDimScale, uDensityAlpha, uPointScale & fallback scaling in website/webgl-stage.js', () => {
    const src = fs.readFileSync(path.join(ROOT, 'website/webgl-stage.js'), 'utf8');
    assert.match(src, /resolveHeroParticleProfile/);
    assert.match(src, /uniform float uDimScale;/);
    assert.match(src, /uniform float uDensityAlpha;/);
    assert.match(src, /uniform float uPointScale;/);
    assert.match(src, /this\.heroProfile = resolveHeroParticleProfile\(this\.perfBudget\)/);
    assert.match(src, /window\.__AETHER_WEB_PARTICLES__/);
  });

  it('exposes visible Hero brand title/tagline and eliminates double-glass navbar without nested @media', () => {
    const html = fs.readFileSync(path.join(ROOT, 'website/index.html'), 'utf8');
    const css = fs.readFileSync(path.join(ROOT, 'website/ui-revolution.css'), 'utf8');
    const js = fs.readFileSync(path.join(ROOT, 'website/ui-revolution.js'), 'utf8');

    assert.match(html, /id="heroBrandHead"/);
    assert.match(html, /id="heroMainTitle"/);
    assert.match(html, /id="heroTagline"/);
    assert.doesNotMatch(html, /<h1 class="sr-only">/);
    assert.match(html, /id="heroBringHomeBtn"/);
    assert.match(html, /id="heroBringHomeLabel"/);

    assert.match(css, /\.nav-shell\s*\{[\s\S]*backdrop-filter:\s*none\s*!important/);
    assert.match(css, /#heroPlayerDock[\s\S]*order:\s*3/);
    assert.match(css, /\.cover-world-wrap[\s\S]*order:\s*4/);
    // Ensure zero nested @media blocks (compatibility guard for older WebViews)
    const mediaStarts = [...css.matchAll(/@media\s*\([^)]+\)\s*\{/g)];
    for (let i = 0; i < mediaStarts.length; i++) {
      let depth = 1;
      let pos = mediaStarts[i].index + mediaStarts[i][0].length;
      while (pos < css.length && depth > 0) {
        if (css[pos] === '{') depth += 1;
        else if (css[pos] === '}') depth -= 1;
        else if (depth > 0 && css.startsWith('@media', pos)) {
          assert.fail('website/ui-revolution.css must not nest @media inside @media');
        }
        pos += 1;
      }
    }

    assert.match(js, /querySelector\('#heroBringHomeLabel'\)/);
    assert.match(js, /heroCtaAboveFold/);
  });
});
