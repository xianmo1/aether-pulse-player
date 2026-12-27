import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseJsonResponseSafe } from '../server/providers/http-json.mjs';
import { createMobileDirectEngine } from '../public/js/mobile-direct-engine.js';

describe('provider safe-JSON, mobile timeout/sanitization & Electron lifecycle hardening (v2.9.11)', () => {
  it('parses valid JSON, BOM-prefixed JSON, and JSONP wrappers cleanly while rejecting HTML WAF pages cleanly', async () => {
    const okJson = await parseJsonResponseSafe(
      { status: 200, async text() { return '\uFEFF{"code":200,"ok":true}'; } },
      'NetEase'
    );
    assert.deepEqual(okJson, { code: 200, ok: true });

    const okJsonp = await parseJsonResponseSafe(
      { status: 200, async text() { return 'MusicJsonCallback({"code":0,"data":[1,2]});'; } },
      'QQ Music'
    );
    assert.deepEqual(okJsonp, { code: 0, data: [1, 2] });

    await assert.rejects(
      () =>
        parseJsonResponseSafe(
          { status: 502, async text() { return '<!DOCTYPE html><html><body>502 Bad Gateway</body></html>'; } },
          'KuGou'
        ),
      /KuGou 上游返回网页验证\/错误页 \(HTTP 502\)/
    );

    await assert.rejects(
      () => parseJsonResponseSafe({ status: 204, async text() { return '   '; } }, 'Audius'),
      /Audius 返回空响应 \(HTTP 204\)/
    );
  });

  it('sanitizes mobile favorites & history tracks (preserving KuGou/QQ Hi-Res hashes, stripping blob: & bloat)', async () => {
    const mem = new Map();
    const storage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v)),
      removeItem: (k) => mem.delete(k),
    };
    const engine = createMobileDirectEngine({ storage });

    const favRes = await engine.handleApiRequest('/api/favorites/toggle', {
      method: 'POST',
      body: JSON.stringify({
        track: {
          platform: 'kugou',
          id: 'KG100',
          title: '海阔天空',
          artist: 'Beyond',
          sqHash: 'SQ_ABC',
          hiresHash: 'HR_XYZ',
          cover: 'blob:http://localhost/stale-cover',
          objectUrl: 'blob:http://localhost/stale-audio',
          hugeBloatField: 'x'.repeat(5000),
        },
      }),
    });
    const favJson = await favRes.json();
    assert.equal(favJson.ok, true);
    assert.equal(favJson.liked, true);
    const savedFav = favJson.favorites[0];
    assert.equal(savedFav.sqHash, 'SQ_ABC');
    assert.equal(savedFav.hiresHash, 'HR_XYZ');
    assert.equal(savedFav.cover, '');
    assert.equal('objectUrl' in savedFav, false);
    assert.equal('hugeBloatField' in savedFav, false);

    const histRes = await engine.handleApiRequest('/api/history/add', {
      method: 'POST',
      body: JSON.stringify({
        track: {
          platform: 'qq',
          id: 'QQ200',
          mediaMid: 'MID_999',
          title: '晴天',
          artist: '周杰伦',
          cover: 'https://y.gtimg.cn/test.jpg',
          extraField: 'drop-me',
        },
      }),
    });
    const histJson = await histRes.json();
    assert.equal(histJson.ok, true);
    assert.equal(histJson.history[0].mediaMid, 'MID_999');
    assert.equal('extraField' in histJson.history[0], false);
  });

  it('guards mobile loopback proxy fetch with AbortController timeout and Electron lifecycle against destroyed mainWindow', () => {
    const mobileSrc = fs.readFileSync(path.resolve('public/js/mobile-direct-engine.js'), 'utf8');
    assert.match(mobileSrc, /function withBridgeTimeout\(/);
    assert.match(mobileSrc, /本地直连代理响应超时/);

    const mainSrc = fs.readFileSync(path.resolve('electron/main.mjs'), 'utf8');
    assert.match(mainSrc, /function sendToMain\(/);
    assert.match(mainSrc, /if\s*\(\s*!gateway\s*\)/);
    assert.match(mainSrc, /mainWindow\.on\(['"]closed['"]/);
  });
});
