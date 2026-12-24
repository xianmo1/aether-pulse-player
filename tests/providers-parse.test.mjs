import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import {
  md5Hex,
  aes128CbcEncryptBase64,
  aes128EcbEncryptHex,
  decryptKrcBase64,
  rsaNoPaddingEncryptHex,
} from '../public/js/mobile-crypto.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

describe('mobile-crypto byte-for-byte parity with Node crypto & zlib', () => {
  it('computes MD5 identically to node:crypto for ASCII and UTF-8 Chinese strings', () => {
    for (const sample of ['', 'aether-pulse-v1.5', '星云律动·赵雷·阿刁', 'NVPh5oo715z5DIWAeQlhMDsWXXf4hgot']) {
      const expected = crypto.createHash('md5').update(sample, 'utf8').digest('hex');
      assert.equal(md5Hex(sample), expected);
    }
  });

  it('encrypts AES-128-CBC and AES-128-ECB identically to node:crypto', () => {
    const plain = JSON.stringify({ s: '周杰伦', type: 1, limit: 15, offset: 0 });
    const key = '0CoJUm6Qyw8W8jud';
    const iv = '0102030405060708';

    const cbcCipher = crypto.createCipheriv('aes-128-cbc', Buffer.from(key), Buffer.from(iv));
    const expectedCbc = Buffer.concat([cbcCipher.update(plain, 'utf8'), cbcCipher.final()]).toString('base64');
    assert.equal(aes128CbcEncryptBase64(plain, key, iv), expectedCbc);

    const eapiKey = 'e82ckenh8dichen8';
    const ecbCipher = crypto.createCipheriv('aes-128-ecb', Buffer.from(eapiKey), null);
    const expectedEcb = Buffer.concat([ecbCipher.update(plain, 'utf8'), ecbCipher.final()]).toString('hex').toUpperCase();
    assert.equal(aes128EcbEncryptHex(plain, eapiKey), expectedEcb);
  });

  it('produces valid 256-hex-char RSA-1024 ciphertext & decrypts KuGou KRC XOR+zlib lyrics', async () => {
    const rsaOut = rsaNoPaddingEncryptHex('0123456789abcdef');
    assert.equal(rsaOut.length, 256);
    assert.match(rsaOut, /^[0-9a-f]{256}$/);

    // Construct synthetic KRC payload: 4-byte "krc1" magic + XOR-masked zlib deflated UTF-8 lyrics
    const krcKey = [64, 71, 97, 119, 94, 50, 116, 71, 81, 54, 49, 45, 206, 210, 110, 105];
    const lyricText = '[0,3200]<0,500,0>星<500,600,0>云<1100,800,0>律动';
    const deflated = zlib.deflateSync(Buffer.from(lyricText, 'utf8'));
    const masked = Buffer.alloc(4 + deflated.length);
    masked.write('krc1', 0, 'ascii');
    for (let i = 0; i < deflated.length; i++) {
      masked[4 + i] = deflated[i] ^ krcKey[i % krcKey.length];
    }
    const decrypted = await decryptKrcBase64(masked.toString('base64'));
    assert.equal(decrypted, lyricText);
  });

  it('guards runtime UI & mobile sources against promotional compliance regressions', () => {
    const checkedFiles = [
      'public/index.html',
      'public/js/app.js',
      'public/js/mobile-direct-engine.js',
      'android/app/src/main/java/com/aetherpulse/android/MusicWidgetProvider.java',
      'server/index.mjs',
    ];
    for (const rel of checkedFiles) {
      const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      assert.equal(/免VIP|VIP解锁/i.test(content), false, `Unexpected promotional string found in ${rel}`);
    }
  });
});
