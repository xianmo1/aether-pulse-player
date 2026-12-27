import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { generateEphemeralLanTlsCert } from '../server/lan-tls.mjs';
import { MobileTtlCache } from '../public/js/mobile-cache.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('Android MediaService/Widget cover races, RFC5280 LAN TLS & MobileTtlCache TTL consistency (v2.9.24 — 130th Suite!)', () => {
  it('guards Android MediaPlaybackService against stale lock-screen covers, coverless residue, and failed-fetch lockout', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'android/app/src/main/java/com/aetherpulse/android/MediaPlaybackService.java'),
      'utf8'
    );
    assert.ok(src.includes('private volatile String desiredArtUrl = "";'));
    assert.ok(src.includes('if (!trimmed.startsWith("http"))'));
    assert.ok(src.includes('if (!trimmed.equals(desiredArtUrl))'));
    assert.ok(src.includes('cachedArtUrl = trimmed;'));
    assert.ok(src.includes('trimmed.replace(" ", "%20")'));
  });

  it('uses atomic .tmp->rename cover writes, clears coverless tracks, and prevents stale widget artwork races in MusicWidgetProvider', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'android/app/src/main/java/com/aetherpulse/android/MusicWidgetProvider.java'),
      'utf8'
    );
    assert.ok(src.includes('private static volatile String desiredCoverUrl = "";'));
    assert.ok(src.includes('outFile.getName() + ".tmp"'));
    assert.ok(src.includes('tmpFile.renameTo(outFile)'));
    assert.ok(src.includes('if (oldCover.exists()) oldCover.delete();'));
    assert.ok(src.includes('targetCover.equals(desiredCoverUrl)'));
  });

  it('honors RFC5280 GeneralizedTime for >=2050 certs in lan-tls.mjs and respects short explicit TTLs (<1s) in MobileTtlCache', () => {
    const tlsSrc = fs.readFileSync(path.join(ROOT, 'server/lan-tls.mjs'), 'utf8');
    assert.ok(tlsSrc.includes('fullYear >= 2050'));
    assert.ok(tlsSrc.includes('if (!buf.length) buf = Buffer.from([0x00]);'));
    const bundle = generateEphemeralLanTlsCert({ ips: ['192.168.1.9'], validityHours: 24 });
    assert.match(bundle.fingerprintHex, /^[0-9A-F]{64}$/);

    const cache = new MobileTtlCache({ maxEntries: 8, defaultTtlMs: 500 });
    cache.set('k1', 'val', 250, 1000);
    assert.equal(cache.get('k1', 1200), 'val');
    assert.equal(cache.get('k1', 1260), undefined, 'explicit 250ms TTL must expire at +260ms instead of clamping to 1000ms');
  });
});
