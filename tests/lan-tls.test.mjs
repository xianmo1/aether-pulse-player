import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  generateEphemeralLanTlsCert,
  verifyCertificateFingerprint,
} from '../server/lan-tls.mjs';
import {
  startLanSyncSession,
  stopLanSyncSession,
  isValidLanSyncTargetUrl,
  lanSyncRequest,
} from '../server/lan-sync.mjs';

describe('lan-tls (v2.3.0) zero-dependency self-signed X.509 v3 LAN Sync TLS encryption', () => {
  after(async () => {
    await stopLanSyncSession();
  });

  it('generates a valid ECDSA P-256 X.509 v3 PEM cert with matching SHA-256 fingerprint', () => {
    const bundle = generateEphemeralLanTlsCert({ ips: ['192.168.1.88'] });
    assert.match(bundle.cert, /-----BEGIN CERTIFICATE-----/);
    assert.match(bundle.key, /-----BEGIN PRIVATE KEY-----/);
    assert.equal(bundle.fingerprintHex.length, 64);

    const x509 = new crypto.X509Certificate(bundle.cert);
    assert.match(x509.subject, /CN=Aether Pulse LAN Sync/);
    assert.match(x509.subjectAltName || '', /IP Address:192\.168\.1\.88/);
    assert.equal(verifyCertificateFingerprint(bundle.cert, bundle.fingerprint256), true);
    assert.equal(verifyCertificateFingerprint(bundle.cert, '00'.repeat(32)), false);
  });

  it('performs real end-to-end HTTPS TLS LAN sync with SHA-256 fingerprint pinning and rejects MITM mismatches', async () => {
    let imported = null;
    const info = await startLanSyncSession({
      tls: true,
      getExportData: () => ({ schema: 'aether-pulse-backup-v1', favorites: [{ title: '星海', artist: 'Aether' }] }),
      applyImportData: (payload) => {
        imported = payload;
        return { addedFavorites: payload.favorites?.length || 0 };
      },
      confirmImport: async () => true,
    });

    assert.equal(info.tls, true);
    assert.ok(info.syncUrl.startsWith('https://'));
    assert.ok(info.tlsFingerprint.length > 60);
    assert.equal(isValidLanSyncTargetUrl(`https://192.168.1.50:${info.port}/sync/${info.token}`), true);
    assert.equal(isValidLanSyncTargetUrl(`https://127.0.0.1:${info.port}/sync/${info.token}`), false);

    const localHttpsUrl = `https://127.0.0.1:${info.port}/sync/${info.token}`;

    // Valid pinned TLS GET
    const getResp = await lanSyncRequest(`${localHttpsUrl}?format=json`, {
      method: 'GET',
      expectedFingerprint: info.tlsFingerprint,
    });
    assert.equal(getResp.ok, true);
    assert.equal(getResp.json().favorites[0].title, '星海');

    // Valid pinned TLS POST
    const postResp = await lanSyncRequest(localHttpsUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ favorites: [{ title: 'TLS Encrypted Song' }] }),
      expectedFingerprint: info.tlsFingerprint,
    });
    assert.equal(postResp.ok, true);
    assert.equal(imported.favorites[0].title, 'TLS Encrypted Song');

    // Tampered / MITM fingerprint MUST reject immediately
    await assert.rejects(
      () =>
        lanSyncRequest(`${localHttpsUrl}?format=json`, {
          method: 'GET',
          expectedFingerprint: 'FF'.repeat(32),
        }),
      /fingerprint mismatch/i
    );

    await stopLanSyncSession();
  });
});
