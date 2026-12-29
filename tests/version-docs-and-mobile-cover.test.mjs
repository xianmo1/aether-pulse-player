import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const readText = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const escapeRegExp = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function countLiveSuitesAndTests() {
  const testDir = path.join(ROOT, 'tests');
  let suites = 0;
  let tests = 0;
  for (const name of fs.readdirSync(testDir)) {
    if (!name.endsWith('.test.mjs')) continue;
    const src = fs.readFileSync(path.join(testDir, name), 'utf8');
    suites += (src.match(/^\s*describe\s*\(/gm) || []).length;
    tests += (src.match(/^\s*(?:it|test)\s*\(/gm) || []).length;
  }
  return { suites, tests };
}

describe('Step 8: version/docs consistency & mobile 44px cover button layout', () => {
  it('syncs website/version.json, website/index.html, website/main.js, and website/hero-copy.md dynamically without drift', () => {
    const pkg = JSON.parse(readText('package.json'));
    const ver = JSON.parse(readText('website/version.json'));
    const { suites: actualSuites, tests: actualTests } = countLiveSuitesAndTests();

    assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
    assert.match(ver.version, /^\d+\.\d+\.\d+$/);
    assert.equal(ver.tag, `v${ver.version}`);
    assert.ok(ver.releaseUrl.endsWith(`/releases/tag/${ver.tag}`), `releaseUrl must pin /releases/tag/${ver.tag}`);

    const verEsc = escapeRegExp(ver.version);
    const tagEsc = escapeRegExp(ver.tag);
    const pkgEsc = escapeRegExp(pkg.version);
    const assets = Object.values(ver.assets || {});
    assert.equal(assets.length, 10);
    for (const a of assets) {
      assert.match(a.url, new RegExp(`/releases/download/${tagEsc}/`));
      assert.match(a.sha256, /^[a-f0-9]{64}$/);
      assert.ok(a.size > 1_000_000);
    }

    const html = readText('website/index.html');
    assert.match(html, new RegExp(`og:title"[^>]*${tagEsc}`));
    assert.match(html, new RegExp(`"softwareVersion":\\s*"${verEsc}"`));
    assert.match(html, new RegExp(`"downloadUrl":\\s*"${escapeRegExp(ver.releaseUrl)}"`));
    assert.doesNotMatch(html, /\/releases\/latest/);
    assert.match(html, new RegExp(`id="navVersion">${tagEsc}<`));
    assert.match(html, new RegExp(`id="dlVersionTag">${tagEsc}<`));
    assert.match(html, new RegExp(`id="footerVersion">${tagEsc}<`));
    assert.match(html, new RegExp(`id="shaSumsLink"[^>]*releases/download/${tagEsc}/SHA256SUMS\\.txt`));
    assert.match(html, new RegExp(`styles\\.css\\?v=${pkgEsc}`));
    assert.match(html, new RegExp(`ui-revolution\\.css\\?v=${pkgEsc}`));
    assert.match(html, new RegExp(`main\\.js\\?v=${pkgEsc}`));
    assert.match(html, new RegExp(`ui-revolution\\.js\\?v=${pkgEsc}`));
    assert.match(html, new RegExp(`id="statTests"[^>]*aria-label="${actualTests} 项自动化测试"`));
    assert.match(html, new RegExp(`${actualSuites} 大套件`));
    assert.doesNotMatch(html, /v2\.9\.36|v2\.2\.0/);

    const mainJs = readText('website/main.js');
    assert.match(mainJs, new RegExp(`const FALLBACK_VERSION = '${tagEsc}';`));
    assert.match(mainJs, /\$\('footerVersion'\)/);
    assert.match(mainJs, new RegExp(`releases/download/${tagEsc}/Aether-Pulse-${verEsc}-mac-x64\\.zip`));
    assert.match(mainJs, new RegExp(`BreathingParticleStat\\(\\$\\('statTests'\\),\\s*\\{\\s*text:\\s*'${actualTests}'`));
    assert.doesNotMatch(mainJs, /\/releases\/latest/);
    assert.doesNotMatch(mainJs, /v2\.9\.36|v2\.9\.48/);

    const heroCopy = readText('website/hero-copy.md');
    const heroVerHits = heroCopy.match(/v2\.9\.\d+/g) || [];
    assert.ok(heroVerHits.length >= 3, 'website/hero-copy.md should carry versioned CTA sub-captions');
    for (const h of heroVerHits) {
      assert.equal(h, ver.tag, `website/hero-copy.md version ${h} must match website/version.json ${ver.tag}`);
    }
    assert.doesNotMatch(heroCopy, /v2\.9\.48|v2\.9\.45/);
  });

  it('syncs README.md, docs/hero-banner.svg, docs specs, and release workflow dynamically to package/version/test counts', () => {
    const pkg = JSON.parse(readText('package.json'));
    const ver = JSON.parse(readText('website/version.json'));
    const { suites: actualSuites, tests: actualTests } = countLiveSuitesAndTests();
    const verEsc = escapeRegExp(ver.version);
    const tagEsc = escapeRegExp(ver.tag);
    const pkgEsc = escapeRegExp(pkg.version);

    const readme = readText('README.md');
    const dlSection = readme.slice(readme.indexOf('## 全平台下载与支持分层'));
    assert.doesNotMatch(dlSection, /v2\.2\.0|2\.2\.0|20 种星云宇宙|全套 20 宇宙/);
    assert.match(dlSection, new RegExp(`releases/tag/${tagEsc}`));
    assert.match(dlSection, new RegExp(`releases/download/${tagEsc}/Aether-Pulse-Setup-${verEsc}\\.exe`));
    assert.match(dlSection, new RegExp(`releases/download/${tagEsc}/Aether-Pulse-Android-HarmonyOS-${verEsc}\\.apk`));
    assert.match(dlSection, new RegExp(`releases/download/${tagEsc}/Aether-Pulse-iOS-${verEsc}-unsigned\\.ipa`));
    assert.match(dlSection, new RegExp(`releases/download/${tagEsc}/Aether-Pulse-HarmonyOS-NEXT-Project-${verEsc}\\.zip`));
    assert.match(readme, new RegExp(`href="https://github\\.com/xianmo1/aether-pulse-player/releases/tag/${tagEsc}"><img src="https://img\\.shields\\.io/badge/Release-${tagEsc}-52dbff\\?style=for-the-badge"`));
    assert.match(readme, new RegExp(`badge/Dev-v${pkgEsc}-38bdf8\\?style=for-the-badge`));
    assert.match(readme, new RegExp(`${actualTests}_Passing_\\(${actualSuites}_Suites\\)`));
    assert.match(readme, new RegExp(`${actualSuites} 大测试套件 ${actualTests} 项测试`));
    assert.match(readme, new RegExp(`最新公开版 ${tagEsc} · 开发线 v${pkgEsc} · ${actualSuites} 套件 / ${actualTests} 项测试全绿`));
    assert.match(readme, new RegExp(`### 1\\. [^\\n]*（v1\\.7\\.0 – v${pkgEsc} 核心亮点）`));
    assert.match(readme, new RegExp(`\\*\\*${actualTests} 项\\*\\* \`node:test\` 单元测试（${actualSuites} 大套件`));
    assert.doesNotMatch(readme, /img\.shields\.io\/github\/v\/release\//);
    assert.doesNotMatch(readme, /releases\/latest/);
    assert.doesNotMatch(readme, /\b467\b|\b161\b/);

    const svg = readText('docs/hero-banner.svg');
    assert.match(svg, new RegExp(`V${pkgEsc} · 25 GPU UNIVERSES · ${actualSuites} SUITES · ${actualTests} TESTS`));
    const pillRect = svg.match(/<rect x="74" y="64" width="(\d+)" height="30"/);
    assert.ok(pillRect && Number(pillRect[1]) >= 460, 'hero-banner.svg top live pill width must be >= 460px to fit text cleanly');

    const shareSpec = readText('docs/share-card-spec.md');
    assert.match(shareSpec, new RegExp(`v${pkgEsc} · 89K 粒子舞台`));
    assert.doesNotMatch(shareSpec, /v2\.9\.48/);

    const checklist = readText('docs/ui-acceptance-checklist.md');
    assert.match(checklist, new RegExp(`${actualSuites} suites / ${actualTests} tests`));

    const releaseYml = readText('.github/workflows/release.yml');
    assert.match(releaseYml, new RegExp(`（${actualTests} 测试）`));
    assert.match(releaseYml, new RegExp(`（${actualSuites} 套件 / ${actualTests} 项测试全绿）`));
    assert.match(releaseYml, new RegExp(`\\*\\*${actualTests} 项测试（${actualSuites} 套件，0 失败）\\*\\*`));
  });

  it('decouples mobile 1:1 #coverWell from 44px cover action buttons and disables mobile 3D tilt', () => {
    const css = readText('public/ui-revolution.css');
    assert.match(css, /@media\s*\(max-width:\s*768px\)[\s\S]*#coverShowcase\s+#coverWell\s*\{[^}]*width:\s*min\(100%,\s*208px\);[^}]*margin-inline:\s*auto;/);
    assert.match(css, /#coverShowcase\s+\.cover-meta-actions\s+\.cover-ghost-btn\s*\{[^}]*min-width:\s*var\(--ap-hit-mobile\);[^}]*min-height:\s*var\(--ap-hit-mobile\);/);

    const appJs = readText('public/js/app.js');
    assert.match(appJs, /if\s*\(window\.innerWidth\s*<=\s*768\)\s*\{\s*\/\/\s*Skip 3D hover tilt on mobile/);
  });
});
