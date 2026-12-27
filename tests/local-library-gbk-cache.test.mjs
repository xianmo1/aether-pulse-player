import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { decodeTextBufferAuto } from '../server/local-library.mjs';
import { enforceOfflineCacheLimit, getOfflineCacheDir, pruneOrphanCacheFiles } from '../server/offline-cache.mjs';

describe('local-library-gbk & offline-cache-reaper (v2.9.7)', () => {
  it('decodes UTF-8, UTF-8 BOM, UTF-16LE BOM, and GBK/GB18030 Chinese .lrc lyric buffers cleanly without mojibake', () => {
    const utf8 = Buffer.from('[00:01.00]星云律动', 'utf8');
    assert.equal(decodeTextBufferAuto(utf8), '[00:01.00]星云律动');

    const utf8Bom = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), utf8]);
    assert.equal(decodeTextBufferAuto(utf8Bom), '[00:01.00]星云律动');

    const utf16le = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('[00:02.00]极光海', 'utf16le')]);
    assert.equal(decodeTextBufferAuto(utf16le), '[00:02.00]极光海');

    // GBK bytes for "中文歌词": D6 D0 CE C4 B8 E8 B4 CA
    const gbkBytes = Buffer.from([0x5b, 0x30, 0x30, 0x3a, 0x30, 0x33, 0x5d, 0xd6, 0xd0, 0xce, 0xc4, 0xb8, 0xe8, 0xb4, 0xca]);
    assert.equal(decodeTextBufferAuto(gbkBytes), '[00:03]中文歌词');
  });

  it('reaps unreferenced orphan audio/cover/lyric files and stale .tmp files in offline-cache', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-orphan-cache-'));
    const prevDir = process.env.AETHER_DATA_DIR;
    try {
      process.env.AETHER_DATA_DIR = tmpDir;
      const cacheRoot = getOfflineCacheDir();
      const audioDir = path.join(cacheRoot, 'audio');
      const coverDir = path.join(cacheRoot, 'covers');
      fs.mkdirSync(audioDir, { recursive: true });
      fs.mkdirSync(coverDir, { recursive: true });

      const orphanAudio = path.join(audioDir, 'deadbeef.mp3');
      const orphanCover = path.join(coverDir, 'deadbeef.jpg');
      const staleTmp = path.join(audioDir, 'aborted.tmp');
      fs.writeFileSync(orphanAudio, Buffer.alloc(8192));
      fs.writeFileSync(orphanCover, Buffer.alloc(1024));
      fs.writeFileSync(staleTmp, Buffer.alloc(512));
      // Backdate staleTmp by 10 minutes
      const old = new Date(Date.now() - 10 * 60 * 1000);
      fs.utimesSync(staleTmp, old, old);

      const res = enforceOfflineCacheLimit(512);
      assert.equal(res.orphansRemoved, 3);
      assert.equal(fs.existsSync(orphanAudio), false);
      assert.equal(fs.existsSync(orphanCover), false);
      assert.equal(fs.existsSync(staleTmp), false);
      assert.equal(pruneOrphanCacheFiles(), 0);
    } finally {
      if (prevDir === undefined) delete process.env.AETHER_DATA_DIR;
      else process.env.AETHER_DATA_DIR = prevDir;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
