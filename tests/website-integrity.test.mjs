import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, '..', 'website');

describe('website-integrity (v1.8.1) DOM hooks, local assets, SEO & manifest guard', () => {
  it('ensures every DOM ID queried in website/main.js exists in website/index.html', () => {
    const html = fs.readFileSync(path.join(WEB_DIR, 'index.html'), 'utf8');
    const mainJs = fs.readFileSync(path.join(WEB_DIR, 'main.js'), 'utf8');
    const missing = [];
    for (const m of mainJs.matchAll(/\$\('([^']+)'\)/g)) {
      if (!html.includes(`id="${m[1]}"`)) missing.push(m[1]);
    }
    assert.deepEqual(missing, [], `Missing DOM IDs in website/index.html: ${missing.join(', ')}`);
  });

  it('verifies all local relative assets, OG card, JSON-LD & version.json SHA-256 format', () => {
    const html = fs.readFileSync(path.join(WEB_DIR, 'index.html'), 'utf8');
    for (const m of html.matchAll(/(?:src|href)="\.\/([^"?#]+)(?:\?[^"]*)?"/g)) {
      const full = path.join(WEB_DIR, m[1]);
      assert.ok(fs.existsSync(full), `Missing local website asset: ${m[1]}`);
    }
    assert.ok(html.includes('property="og:image"'));
    assert.ok(html.includes('assets/og-card.png'));
    assert.ok(html.includes('application/ld+json'));
    assert.ok(html.includes('id="heroDemoShowcase"'), 'missing Hero demo showcase container');
    assert.ok(html.includes('./assets/demo-stage-worlds.gif'), 'missing Hero demo GIF asset reference');
    const heroDemoBuf = fs.readFileSync(path.join(WEB_DIR, 'assets/demo-stage-worlds.gif'));
    assert.equal(heroDemoBuf.subarray(0, 6).toString('ascii'), 'GIF89a');
    const sha16 = (b) => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);
    const docsDemoBuf = fs.readFileSync(path.resolve(__dirname, '..', 'docs/demo-stage-worlds.gif'));
    assert.ok(heroDemoBuf.equals(docsDemoBuf), 'website/assets/demo-stage-worlds.gif must match docs/ copy');
    assert.notEqual(sha16(heroDemoBuf), 'bc73a2851e48a2f5', 'old cross-fade demo-stage-worlds.gif must not return');
    for (let i = 0; i < heroDemoBuf.length - 7; i++) {
      if (heroDemoBuf[i] === 0x21 && heroDemoBuf[i + 1] === 0xf9 && heroDemoBuf[i + 2] === 0x04) {
        assert.ok(heroDemoBuf.readUInt16LE(i + 4) * 10 >= 500, 'demo-stage-worlds.gif must not contain <500ms cross-fade frames');
      }
    }
    const webLyricBuf = fs.readFileSync(path.join(WEB_DIR, 'assets/preview-lyric-video.gif'));
    const docsLyricBuf = fs.readFileSync(path.resolve(__dirname, '..', 'docs/preview-lyric-video.gif'));
    assert.equal(webLyricBuf.subarray(0, 6).toString('ascii'), 'GIF89a');
    assert.ok(webLyricBuf.equals(docsLyricBuf), 'website/assets/preview-lyric-video.gif must match docs/ copy');
    assert.notEqual(sha16(webLyricBuf), '783067ca2e9b444d', 'old V1.7 watermarked preview-lyric-video.gif must not return');

    const ver = JSON.parse(fs.readFileSync(path.join(WEB_DIR, 'version.json'), 'utf8'));
    assert.match(ver.version, /^\d+\.\d+\.\d+$/);
    const assets = Object.values(ver.assets || {});
    assert.equal(assets.length, 10);
    for (const a of assets) {
      assert.match(a.sha256, /^[a-f0-9]{64}$/);
      assert.ok(a.size > 1_000_000);
    }

    // Regression guard: ensure keydown & SW registration are never accidentally duplicated inside animation loop()
    const mainJs = fs.readFileSync(path.join(WEB_DIR, 'main.js'), 'utf8');
    assert.equal((mainJs.match(/window\.addEventListener\('keydown'/g) || []).length, 1);
    assert.equal((mainJs.match(/serviceWorker\.register\(/g) || []).length, 1);

    // Mobile responsive & gyroscope guard (v2.0.6)
    const css = fs.readFileSync(path.join(WEB_DIR, 'styles.css'), 'utf8');
    assert.ok(css.includes('[hidden] { display: none !important; }'), 'missing global [hidden] override guard');
    assert.ok(css.includes('@media (max-width: 768px)'), 'missing mobile 768px breakpoint');
    assert.ok(css.includes('min-height: 44px'), 'missing >=44px mobile touch target guarantee');
    assert.ok(html.includes('id="btnWebGyro"'), 'missing gyroscope liquid flow button');
    assert.ok(mainJs.includes('deviceorientation'), 'missing deviceorientation gyro listener');
  });

  it('verifies all local relative assets in website/share.html exist on disk (zero 404 icons)', () => {
    const shareHtml = fs.readFileSync(path.join(WEB_DIR, 'share.html'), 'utf8');
    for (const m of shareHtml.matchAll(/(?:src|href)="\.\/([^"?#]+)(?:\?[^"]*)?"/g)) {
      const full = path.join(WEB_DIR, m[1]);
      assert.ok(fs.existsSync(full), `Missing local asset referenced in website/share.html: ${m[1]}`);
    }
  });
});
