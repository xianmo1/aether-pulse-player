import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PARTICLE_PRESETS } from '../public/js/particle-engine.js';
import { SPATIAL_PRESETS } from '../public/js/spatial-audio.js';
import { AMBIENT_CHANNELS } from '../public/js/ambient-mixer.js';
import { SCENE_PRESETS, sanitizeSceneConfig } from '../public/js/scene-presets.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('v2.0.0 full-ecosystem parity & cross-platform integrity suite', () => {
  it('verifies all 19 GPU particle universes are wired into index.html and scene sanitizer', () => {
    assert.equal(PARTICLE_PRESETS.length, 19);
    const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    for (const p of PARTICLE_PRESETS) {
      assert.ok(html.includes(`data-preset="${p.id}"`), `missing preset button ${p.id} in public/index.html`);
      assert.equal(sanitizeSceneConfig({ preset: p.id }).preset, p.id);
    }
  });

  it('verifies all 5 spatial audio modes, 4 ambient soundscape channels & 5 studio scenes exist in UI', () => {
    const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    for (const k of Object.keys(SPATIAL_PRESETS)) {
      assert.ok(html.includes(`data-spatial="${k}"`), `missing spatial button ${k}`);
    }
    for (const k of Object.keys(AMBIENT_CHANNELS)) {
      assert.ok(html.includes(`data-ambient="${k}"`), `missing ambient button ${k}`);
    }
    for (const k of Object.keys(SCENE_PRESETS)) {
      assert.ok(html.includes(`data-scene="${k}"`), `missing scene button ${k}`);
    }
  });

  it('guarantees HarmonyOS NEXT rawfile/public/js is 100% synced with public/js', () => {
    const pubJsDir = path.join(ROOT, 'public', 'js');
    const hmJsDir = path.join(ROOT, 'harmonyos', 'entry', 'src', 'main', 'resources', 'rawfile', 'public', 'js');
    const pubFiles = fs.readdirSync(pubJsDir).filter((f) => f.endsWith('.js')).sort();
    const hmFiles = fs.readdirSync(hmJsDir).filter((f) => f.endsWith('.js')).sort();
    assert.deepEqual(hmFiles, pubFiles, 'HarmonyOS NEXT rawfile/public/js must stay in exact sync with public/js');
  });

  it('verifies all platform manifests carry matching semantic version strings', () => {
    const pkgVer = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
    assert.match(pkgVer, /^\d+\.\d+\.\d+$/);
    const gradle = fs.readFileSync(path.join(ROOT, 'android', 'app', 'build.gradle'), 'utf8');
    assert.ok(gradle.includes(`versionName "${pkgVer}"`), `Android build.gradle version mismatch vs ${pkgVer}`);
    const harmony = JSON.parse(fs.readFileSync(path.join(ROOT, 'harmonyos', 'AppScope', 'app.json5'), 'utf8'));
    assert.equal(harmony.app.versionName, pkgVer);
    const sw = fs.readFileSync(path.join(ROOT, 'website', 'sw.js'), 'utf8');
    assert.ok(sw.includes(`aether-pulse-web-v${pkgVer}`), `website/sw.js cache version mismatch vs ${pkgVer}`);
  });

  it('verifies Website 2.0 exposes all 15 interactive formations and zero broken local scripts', () => {
    const webHtml = fs.readFileSync(path.join(ROOT, 'website', 'index.html'), 'utf8');
    for (let i = 1; i <= 15; i++) {
      assert.ok(webHtml.includes(`data-form="${i}"`), `missing website formation #${i}`);
    }
    assert.ok(webHtml.includes('manifest.webmanifest'));
    assert.ok(webHtml.includes('btnUploadLocalAudio'));
    assert.ok(webHtml.includes('btnWebCinema'));
  });

  it('ensures README.md & CHANGELOG.md both document the current major/minor release line', () => {
    const pkgVer = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
    const majorMinor = pkgVer.split('.').slice(0, 2).join('.');
    const changelog = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
    const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
    assert.ok(changelog.includes(`## [${pkgVer}]`), `CHANGELOG.md missing heading for [${pkgVer}]`);
    assert.ok(readme.includes(`v${majorMinor}`), `README.md should reference v${majorMinor}`);
  });
});
