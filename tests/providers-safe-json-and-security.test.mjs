import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { decryptKrcBuffer } from '../server/providers/kugou.mjs';
import { isTrustedQQRedirectUrl } from '../server/providers/qqmusic.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

describe('v2.9.27 provider safe JSON parsing, KRC resilience & QQ QR redirect allowlist', () => {
  it('eliminates every raw res.json() / r.json() call across all server music providers', () => {
    const providerFiles = [
      'server/providers/netease.mjs',
      'server/providers/qqmusic.mjs',
      'server/providers/kugou.mjs',
      'server/providers/kuwo.mjs',
      'server/providers/audius.mjs',
    ];
    for (const rel of providerFiles) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      assert.equal(
        /\.\s*json\s*\(\s*\)/.test(src),
        false,
        `Found unguarded raw .json() call in ${rel}; use parseJsonResponseSafe()`
      );
      assert.match(src, /parseJsonResponseSafe/, `${rel} must use parseJsonResponseSafe`);
    }
  });

  it('decryptKrcBuffer safely returns empty string on corrupt/truncated KRC buffers and decodes valid KRC', () => {
    assert.equal(decryptKrcBuffer(null), '');
    assert.equal(decryptKrcBuffer(Buffer.from('krc1')), '');
    assert.equal(decryptKrcBuffer(Buffer.from('krc1\xde\xad\xbe\xef\x00\x01\x02\x03', 'binary')), '');

    const key = [64, 71, 97, 119, 94, 50, 116, 71, 81, 54, 49, 45, 206, 210, 110, 105];
    const sample = '[0,2100]<0,400,0>星<400,600,0>海';
    const deflated = zlib.deflateSync(Buffer.from(sample, 'utf8'));
    const masked = Buffer.alloc(4 + deflated.length);
    masked.write('krc1', 0, 'ascii');
    for (let i = 0; i < deflated.length; i++) masked[4 + i] = deflated[i] ^ key[i % key.length];
    assert.equal(decryptKrcBuffer(masked), sample);
  });

  it('validates QQ QR login redirect URLs against HTTPS qq.com/gtimg.cn allowlist & preserves NetEase weapi ytlrc', () => {
    assert.equal(isTrustedQQRedirectUrl('https://ptlogin2.graph.qq.com/check_sig?pttype=1'), true);
    assert.equal(isTrustedQQRedirectUrl('https://y.gtimg.cn/callback'), true);
    assert.equal(isTrustedQQRedirectUrl('http://ptlogin2.graph.qq.com/check_sig'), false);
    assert.equal(isTrustedQQRedirectUrl('https://evil-qq.com/steal'), false);
    assert.equal(isTrustedQQRedirectUrl('https://qq.com.attacker.example/steal'), false);
    assert.equal(isTrustedQQRedirectUrl('not-a-url'), false);

    const ncmSrc = fs.readFileSync(path.join(ROOT, 'server/providers/netease.mjs'), 'utf8');
    assert.equal(/ytlrc:\s*''/.test(ncmSrc), false, 'NetEase weapi lyric fallback must forward data?.ytlrc?.lyric');
    const qqSrc = fs.readFileSync(path.join(ROOT, 'server/providers/qqmusic.mjs'), 'utf8');
    assert.match(qqSrc, /MAX_QR_SESSIONS/);
    assert.match(qqSrc, /if \(isTrustedQQRedirectUrl\(redirectUrl\)\)/);
  });
});
