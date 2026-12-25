import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  saveTrackToOfflineCache,
  getOfflineCacheSummary,
  getCachedTrackEntry,
  getCachedAudioByKey,
  getCachedCoverByKey,
  getCachedLyric,
  enforceOfflineCacheLimit,
  deleteCachedTrack,
  clearOfflineCache,
  normalizeCacheLimitMb,
} from '../server/offline-cache.mjs';

describe('offline-cache filesystem LRU audio cache', () => {
  it('saves audio, cover & lyrics, serves offline lookups, enforces LRU eviction, and clears cleanly', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-offline-cache-'));
    const prevDataDir = process.env.AETHER_DATA_DIR;
    process.env.AETHER_DATA_DIR = tmpDir;

    try {
      assert.equal(normalizeCacheLimitMb(10), 64);
      assert.equal(normalizeCacheLimitMb(512), 512);
      assert.equal(normalizeCacheLimitMb(99999), 8192);

      // Reject HTML error responses and tiny payloads
      assert.throws(() => {
        saveTrackToOfflineCache({
          track: { platform: 'kuwo', id: 'bad1', title: 'Bad' },
          audioBuffer: Buffer.from('<!DOCTYPE html><html>404</html>'.repeat(200)),
        });
      });
      assert.throws(() => {
        saveTrackToOfflineCache({
          track: { platform: 'kuwo', id: 'bad2', title: 'Tiny' },
          audioBuffer: Buffer.alloc(100),
        });
      });

      const audioA = Buffer.alloc(12000, 0x41);
      const audioB = Buffer.alloc(12000, 0x42);
      const audioC = Buffer.alloc(12000, 0x43);
      const fakeJpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(120, 0x11), Buffer.from([0xff, 0xd9])]);

      const resA = saveTrackToOfflineCache({
        track: { platform: 'kuwo', id: 'trackA', title: '星海第一首', artist: '歌手A', duration: 210 },
        audioBuffer: audioA,
        audioMime: 'audio/mpeg',
        coverBuffer: fakeJpeg,
        coverMime: 'image/jpeg',
        lyric: { lrc: '[00:01.00]离线歌词测试\n', tlyric: '' },
        qualityLabel: 'MP3 320k',
        br: 320000,
      });
      assert.equal(resA.ok, true);

      await new Promise((r) => setTimeout(r, 15));
      const resB = saveTrackToOfflineCache({
        track: { platform: 'netease', id: 'trackB', title: '星海第二首', artist: '歌手B', duration: 195 },
        audioBuffer: audioB,
        audioMime: 'audio/flac',
        qualityLabel: 'FLAC 960k',
        br: 960000,
      });
      assert.equal(resB.ok, true);

      // Verify offline lookup for trackA (audio, cover & lyric)
      const entryA = getCachedTrackEntry('kuwo', 'trackA', { touch: true });
      assert.ok(entryA);
      assert.equal(entryA.audioExt, 'mp3');
      const streamA = getCachedAudioByKey(entryA.key);
      assert.ok(streamA && fs.existsSync(streamA.filePath));
      const covA = getCachedCoverByKey(entryA.key);
      assert.ok(covA && covA.mime === 'image/jpeg');
      const lrcA = getCachedLyric('kuwo', 'trackA');
      assert.ok(lrcA?.lrc?.includes('离线歌词测试'));

      // Touch trackA AFTER trackB so trackB becomes the Least Recently Used item!
      await new Promise((r) => setTimeout(r, 15));
      getCachedTrackEntry('kuwo', 'trackA', { touch: true });
      await new Promise((r) => setTimeout(r, 15));

      // Save trackC with tight maxBytesOverride (26 KB) -> must evict trackB (LRU) while keeping trackA & trackC
      const resC = saveTrackToOfflineCache({
        track: { platform: 'qq', id: 'trackC', title: '星海第三首', artist: '歌手C', duration: 180 },
        audioBuffer: audioC,
        audioMime: 'audio/mpeg',
        maxBytesOverride: 26000,
      });
      assert.equal(resC.ok, true);
      assert.ok(resC.evictedKeys.includes(resB.key), 'LRU trackB must be evicted first');
      assert.equal(getCachedTrackEntry('netease', 'trackB', { touch: false }), null);
      assert.ok(getCachedTrackEntry('kuwo', 'trackA', { touch: false }), 'Recently played trackA must remain');
      assert.ok(getCachedTrackEntry('qq', 'trackC', { touch: false }), 'Newly saved trackC must remain');

      const summary = getOfflineCacheSummary({ enabled: true, maxMb: 256 });
      assert.equal(summary.totalTracks, 2);
      assert.equal(summary.maxMb, 256);

      // Single delete + enforce limit + clear all
      const afterDel = deleteCachedTrack(resC.key, { enabled: true, maxMb: 256 });
      assert.equal(afterDel.totalTracks, 1);
      const afterEnforce = enforceOfflineCacheLimit(256);
      assert.ok(afterEnforce.usedBytes > 0);
      const afterClear = clearOfflineCache({ enabled: true, maxMb: 256 });
      assert.equal(afterClear.totalTracks, 0);
      assert.equal(afterClear.usedBytes, 0);
    } finally {
      if (prevDataDir === undefined) delete process.env.AETHER_DATA_DIR;
      else process.env.AETHER_DATA_DIR = prevDataDir;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
