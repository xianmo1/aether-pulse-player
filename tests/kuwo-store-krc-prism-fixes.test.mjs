import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

import { decodeArtist, formatLrcTimestamp } from '../server/providers/kuwo.mjs';
import { decryptKrcBuffer } from '../server/providers/kugou.mjs';
import { importSafeBackup, loadStore } from '../server/store.mjs';
import { computePrismPostFxParams } from '../public/js/prism-postfx.js';

describe('v2.9.46 Kuwo entity/LRC rollover fix, store backup cover allowlist & KRC zip-bomb/prism-postfx hardening', () => {
  it('Kuwo decodeArtist decodes apostrophe/quote entities before splitting ampersands, and formatLrcTimestamp rolls over 59.996 cleanly', () => {
    assert.equal(decodeArtist("Guns&#39;n&#39;Roses"), "Guns'n'Roses");
    assert.equal(decodeArtist("B&apos;z&amp;Guest"), "B'z / Guest");
    assert.equal(decodeArtist('A&quot;B & C'), 'A"B / C');
    assert.equal(decodeArtist('周杰伦\\u0026费玉清'), '周杰伦 / 费玉清');

    // 59.996s must roll over to [01:00.00], NOT invalid [00:60.00]
    assert.equal(formatLrcTimestamp('59.996'), '[01:00.00]');
    assert.equal(formatLrcTimestamp('119.999'), '[02:00.00]');
    assert.equal(formatLrcTimestamp('0'), '[00:00.00]');
    assert.equal(formatLrcTimestamp('not-a-number'), '[00:00.00]');
    assert.equal(formatLrcTimestamp('-5.2'), '[00:00.00]');
  });

  it('store importSafeBackup rejects array payloads, sanitizes javascript:/data:text/html covers, and guards NaN fee', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-store-v2946-'));
    const origDir = process.env.AETHER_DATA_DIR;
    process.env.AETHER_DATA_DIR = tmp;
    try {
      assert.throws(() => importSafeBackup([]), /备份文件格式无效/);
      importSafeBackup({
        customPlaylists: [
          {
            id: 'pl-xss',
            name: 'XSS Guard',
            cover: 'javascript:alert(1)',
            tracks: [
              {
                platform: 'netease',
                id: '100',
                title: 'Track 1',
                cover: 'data:text/html,<script>alert(1)</script>',
                fee: 'corrupt',
              },
              {
                platform: 'netease',
                id: '101',
                title: 'Track 2',
                cover: 'https://p1.music.126.net/ok.jpg',
                fee: 8,
              },
            ],
          },
        ],
      });
      const state = loadStore();
      const pl = state.customPlaylists.find((p) => p.id === 'pl-xss');
      assert.ok(pl);
      assert.equal(pl.tracks[0].cover, '', 'unsafe track cover must be stripped');
      assert.equal(pl.tracks[0].fee, 0, 'NaN fee must default to 0');
      assert.equal(pl.tracks[1].cover, 'https://p1.music.126.net/ok.jpg');
      // Playlist cover fell back cleanly from stripped javascript: to safe track cover (empty if first track was stripped)
      assert.equal(pl.cover, '');
    } finally {
      if (origDir === undefined) delete process.env.AETHER_DATA_DIR;
      else process.env.AETHER_DATA_DIR = origDir;
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('decryptKrcBuffer validates krc1 magic header and blocks >2MB zlib decompression bombs; computePrismPostFxParams matches bounds cleanly', () => {
    const key = [64, 71, 97, 119, 94, 50, 116, 71, 81, 54, 49, 45, 206, 210, 110, 105];
    // 1. Bad magic header rejected immediately
    const badMagic = Buffer.from('FAKE1234567890');
    assert.equal(decryptKrcBuffer(badMagic), '');

    // 2. 4 MB zero-filled bomb compresses to ~4 KB but inflates past 2 MB limit -> blocked cleanly
    const bombPlain = Buffer.alloc(4 * 1024 * 1024, 0x41);
    const bombDeflated = zlib.deflateSync(bombPlain);
    const bombMasked = Buffer.alloc(4 + bombDeflated.length);
    bombMasked.write('krc1', 0, 'ascii');
    for (let i = 0; i < bombDeflated.length; i++) bombMasked[4 + i] = bombDeflated[i] ^ key[i % key.length];
    assert.equal(decryptKrcBuffer(bombMasked), '', 'zlib decompression bomb > 2MB must return empty string cleanly');

    // 3. Prism post-fx arithmetic rounding stays bounded & finite
    const p = computePrismPostFxParams({ beatPulse: 1.2, snarePulse: 0.8, energy: 0.9, enabled: true });
    assert.ok(p.chromaticShift > 0.0008 && p.chromaticShift <= 0.0072);
    assert.ok(p.bloomLift > 0.12 && p.bloomLift <= 0.42);
  });
});
