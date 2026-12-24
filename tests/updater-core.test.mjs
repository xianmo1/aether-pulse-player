import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  normalizeVersion,
  compareSemver,
  buildCandidateUrls,
  selectAssetForEnvironment,
  isValidSha256Hex,
  parseSha256Sums,
  computeFileSha256,
  verifyFileSha256,
} from '../server/updater-core.mjs';

describe('updater-core version, mirror & SHA-256 verification', () => {
  it('normalizes and compares semantic versions accurately', () => {
    assert.equal(normalizeVersion('v1.4.0'), '1.4.0');
    assert.equal(normalizeVersion('android-v1.3.3'), '1.3.3');
    assert.equal(compareSemver('1.4.0', '1.3.3'), 1);
    assert.equal(compareSemver('1.3.3', '1.3.3'), 0);
    assert.equal(compareSemver('1.2.9', '1.10.0'), -1);
  });

  it('orders preferred China mirror first and preserves direct fallback', () => {
    const raw = 'https://github.com/xianmo1/aether-pulse-player/releases/download/v1.4.0/app.apk';
    const cands = buildCandidateUrls(raw, 'ghproxy-net');
    assert.equal(cands[0].mirrorId, 'ghproxy-net');
    assert.ok(cands[0].url.startsWith('https://ghproxy.net/https://github.com/'));
    assert.equal(cands[cands.length - 1].mirrorId, 'direct');
    assert.equal(cands[cands.length - 1].url, raw);
  });

  it('selects matching asset for each platform and architecture', () => {
    const assets = {
      'win-setup': { name: 'Setup.exe', url: 'https://example.com/setup.exe' },
      'win-portable': { name: 'Portable.exe', url: 'https://example.com/portable.exe' },
      'mac-arm64-zip': { name: 'mac-arm64.zip', url: 'https://example.com/arm.zip' },
      'mac-x64-zip': { name: 'mac-x64.zip', url: 'https://example.com/x64.zip' },
      'linux-appimage': { name: 'Aether-Pulse-1.5.0-linux-x64.AppImage', url: 'https://example.com/app.AppImage' },
      'android-apk': { name: 'app.apk', url: 'https://example.com/app.apk' },
      'ios-ipa': { name: 'app.ipa', url: 'https://example.com/app.ipa' },
      'harmony-zip': { name: 'harmony.zip', url: 'https://example.com/harmony.zip' },
    };
    assert.equal(selectAssetForEnvironment(assets, { platform: 'win32', isPortable: false }).key, 'win-setup');
    assert.equal(selectAssetForEnvironment(assets, { platform: 'win32', isPortable: true }).key, 'win-portable');
    assert.equal(selectAssetForEnvironment(assets, { platform: 'darwin', arch: 'arm64' }).key, 'mac-arm64-zip');
    assert.equal(selectAssetForEnvironment(assets, { platform: 'darwin', arch: 'x64' }).key, 'mac-x64-zip');
    assert.equal(selectAssetForEnvironment(assets, { platform: 'linux', arch: 'x64' }).key, 'linux-appimage');
    assert.equal(selectAssetForEnvironment(assets, { platform: 'android' }).key, 'android-apk');
    assert.equal(selectAssetForEnvironment(assets, { platform: 'ios' }).key, 'ios-ipa');
    assert.equal(selectAssetForEnvironment(assets, { platform: 'harmony' }).key, 'harmony-zip');
  });

  it('parses SHA256SUMS.txt and rejects tampered files', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-sha-test-'));
    const file = path.join(tmpDir, 'sample.bin');
    const payload = Buffer.from('Aether Pulse v1.4.0 verified installer payload', 'utf8');
    fs.writeFileSync(file, payload);

    const expected = crypto.createHash('sha256').update(payload).digest('hex');
    assert.equal(isValidSha256Hex(expected), true);
    assert.equal(isValidSha256Hex('not-a-hash'), false);

    const sums = parseSha256Sums(`${expected}  release-assets/sample.bin\n# comment\n`);
    assert.equal(sums['sample.bin'], expected);

    const actual = await computeFileSha256(file);
    assert.equal(actual, expected);

    const okRes = await verifyFileSha256(file, expected);
    assert.equal(okRes.ok, true);
    assert.equal(okRes.skipped, false);

    const badRes = await verifyFileSha256(file, '0'.repeat(64));
    assert.equal(badRes.ok, false);
    assert.equal(badRes.skipped, false);

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});
