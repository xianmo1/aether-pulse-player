import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  formatNeteasePublishDate,
  normalizeNeteaseAlbum,
} from '../server/providers/netease.mjs';
import {
  SHARE_LANDING_BASE,
  encodeShareLandingUrl,
  decodeShareLandingParams,
} from '../public/js/share-link.js';
import { encodeQrMatrix } from '../public/js/qrcode-mini.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('v2.9.48 visual-studio captureStream/recorder.start guards, NetEase album date/QQ QR expiry & share-link/QR hardening', () => {
  it('visual-studio guards drawVideoFrame cover readback with requireClean, caches probe checks, and wraps captureStream/recorder.start cleanly', () => {
    const src = fs.readFileSync(path.join(ROOT, 'public/js/visual-studio.js'), 'utf8');
    // All 3 templates in drawVideoFrame must pass requireClean: true so cross-origin covers cannot taint compositor before captureStream()
    const cleanMatches = src.match(/drawCoverFit\([^)]*requireClean:\s*true/g) || [];
    assert.ok(cleanMatches.length >= 4, `expected >= 4 requireClean drawCoverFit guards (3 video templates + share card), found ${cleanMatches.length}`);
    assert.match(src, /_cleanReadbackCache\s*=\s*new WeakMap/);
    assert.match(src, /try\s*\{\s*videoStream\s*=\s*compositor\.captureStream\(30\)/);
    assert.match(src, /try\s*\{\s*recorder\.start\(250\);\s*\}\s*catch\s*\(startErr\)/);
  });

  it('NetEase album normalization never throws RangeError on invalid/out-of-range publishTime, and QQ QR expires stale sessions locally', () => {
    assert.equal(formatNeteasePublishDate(1704067200000), '2024-01-01');
    assert.equal(formatNeteasePublishDate('not-a-date'), '');
    assert.equal(formatNeteasePublishDate(9e18), '');
    assert.equal(formatNeteasePublishDate(-1), '');
    assert.equal(formatNeteasePublishDate(0), '');

    const safeAlb = normalizeNeteaseAlbum({
      id: 42,
      name: 'Corrupt Date Album',
      publishTime: 9e18,
      artists: [{ name: 'Tester' }],
    });
    assert.equal(safeAlb.publishTime, '');
    assert.equal(safeAlb.name, 'Corrupt Date Album');

    const qqSrc = fs.readFileSync(path.join(ROOT, 'server/providers/qqmusic.mjs'), 'utf8');
    assert.match(qqSrc, /Date\.now\(\)\s*-\s*session\.createdAt\s*>\s*10\s*\*\s*60\s*\*\s*1000/);
    assert.match(qqSrc, /if\s*\(\s*statusCode\s*===\s*65\s*\)\s*\{\s*qrSessions\.delete\(token\)/);
  });

  it('share-link blocks non-http(s) baseUrl schemes, canonicalizes preset casing, and cached QR RS generator produces identical matrices', () => {
    const safeUrl = encodeShareLandingUrl(
      { title: 'Star', preset: 'Aurora_Curtain' },
      { baseUrl: 'javascript:alert(1)' }
    );
    assert.ok(safeUrl.startsWith(SHARE_LANDING_BASE), 'non-http(s) baseUrl must fall back to official SHARE_LANDING_BASE');
    assert.match(safeUrl, /p=aurora_curtain/);

    const decoded = decodeShareLandingParams('?p=Star_Mandala&t=Test');
    assert.equal(decoded.preset, 'star_mandala');

    // Repeated multi-block QR encoding with cached RS generator poly must match bit-for-bit
    const payload = 'https://xianmo1.github.io/aether-pulse-player/share.html?t=%E6%98%9F%E6%B5%B7&p=star_mandala&c=52dbff-9473ff';
    const q1 = encodeQrMatrix(payload);
    const q2 = encodeQrMatrix(payload);
    assert.equal(q1.version, q2.version);
    assert.deepEqual(q1.codewords, q2.codewords);
  });
});
