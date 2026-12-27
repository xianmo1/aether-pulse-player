import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createGatewayServer, sanitizeTrackForStorage } from '../server/index.mjs';
import { detectClientPlatform } from '../public/js/updater-ui.js';

describe('gateway static/storage hygiene, PWA SW offline safety & iPadOS updater detection (v2.9.10)', () => {
  it('sanitizes tracks cleanly while preserving Hi-Res hashes and stripping ephemeral blob: covers', () => {
    const cleaned = sanitizeTrackForStorage({
      platform: 'kugou',
      id: 'kg-1',
      title: '测试歌曲',
      artist: '歌手',
      sqHash: 'SQ_HASH_123',
      hiresHash: 'HR_HASH_456',
      emixsongid: 'EMIX_789',
      cover: 'blob:http://localhost/ephemeral-cover',
      objectUrl: 'blob:http://localhost/ephemeral-audio',
      extraGarbage: 'should-be-dropped',
    });
    assert.equal(cleaned.sqHash, 'SQ_HASH_123');
    assert.equal(cleaned.hiresHash, 'HR_HASH_456');
    assert.equal(cleaned.emixsongid, 'EMIX_789');
    assert.equal(cleaned.cover, '');
    assert.equal('objectUrl' in cleaned, false);
    assert.equal('extraGarbage' in cleaned, false);

    const localClean = sanitizeTrackForStorage({
      platform: 'local',
      id: 'loc-1',
      localId: 'loc-1',
      fileName: 'song.flac',
      title: '本地无损',
    });
    assert.equal(localClean.isLocal, true);
    assert.equal(localClean.localId, 'loc-1');
    assert.equal(localClean.fileName, 'song.flac');
  });

  it('serves static HEAD requests with Content-Length and blocks sibling-prefix path traversal', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-gw-static-'));
    const pubDir = path.join(tmpRoot, 'public');
    const siblingDir = path.join(tmpRoot, 'public-secret');
    fs.mkdirSync(pubDir, { recursive: true });
    fs.mkdirSync(siblingDir, { recursive: true });
    fs.writeFileSync(path.join(pubDir, 'hello.txt'), 'hello world', 'utf8');
    fs.writeFileSync(path.join(siblingDir, 'leak.txt'), 'SECRET', 'utf8');

    const srv = createGatewayServer({ publicDir: pubDir });
    await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
    const port = srv.address().port;
    try {
      const headResp = await fetch(`http://127.0.0.1:${port}/hello.txt`, { method: 'HEAD' });
      assert.equal(headResp.status, 200);
      assert.equal(headResp.headers.get('content-length'), '11');
      assert.equal(await headResp.text(), '');

      const travResp = await fetch(`http://127.0.0.1:${port}/../public-secret/leak.txt`);
      assert.notEqual(travResp.status, 200);
      assert.ok(!(await travResp.text()).includes('SECRET'));
    } finally {
      await new Promise((resolve) => srv.close(resolve));
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('detects iPadOS 13+ Safari (Macintosh UA + maxTouchPoints > 1) as ios instead of darwin', () => {
    const ipadPlatform = detectClientPlatform({
      window: {},
      navigator: {
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
        maxTouchPoints: 5,
      },
    });
    assert.equal(ipadPlatform, 'ios');

    const macPlatform = detectClientPlatform({
      window: {},
      navigator: {
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
        maxTouchPoints: 0,
      },
    });
    assert.equal(macPlatform, 'darwin');
  });

  it('guards website/sw.js against caching non-OK responses and enables ignoreSearch offline cache matching', () => {
    const swSrc = fs.readFileSync(path.resolve('website/sw.js'), 'utf8');
    assert.match(swSrc, /if\s*\(\s*res\s*&&\s*res\.ok\s*\)/);
    assert.match(swSrc, /caches\.match\(\s*req,\s*\{\s*ignoreSearch:\s*true\s*\}\s*\)/);
    assert.match(swSrc, /\.\/assets\/og-card\.png/);
  });

  it('wires Escape key dismissal for #updateModal in updater-ui.js', () => {
    const src = fs.readFileSync(path.resolve('public/js/updater-ui.js'), 'utf8');
    assert.match(src, /e\.key\s*===\s*['"]Escape['"]\s*&&\s*modal\.classList\.contains\(['"]open['"]\)/);
  });
});
