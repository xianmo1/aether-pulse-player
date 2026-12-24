import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isPrivateLanIpv4,
  isValidLanSyncTargetUrl,
  startLanSyncSession,
  stopLanSyncSession,
  getLanSyncStatus,
} from '../server/lan-sync.mjs';

describe('lan-sync ephemeral zero-credential bidirectional sync server', () => {
  it('strictly validates private RFC1918 LAN target URLs and rejects SSRF targets', () => {
    assert.equal(isPrivateLanIpv4('192.168.1.25'), true);
    assert.equal(isPrivateLanIpv4('10.0.0.8'), true);
    assert.equal(isPrivateLanIpv4('172.16.4.2'), true);
    assert.equal(isPrivateLanIpv4('172.32.0.1'), false);
    assert.equal(isPrivateLanIpv4('127.0.0.1'), false);
    assert.equal(isPrivateLanIpv4('8.8.8.8'), false);

    assert.equal(isValidLanSyncTargetUrl('http://192.168.31.88:54321/sync/a1b2c3d4e5f6'), true);
    assert.equal(isValidLanSyncTargetUrl('http://10.10.2.5:8080/sync/1234abcd9900'), true);
    assert.equal(isValidLanSyncTargetUrl('https://192.168.1.5:54321/sync/a1b2c3d4e5f6'), false);
    assert.equal(isValidLanSyncTargetUrl('http://127.0.0.1:3920/sync/a1b2c3d4e5f6'), false);
    assert.equal(isValidLanSyncTargetUrl('http://192.168.1.5:3920/api/state'), false);
    assert.equal(isValidLanSyncTargetUrl('http://1.2.3.4:3920/sync/a1b2c3d4e5f6'), false);
  });

  it('serves JSON export, HTML mobile helper, rejects wrong token, and merges POST pushes cleanly', async () => {
    let importedPayload = null;
    const sampleExport = {
      schema: 'aether-pulse-backup-v1',
      credentialsIncluded: false,
      customPlaylists: [{ id: 'cpl_1', name: '深夜漫游', tracks: [{ platform: 'kuwo', id: '100', title: 'Demo' }] }],
      favorites: [{ platform: 'netease', id: '200', title: 'Fav Track' }],
      history: [],
      preferences: { audioQuality: 'lossless' },
    };

    const session = await startLanSyncSession({
      ttlMs: 30000,
      getExportData: () => sampleExport,
      applyImportData: (payload) => {
        importedPayload = payload;
        return { addedPlaylists: payload.customPlaylists?.length || 0, addedFavorites: 1, addedHistory: 0 };
      },
    });

    try {
      assert.equal(session.active, true);
      assert.ok(session.port > 0);
      assert.match(session.token, /^[a-f0-9]{12}$/);

      const base = `http://127.0.0.1:${session.port}`;

      // 1. Invalid token must be rejected with 403
      const badRes = await fetch(`${base}/sync/deadbeef0000`);
      assert.equal(badRes.status, 403);

      // 2. GET JSON export
      const jsonRes = await fetch(`${base}/sync/${session.token}?format=json`, {
        headers: { Accept: 'application/json', 'X-Aether-Sync': '1' },
      });
      assert.equal(jsonRes.status, 200);
      const exported = await jsonRes.json();
      assert.equal(exported.credentialsIncluded, false);
      assert.equal(exported.customPlaylists[0].name, '深夜漫游');

      // 3. GET browser HTML helper page
      const htmlRes = await fetch(`${base}/sync/${session.token}`, {
        headers: { Accept: 'text/html' },
      });
      assert.equal(htmlRes.status, 200);
      const html = await htmlRes.text();
      assert.ok(html.includes('Aether Pulse 局域网跨端同步'));
      assert.ok(html.includes(`/sync/${session.token}`));

      // 4. POST push from phone
      const pushRes = await fetch(`${base}/sync/${session.token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schema: 'aether-pulse-backup-v1',
          customPlaylists: [{ id: 'cpl_mobile', name: '手机歌单', tracks: [] }],
        }),
      });
      assert.equal(pushRes.status, 200);
      const pushJson = await pushRes.json();
      assert.equal(pushJson.ok, true);
      assert.equal(pushJson.addedPlaylists, 1);
      assert.equal(importedPayload?.customPlaylists?.[0]?.name, '手机歌单');

      const st = getLanSyncStatus();
      assert.equal(st.active, true);
      assert.equal(st.transferCount, 3);
    } finally {
      await stopLanSyncSession();
      assert.equal(getLanSyncStatus().active, false);
    }
  });
});
