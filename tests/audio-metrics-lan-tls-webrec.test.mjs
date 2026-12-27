import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { lanSyncRequest, startLanSyncSession, stopLanSyncSession } from '../server/lan-sync.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('v2.9.39 AudioEngine log-bin LUT/zero-GC/dispose, LAN pre-send TLS pinning & website recorder abort safety', () => {
  it('rejects malformed TLS fingerprint lengths cleanly without crashing timingSafeEqual and verifies TLS pin before sending POST body', async () => {
    await assert.rejects(
      lanSyncRequest('https://127.0.0.1:1/sync/0123456789abcdef0123456789abcdef', {
        expectedFingerprint: 'abc123',
      }),
      /Invalid LAN TLS SHA-256 fingerprint format/
    );

    let serverSawBody = false;
    const session = await startLanSyncSession({
      tls: true,
      getExportData: () => ({ playlists: [], favorites: [], history: [] }),
      applyImportData: () => {
        serverSawBody = true;
        return { ok: true };
      },
      confirmImport: () => true,
    });
    try {
      const localUrl = `https://127.0.0.1:${session.port}/sync/${session.token}`;
      const wrongFp = '0'.repeat(64);
      await assert.rejects(
        lanSyncRequest(localUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ secret: 'must-not-be-sent' }),
          expectedFingerprint: wrongFp,
        }),
        /fingerprint mismatch/i
      );
      assert.equal(serverSawBody, false, 'POST body must never be processed when TLS fingerprint mismatches');

      // Matching fingerprint succeeds cleanly
      const okRes = await lanSyncRequest(`${localUrl}?format=json`, {
        expectedFingerprint: session.tlsFingerprint,
      });
      assert.equal(okRes.ok, true);
    } finally {
      await stopLanSyncSession();
    }
  });

  it('caches log-scaled FFT bin LUT, reuses _metricsOut object, and exposes AudioEngine.dispose() wired into app.js pagehide', () => {
    const audioSrc = fs.readFileSync(path.join(ROOT, 'public/js/audio-engine.js'), 'utf8');
    assert.match(audioSrc, /this\._logBinStarts\s*=\s*new Uint16Array\(64\)/);
    assert.match(audioSrc, /this\._metricsOut\s*=/);
    assert.match(audioSrc, /dispose\(\)\s*\{[\s\S]{0,400}ctx\.close/);

    const appSrc = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    assert.match(appSrc, /audio\.dispose\?\.\(\)/);
  });

  it('guards website MediaRecorder rec.start() with try/catch and aborts cleanly on pagehide', () => {
    const mainSrc = fs.readFileSync(path.join(ROOT, 'website/main.js'), 'utf8');
    assert.match(mainSrc, /try\s*\{\s*rec\.start\(250\);\s*\}\s*catch/);
    assert.match(mainSrc, /abortActiveWebRecorder\?\.\(\)/);
  });
});
