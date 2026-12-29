import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const readText = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('Step 8: version/docs consistency & mobile 44px cover button layout', () => {
  it('syncs website/version.json, website/index.html, and website/main.js to live release v2.9.46', () => {
    const ver = JSON.parse(readText('website/version.json'));
    assert.equal(ver.version, '2.9.46');
    assert.equal(ver.tag, 'v2.9.46');
    const assets = Object.values(ver.assets || {});
    assert.equal(assets.length, 10);
    for (const a of assets) {
      assert.match(a.url, /\/releases\/download\/v2\.9\.46\//);
      assert.match(a.sha256, /^[a-f0-9]{64}$/);
      assert.ok(a.size > 1_000_000);
    }

    const html = readText('website/index.html');
    assert.match(html, /og:title"[^>]*v2\.9\.46/);
    assert.match(html, /"softwareVersion":\s*"2\.9\.46"/);
    assert.match(html, /id="navVersion">v2\.9\.46</);
    assert.match(html, /id="dlVersionTag">v2\.9\.46</);
    assert.match(html, /id="footerVersion">v2\.9\.46</);
    assert.match(html, /id="shaSumsLink"[^>]*releases\/download\/v2\.9\.46\/SHA256SUMS\.txt/);
    assert.doesNotMatch(html, /v2\.9\.36|v2\.2\.0/);

    const mainJs = readText('website/main.js');
    assert.match(mainJs, /const FALLBACK_VERSION = 'v2\.9\.46';/);
    assert.match(mainJs, /\$\('footerVersion'\)/);
    assert.match(mainJs, /releases\/download\/v2\.9\.46\/Aether-Pulse-2\.9\.46-mac-x64\.zip/);
    assert.doesNotMatch(mainJs, /v2\.9\.36|v2\.9\.48/);
  });

  it('syncs README.md download table and docs/hero-banner.svg to v2.9.46 / 25 universes / 163 suites / 472 tests', () => {
    const readme = readText('README.md');
    const dlSection = readme.slice(readme.indexOf('## 全平台下载与支持分层'));
    assert.doesNotMatch(dlSection, /v2\.2\.0|2\.2\.0|20 种星云宇宙|全套 20 宇宙/);
    assert.match(dlSection, /releases\/tag\/v2\.9\.46/);
    assert.match(dlSection, /releases\/download\/v2\.9\.46\/Aether-Pulse-Setup-2\.9\.46\.exe/);
    assert.match(dlSection, /releases\/download\/v2\.9\.46\/Aether-Pulse-Android-HarmonyOS-2\.9\.46\.apk/);
    assert.match(dlSection, /releases\/download\/v2\.9\.46\/Aether-Pulse-iOS-2\.9\.46-unsigned\.ipa/);
    assert.match(dlSection, /releases\/download\/v2\.9\.46\/Aether-Pulse-HarmonyOS-NEXT-Project-2\.9\.46\.zip/);
    assert.match(readme, /472_Passing_\(163_Suites\)/);
    assert.match(readme, /href="https:\/\/github\.com\/xianmo1\/aether-pulse-player\/releases\/tag\/v2\.9\.46"><img src="https:\/\/img\.shields\.io\/badge\/Release-v2\.9\.46-52dbff\?style=for-the-badge"/);
    assert.doesNotMatch(readme, /img\.shields\.io\/github\/v\/release\//);
    assert.doesNotMatch(readme, /releases\/latest/);

    const svg = readText('docs/hero-banner.svg');
    assert.match(svg, /V2\.9\.46 · 25 GPU UNIVERSES · 163 SUITES · 472 TESTS/);
  });

  it('decouples mobile 1:1 #coverWell from 44px cover action buttons and disables mobile 3D tilt', () => {
    const css = readText('public/ui-revolution.css');
    assert.match(css, /@media\s*\(max-width:\s*768px\)[\s\S]*#coverShowcase\s+#coverWell\s*\{[^}]*width:\s*min\(100%,\s*208px\);[^}]*margin-inline:\s*auto;/);
    assert.match(css, /#coverShowcase\s+\.cover-meta-actions\s+\.cover-ghost-btn\s*\{[^}]*min-width:\s*var\(--ap-hit-mobile\);[^}]*min-height:\s*var\(--ap-hit-mobile\);/);

    const appJs = readText('public/js/app.js');
    assert.match(appJs, /if\s*\(window\.innerWidth\s*<=\s*768\)\s*\{\s*\/\/\s*Skip 3D hover tilt on mobile/);
  });
});
