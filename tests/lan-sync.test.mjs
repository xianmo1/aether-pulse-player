import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isPrivateLanIpv4,
  isValidLanSyncTargetUrl,
  startLanSyncSession,
  stopLanSyncSession,
  getLanSyncStatus,
  approveLanSyncImport,
  rejectLanSyncImport,
} from '../server/lan-sync.mjs';

describe('lan-sync v1.6 hardened ephemeral bidirectional sync server', () => {
  it('enforces RFC1918 private LAN IPs and 16-byte (32-hex) tokens strictly', () => {
    const valid32 = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
    assert.equal(isPrivateLanIpv4('192.168.1.25'), true);
    assert.equal(isPrivateLanIpv4('10.0.0.8'), true);
    assert.equal(isPrivateLanIpv4('172.16.4.2'), true);
    assert.equal(isPrivateLanIpv4('172.32.0.1'), false);
    assert.equal(isPrivateLanIpv4('127.0.0.1'), false);
    assert.equal(isPrivateLanIpv4('8.8.8.8'), false);

    assert.equal(isValidLanSyncTargetUrl(`http://192.168.31.88:54321/sync/${valid32}`), true);
    assert.equal(isValidLanSyncTargetUrl(`http://10.10.2.5:8080/sync/${valid32}`), true);
    // Reject legacy short 6-byte (12-hex) tokens; allow HTTPS LAN Sync TLS (v2.3.0) while blocking non-HTTP(S) schemes
    assert.equal(isValidLanSyncTargetUrl('http://192.168.31.88:54321/sync/a1b2c3d4e5f6'), false);
    assert.equal(isValidLanSyncTargetUrl(`https://192.168.1.5:54321/sync/${valid32}`), true);
    assert.equal(isValidLanSyncTargetUrl(`ftp://192.168.1.5:54321/sync/${valid32}`), false);
    assert.equal(isValidLanSyncTargetUrl(`http://127.0.0.1:3920/sync/${valid32}`), false);
    assert.equal(isValidLanSyncTargetUrl('http://192.168.1.5:3920/api/state'), false);
    assert.equal(isValidLanSyncTargetUrl(`http://1.2.3.4:3920/sync/${valid32}`), false);
  });

  it('uses 16-byte token, omits wildcard CORS, and requires explicit desktop confirmation before POST merge', async () => {
    let importCalls = 0;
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
      confirmTimeoutMs: 10000,
      getExportData: () => sampleExport,
      applyImportData: (payload) => {
        importCalls += 1;
        importedPayload = payload;
        return { addedPlaylists: payload.customPlaylists?.length || 0, addedFavorites: 1, addedHistory: 0 };
      },
    });

    try {
      assert.equal(session.active, true);
      assert.match(session.token, /^[a-f0-9]{32}$/, 'Token must be 16 random bytes (32 hex chars)');

      const base = `http://127.0.0.1:${session.port}`;

      // 1. Missing/wrong token returns 403 and NO wildcard CORS header
      const badRes = await fetch(`${base}/sync/00000000000000000000000000000000`);
      assert.equal(badRes.status, 403);
      assert.equal(badRes.headers.get('access-control-allow-origin'), null);

      // 2. OPTIONS has no wildcard CORS preflight
      const optRes = await fetch(`${base}/sync/${session.token}`, { method: 'OPTIONS' });
      assert.equal(optRes.status, 405);
      assert.equal(optRes.headers.get('access-control-allow-origin'), null);

      // 3. GET JSON export omits CORS * and contains no credentials
      const jsonRes = await fetch(`${base}/sync/${session.token}?format=json`, {
        headers: { Accept: 'application/json', 'X-Aether-Sync': '1' },
      });
      assert.equal(jsonRes.status, 200);
      assert.equal(jsonRes.headers.get('access-control-allow-origin'), null);
      const exported = await jsonRes.json();
      assert.equal(exported.credentialsIncluded, false);
      assert.equal(exported.customPlaylists[0].name, '深夜漫游');

      // 4. GET HTML helper contains trusted Wi-Fi warning
      const htmlRes = await fetch(`${base}/sync/${session.token}`, {
        headers: { Accept: 'text/html' },
      });
      assert.equal(htmlRes.status, 200);
      const html = await htmlRes.text();
      assert.ok(html.includes('仅在可信 Wi-Fi 使用，公共网络有嗅探风险'));

      // 5. POST import MUST wait for explicit desktop confirmation; REJECT must return 403 & skip merge
      const rejectFetch = fetch(`${base}/sync/${session.token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schema: 'aether-pulse-backup-v1',
          customPlaylists: [{ id: 'cpl_untrusted', name: '陌生设备歌单', tracks: [] }],
          favorites: [{ platform: 'kuwo', id: '9', title: 'X' }],
        }),
      });
      await new Promise((r) => setTimeout(r, 40));
      const pending1 = getLanSyncStatus().pendingImport;
      assert.ok(pending1, 'Pending import approval must appear in status');
      assert.equal(pending1.playlistsCount, 1);
      assert.equal(pending1.favoritesCount, 1);
      assert.ok(pending1.sourceIp);

      const rejAck = rejectLanSyncImport(pending1.id);
      assert.equal(rejAck.ok, true);
      const rejResp = await rejectFetch;
      assert.equal(rejResp.status, 403);
      assert.equal(importCalls, 0, 'Rejected import must never execute applyImportData');

      // 6. POST import with explicit desktop APPROVE merges cleanly
      const approveFetch = fetch(`${base}/sync/${session.token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schema: 'aether-pulse-backup-v1',
          customPlaylists: [{ id: 'cpl_mobile', name: '手机歌单', tracks: [] }],
        }),
      });
      await new Promise((r) => setTimeout(r, 40));
      const pending2 = getLanSyncStatus().pendingImport;
      assert.ok(pending2);
      assert.equal(approveLanSyncImport(pending2.id).ok, true);
      const okResp = await approveFetch;
      assert.equal(okResp.status, 200);
      const okJson = await okResp.json();
      assert.equal(okJson.ok, true);
      assert.equal(okJson.confirmed, true);
      assert.equal(importCalls, 1);
      assert.equal(importedPayload?.customPlaylists?.[0]?.name, '手机歌单');
    } finally {
      await stopLanSyncSession();
      assert.equal(getLanSyncStatus().active, false);
    }
  });

  it('bans an IP for the remainder of the session after 10 consecutive 403 responses', async () => {
    const session = await startLanSyncSession({
      ttlMs: 30000,
      getExportData: () => ({ schema: 'aether-pulse-backup-v1', credentialsIncluded: false }),
    });
    try {
      const base = `http://127.0.0.1:${session.port}`;
      for (let i = 1; i <= 10; i++) {
        const r = await fetch(`${base}/sync/wrongtoken${String(i).padStart(22, '0')}`);
        assert.equal(r.status, 403);
        const body = await r.json();
        if (i < 10) assert.equal(body.banned, false);
        else assert.equal(body.banned, true);
      }
      assert.equal(getLanSyncStatus().bannedIpCount, 1);

      // Even with the real valid token, the banned IP must stay blocked until session ends
      const blocked = await fetch(`${base}/sync/${session.token}?format=json`, {
        headers: { Accept: 'application/json', 'X-Aether-Sync': '1' },
      });
      assert.equal(blocked.status, 403);
      const blockedBody = await blocked.json();
      assert.equal(blockedBody.banned, true);
    } finally {
      await stopLanSyncSession();
    }
  });
});
