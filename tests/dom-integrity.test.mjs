import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function collectMissingDomIds(htmlFiles, jsFiles) {
  const htmlIds = new Set();
  for (const hf of htmlFiles) {
    const html = fs.readFileSync(path.resolve(hf), 'utf8');
    for (const m of html.matchAll(/\bid=["']([^"']+)["']/g)) {
      htmlIds.add(m[1]);
    }
  }

  const dynamicIds = new Set();
  for (const jf of jsFiles) {
    const src = fs.readFileSync(path.resolve(jf), 'utf8');
    for (const m of src.matchAll(/\bid=["']([^"'${}]+)["']/g)) {
      dynamicIds.add(m[1]);
    }
    for (const m of src.matchAll(/\.id\s*=\s*["']([^"']+)["']/g)) {
      dynamicIds.add(m[1]);
    }
  }

  const missing = [];
  for (const jf of jsFiles) {
    const src = fs.readFileSync(path.resolve(jf), 'utf8');
    const refs = new Set([
      ...[...src.matchAll(/(?:^|[^A-Za-z0-9_$])(?:\$|getElementById)\(\s*["']([^"']+)["']\s*\)/g)].map(
        (m) => m[1]
      ),
      ...[...src.matchAll(/querySelector(?:All)?\(\s*["']#([A-Za-z0-9_-]+)/g)].map((m) => m[1]),
    ]);
    for (const id of refs) {
      if (!htmlIds.has(id) && !dynamicIds.has(id)) {
        missing.push(`${jf}: #${id}`);
      }
    }
  }
  return missing;
}

describe('DOM ID cross-reference integrity (player + website)', () => {
  it('ensures every static DOM ID referenced in public/js/*.js exists in public/index.html or dynamic JS templates', () => {
    const pubJs = fs
      .readdirSync(path.resolve('public/js'))
      .filter((f) => f.endsWith('.js'))
      .map((f) => `public/js/${f}`);
    const missing = collectMissingDomIds(['public/index.html'], pubJs);
    assert.deepEqual(missing, [], `Dead DOM ID references in player JS:\n${missing.join('\n')}`);
  });

  it('ensures every static DOM ID referenced in website/*.js exists in website HTML or dynamic JS templates', () => {
    const webJs = ['website/main.js', 'website/widgets.js', 'website/webgl-stage.js'].filter((f) =>
      fs.existsSync(path.resolve(f))
    );
    const missing = collectMissingDomIds(['website/index.html', 'website/share.html'], webJs);
    assert.deepEqual(missing, [], `Dead DOM ID references in website JS:\n${missing.join('\n')}`);
  });
});
