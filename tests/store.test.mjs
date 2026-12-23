import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let tmpDataDir = '';
let storeMod = null;

describe('server/store credential encryption, migration & safe backup', () => {
  before(async () => {
    tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-store-test-'));
    process.env.AETHER_DATA_DIR = tmpDataDir;
    delete process.env.AETHER_MULTI_USER;
    storeMod = await import(`../server/store.mjs?test=${Date.now()}`);
  });

  after(() => {
    storeMod?.registerSecretCipher(null);
    if (tmpDataDir) fs.rmSync(tmpDataDir, { recursive: true, force: true });
  });

  it('encrypts sensitive cookies/tokens on disk and migrates legacy plaintext transparently', () => {
    // 1. Write legacy plaintext session.json without cipher
    storeMod.registerSecretCipher(null);
    storeMod.updateStore((s) => {
      s.netease.cookie = 'MUSIC_U=secret_ncm_token_123';
      s.qq.cookie = 'qm_keyst=secret_qq_456';
      s.kugou.token = 'kg_secret_789';
      s.customPlaylists.push({ id: 'cpl_1', name: '深夜测试', tracks: [{ id: '1', platform: 'netease', title: '星海' }] });
      return s;
    });

    const storePath = path.join(tmpDataDir, 'session.json');
    const rawBefore = fs.readFileSync(storePath, 'utf8');
    assert.ok(rawBefore.includes('secret_ncm_token_123'));

    // 2. Register mock OS keychain cipher (simulates Electron safeStorage)
    storeMod.registerSecretCipher({
      label: 'test-keychain',
      encrypt: (plain) => Buffer.from(`SEALED:${plain}`, 'utf8').toString('base64'),
      decrypt: (b64) => {
        const decoded = Buffer.from(b64, 'base64').toString('utf8');
        assert.ok(decoded.startsWith('SEALED:'));
        return decoded.slice(7);
      },
    });

    // 3. Loading legacy plaintext automatically decrypts in memory AND re-seals on disk!
    const loaded = storeMod.loadStore();
    assert.equal(loaded.netease.cookie, 'MUSIC_U=secret_ncm_token_123');
    assert.equal(loaded.qq.cookie, 'qm_keyst=secret_qq_456');
    assert.equal(loaded.kugou.token, 'kg_secret_789');

    const rawAfter = fs.readFileSync(storePath, 'utf8');
    assert.equal(rawAfter.includes('secret_ncm_token_123'), false, 'plaintext netease cookie must not remain on disk');
    assert.equal(rawAfter.includes('secret_qq_456'), false, 'plaintext qq cookie must not remain on disk');
    assert.equal(rawAfter.includes('kg_secret_789'), false, 'plaintext kugou token must not remain on disk');
    assert.ok(rawAfter.includes('enc:v1:'));
  });

  it('exports strictly credential-free JSON backup and merges on import', () => {
    const backup = storeMod.exportSafeBackup();
    const serialized = JSON.stringify(backup);
    assert.equal(backup.schema, 'aether-pulse-backup-v1');
    assert.equal(backup.credentialsIncluded, false);
    assert.equal(serialized.includes('secret_ncm_token_123'), false);
    assert.equal(serialized.includes('secret_qq_456'), false);
    assert.equal(serialized.includes('kg_secret_789'), false);
    assert.equal(backup.customPlaylists.length, 1);

    const summary = storeMod.importSafeBackup({
      customPlaylists: [
        { id: 'cpl_2', name: '通勤歌单', tracks: [{ id: '2', platform: 'kuwo', title: '晴天' }] },
      ],
      favorites: [{ id: '99', platform: 'netease', title: '最爱单曲' }],
      history: [{ id: '88', platform: 'qq', title: '刚刚听过' }],
      preferences: { eqPreset: 'bass', playbackRate: 1.25 },
      netease: { cookie: 'INJECTED_EVIL_COOKIE' }, // must be ignored!
    });

    assert.equal(summary.addedPlaylists, 1);
    assert.equal(summary.addedFavorites, 1);
    assert.equal(summary.addedHistory, 1);

    const after = storeMod.loadStore();
    assert.equal(after.customPlaylists.length, 2);
    assert.equal(after.favorites.length, 1);
    assert.equal(after.history.length, 1);
    assert.equal(after.preferences.eqPreset, 'bass');
    assert.equal(after.preferences.playbackRate, 1.25);
    assert.equal(after.netease.cookie, 'MUSIC_U=secret_ncm_token_123');
  });

  it('clearAllAuthCredentials removes all tokens while preserving user library data', () => {
    const cleared = storeMod.clearAllAuthCredentials();
    assert.equal(cleared.netease.cookie, '');
    assert.equal(cleared.qq.cookie, '');
    assert.equal(cleared.kugou.token, '');
    assert.equal(cleared.customPlaylists.length, 2);
    assert.equal(cleared.favorites.length, 1);
    assert.equal(cleared.history.length, 1);
  });
});
