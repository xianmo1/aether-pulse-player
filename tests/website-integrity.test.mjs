import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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
  });
});
