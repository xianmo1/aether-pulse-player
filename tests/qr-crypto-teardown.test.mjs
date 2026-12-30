import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodeQrMatrix, renderQrToCanvas, MAX_QR_VERSION } from '../public/js/qrcode-mini.js';
import { decryptKrcBase64, rsaNoPaddingEncryptHex } from '../public/js/mobile-crypto.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

describe('v2.9.26 QR Versions 1..15, mobile-crypto hardening & app lifecycle guards', () => {
  it('encodes QR Versions 1..15 (up to 520 UTF-8 bytes) with exact ISO/IEC 18004 module counts & Version Info BCH', () => {
    assert.equal(MAX_QR_VERSION, 15);

    // Sample lengths spanning every version 1..15 (ECC-L Byte mode)
    const sampleLengths = [10, 25, 45, 70, 95, 125, 145, 180, 220, 260, 310, 360, 415, 455, 515];
    const expectedVersionInfo = {
      7: 0x07c94,
      8: 0x085bc,
      9: 0x09a99,
      10: 0x0a4d3,
      11: 0x0bbf6,
      12: 0x0c762,
      13: 0x0d847,
      14: 0x0e60d,
      15: 0x0f928,
    };

    sampleLengths.forEach((len, idx) => {
      const expectedVer = idx + 1;
      const qr = encodeQrMatrix('A'.repeat(len));
      assert.equal(qr.version, expectedVer, `length ${len} should pick version ${expectedVer}`);
      assert.equal(qr.size, 17 + 4 * expectedVer);
      // Exact module conservation proves finders + timing + alignment + format + version info occupy zero conflicting cells
      assert.equal(qr.dataModules, qr.expectedModules, `V${expectedVer} free module count mismatch`);

      // Verify Version Information 6x3 blocks (bottom-left and top-right mirror) for V7..V12
      if (expectedVer >= 7) {
        let bl = 0;
        let tr = 0;
        for (let i = 0; i < 18; i++) {
          const a = Math.floor(i / 3);
          const b = qr.size - 11 + (i % 3);
          if (qr.matrix[b][a]) bl |= 1 << i;
          if (qr.matrix[a][b]) tr |= 1 << i;
        }
        assert.equal(bl, expectedVersionInfo[expectedVer], `V${expectedVer} bottom-left version info BCH`);
        assert.equal(tr, expectedVersionInfo[expectedVer], `V${expectedVer} top-right version info BCH`);
      }
    });

    // Real-world TLS LAN Sync URL (138 bytes) & Chinese Share Card URL (~220 bytes) must succeed cleanly!
    const tlsLanUrl =
      'https://192.168.100.255:54321/sync/0123456789abcdef0123456789abcdef?fp=' +
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    const lanQr = encodeQrMatrix(tlsLanUrl);
    assert.equal(lanQr.version, 7);

    const zhShareUrl =
      'https://xianmo1.github.io/aether-pulse-player/share.html?t=' +
      encodeURIComponent('告白气球 · 星云律动现场版') +
      '&a=' +
      encodeURIComponent('周杰伦') +
      '&l=' +
      encodeURIComponent('亲爱的爱上你从那天起甜蜜的很轻易') +
      '&th=aurora&p=blackhole&b=118';
    const shareQr = encodeQrMatrix(zhShareUrl);
    assert.ok(shareQr.version >= 12 && shareQr.version <= 15);

    // Canvas renderer produces crisp minimum 2px modules with 4-module quiet zone
    let fillCount = 0;
    const mockCanvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        fillStyle: '',
        fillRect: () => { fillCount++; },
      }),
    };
    renderQrToCanvas(mockCanvas, tlsLanUrl, { size: 176 });
    assert.equal(mockCanvas.width, (45 + 8) * 3);
    assert.ok(fillCount > 200);

    // Payloads beyond Version 15 (520 bytes) still fail cleanly
    assert.throws(() => encodeQrMatrix('X'.repeat(521)), /QR payload too long/);
  });

  it('mobile-crypto handles corrupt/malformed KRC zlib payloads without unhandled rejections & guards RSA bounds', async () => {
    // Malformed base64
    assert.equal(await decryptKrcBase64('!!!not-valid-base64!!!'), '');
    // Valid base64 with krc1 header + random corrupt deflate bytes (previously leaked unhandled writer rejections!)
    const corrupt = Buffer.from('krc1\xde\xad\xbe\xef\x01\x02\x03\x04\x05\x06', 'binary').toString('base64');
    assert.equal(await decryptKrcBase64(corrupt), '');
    // Empty / too short
    assert.equal(await decryptKrcBase64(''), '');
    assert.equal(await decryptKrcBase64(Buffer.from('krc1').toString('base64')), '');
    // RSA input > 128 bytes throws explicit RangeError
    assert.throws(() => rsaNoPaddingEncryptHex('a'.repeat(129)), /128-byte modulus block/);
  });

  it('app.js tears down all audio/timer/PiP resources on pagehide and guards async pollers against overlap', () => {
    const src = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    // pagehide teardown checks
    assert.match(src, /pagehide[\s\S]{0,900}clear(?:Interval|Timeout)\(wallpaperCmdTimer\)/);
    assert.match(src, /pagehide[\s\S]{0,900}clearInterval\(focusTimerInterval\)/);
    assert.match(src, /pagehide[\s\S]{0,900}audio\.stopMicVisualizer\?\.\(\)/);
    assert.match(src, /pagehide[\s\S]{0,900}audio\.ambientMixer\?\.dispose\?\.\(\)/);
    assert.match(src, /pagehide[\s\S]{0,900}audio\.binauralEngine\?\.dispose\?\.\(\)/);
    assert.match(src, /pagehide[\s\S]{0,900}lyrics\?\.pipWindow\?\.close\?\.\(\)/);
    // Re-entrancy guards on async pollers
    assert.match(src, /startWallpaperCommandSync[\s\S]{0,600}if \(inFlight(?:\s*\|\|[^\n]+)?\) return;/);
    assert.match(src, /startLanSyncPoller[\s\S]{0,200}if \(inFlight\) return;/);
    assert.match(src, /if \(ncmBusy\) return;/);
    assert.match(src, /if \(qqBusy\) return;/);
    assert.match(src, /if \(kgBusy\) return;/);
  });
});
