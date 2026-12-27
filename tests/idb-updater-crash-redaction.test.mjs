import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sanitizeCrashText } from '../public/js/crash-diagnostics.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

describe('v2.9.32 (390 Tests Milestone!) IDB retry/invalidation, updater check races & crash PII redaction', () => {
  it('redacts forward-slash Windows file:///C:/Users paths, QQ/KuGou tokens, Authorization headers & TLS ?fp=', () => {
    const raw = [
      'Error at file:///C:/Users/AliceSecret/AppData/Local/app.js:42:10',
      'Backslash C:\\Users\\BobSecret\\Music\\test.mp3',
      'Cookie: p_skey=abc123; skey=@xyz999; KugooID=88812345; kg_dfid=deadbeef',
      'URL https://192.168.1.8:51234/sync/0123456789abcdef0123456789abcdef?fp=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      'Authorization: Basic dXNlcjpwYXNz',
    ].join('\n');
    const clean = sanitizeCrashText(raw);
    assert.equal(clean.includes('AliceSecret'), false, 'forward-slash Windows username leaked');
    assert.equal(clean.includes('BobSecret'), false, 'backslash Windows username leaked');
    assert.equal(clean.includes('abc123'), false, 'p_skey leaked');
    assert.equal(clean.includes('@xyz999'), false, 'skey leaked');
    assert.equal(clean.includes('88812345'), false, 'KugooID leaked');
    assert.equal(clean.includes('deadbeef'), false, 'kg_dfid leaked');
    assert.equal(clean.includes('dXNlcjpwYXNz'), false, 'Authorization header leaked');
    assert.match(clean, /\?fp=<REDACTED>/);
    assert.match(clean, /\/sync\/<REDACTED>/);
  });

  it('resets failed IndexedDB open promises and invalidates cached Blob URLs on quality re-cache', () => {
    const src = fs.readFileSync(path.join(ROOT, 'public/js/offline-cache-client.js'), 'utf8');
    assert.match(src, /\.catch\(\(\) => \{\s*\/\/[^\n]*\n\s*dbPromise = null;\s*return null;\s*\}\)/);
    assert.match(src, /saveMobileCachedTrack[\s\S]{0,600}blobUrlCache\.delete\(key\)/);
    assert.match(src, /r\.lyric\.ytlrc/);
  });

  it('guards updater-ui checkForUpdates against overlapping/active-download clobbering and clears stale Android errors', () => {
    const src = fs.readFileSync(path.join(ROOT, 'public/js/updater-ui.js'), 'utf8');
    assert.match(src, /let checkSeq = 0;/);
    assert.match(src, /uState\.status === 'downloading' \|\|\s*uState\.status === 'installing'/);
    assert.match(src, /if \(ev\.status === 'downloading' \|\| ev\.status === 'downloaded'\)\s*\{\s*uState\.error = '';/);
    assert.match(src, /\.replace\(\/>\/g,\s*'&gt;'\)/);
  });
});
