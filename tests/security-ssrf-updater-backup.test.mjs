import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isPrivateOrLocalHost } from '../server/index.mjs';
import { importSafeBackup, loadStore } from '../server/store.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

describe('v2.9.30 SSRF IPv4-mapped IPv6 guard, updater shell quoting & backup preference validation', () => {
  it('blocks IPv4-mapped IPv6, CGNAT, 0.0.0.0/8, trailing-dot localhost & link-local in isPrivateOrLocalHost', () => {
    const blocked = [
      'localhost',
      'localhost.',
      'sub.localhost',
      '127.0.0.1',
      '0.0.0.0',
      '0.1.2.3',
      '10.0.0.1',
      '172.16.0.1',
      '192.168.1.50',
      '169.254.169.254',
      '100.64.0.1',
      '100.127.255.254',
      '::',
      '::1',
      '[::1]',
      '::ffff:127.0.0.1',
      '[::ffff:7f00:1]', // WHATWG URL normalized form of [::ffff:127.0.0.1]
      '[::ffff:a00:1]', // 10.0.0.1
      '[::ffff:c0a8:101]', // 192.168.1.1
      '[::ffff:a9fe:a9fe]', // 169.254.169.254 AWS/GCP metadata
      'fe80::1',
      'fc00::1',
      'fd12::1',
    ];
    for (const h of blocked) {
      assert.equal(isPrivateOrLocalHost(h), true, `Expected private/local host to be blocked: ${h}`);
    }

    const allowed = ['music.163.com', '8.8.8.8', '1.1.1.1', '100.63.255.255', '100.128.0.1', 'api.audius.co', '[::ffff:808:808]'];
    for (const h of allowed) {
      assert.equal(isPrivateOrLocalHost(h), false, `Expected public host to be allowed: ${h}`);
    }
  });

  it('validates & clamps imported backup preferences and refuses to enable opt-in crashReportEnabled', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-store-v2930-'));
    const prevEnv = process.env.AETHER_DATA_DIR;
    process.env.AETHER_DATA_DIR = tmpDir;
    try {
      importSafeBackup({
        customPlaylists: [{ id: 'p'.repeat(160), name: '导入测试', tracks: [{ title: 'Song A', platform: 'kuwo', id: '1' }] }],
        preferences: {
          particleDensity: 999,
          playbackRate: 0.05,
          crossfadeSec: 99,
          offlineCacheMaxMb: 10,
          eqGains: [50, -50, 'NaN', 3, 0],
          crashReportEnabled: true, // MUST remain false (strictly local opt-in!)
          loudnessNorm: true,
        },
      });
      const st = loadStore();
      assert.equal(st.customPlaylists[0].id.length, 80);
      assert.equal(st.preferences.particleDensity, 1.5);
      assert.equal(st.preferences.playbackRate, 0.5);
      assert.equal(st.preferences.crossfadeSec, 12);
      assert.equal(st.preferences.offlineCacheMaxMb, 64);
      assert.deepEqual(st.preferences.eqGains, [12, -12, 0, 3, 0]);
      assert.equal(st.preferences.loudnessNorm, true);
      assert.equal(st.preferences.crashReportEnabled, false, 'Imported backup must never flip crashReportEnabled on');
    } finally {
      if (prevEnv === undefined) delete process.env.AETHER_DATA_DIR;
      else process.env.AETHER_DATA_DIR = prevEnv;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('uses shell-safe POSIX quoting & atomic rollback in electron/updater.mjs and cmd-free rundll32 launch in server/index.mjs', () => {
    const updSrc = fs.readFileSync(path.join(ROOT, 'electron/updater.mjs'), 'utf8');
    assert.match(updSrc, /function shellQuotePosix/);
    assert.match(updSrc, /function sanitizeAssetFilename/);
    assert.match(updSrc, /mv \$\{qCur\} \$\{qBackup\} && mv \$\{qExt\} \$\{qCur\}/);

    const srvSrc = fs.readFileSync(path.join(ROOT, 'server/index.mjs'), 'utf8');
    assert.match(srvSrc, /rundll32\.exe/);
    assert.equal(/spawn\('cmd\.exe',\s*\['\/c',\s*'start'/.test(srvSrc), false, 'Windows openExternalBrowserUrl must not use cmd.exe /c start');
    assert.match(srvSrc, /127\\\.0\\\.0\\\.1\|localhost/);
  });
});
