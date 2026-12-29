import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { cacheTrackFromUpstream } from '../server/offline-cache.mjs';
import { extractLocalTasteProfile, buildDailyRecommendations } from '../server/local-recommend.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('v2.9.49 offline-cache body timeout & cover cap, local-recommend coprime/dedupe & Android LocalMediaProxy SSRF/line-cap', () => {
  it('offline-cache enforces timeout across stalled audio body reads and rejects >5MB covers before buffering', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-oc-timeout-'));
    const prev = process.env.AETHER_DATA_DIR;
    process.env.AETHER_DATA_DIR = tmpDir;
    try {
      // 1. Stalled audio stream AFTER headers resolve must abort cleanly and release inFlightPrefetches
      let cancelled = false;
      const stallingFetch = async () => ({
        ok: true,
        status: 200,
        headers: new Map([['content-type', 'audio/mpeg']]),
        body: {
          getReader() {
            let chunkCount = 0;
            return {
              read() {
                chunkCount += 1;
                if (chunkCount === 1) return Promise.resolve({ done: false, value: new Uint8Array(1024) });
                return new Promise(() => {}); // stall forever
              },
              async cancel() {
                cancelled = true;
              },
            };
          },
        },
      });

      const res = await cacheTrackFromUpstream({
        track: { platform: 'kuwo', id: 'stall-1', title: 'Stall Test' },
        audioUrl: 'https://cdn.kuwo.cn/stall.mp3',
        fetchFn: stallingFetch,
        audioTimeoutMs: 70,
      });
      assert.equal(res.ok, false);
      assert.equal(cancelled, true, 'stalled audio reader must be cancelled on body timeout');

      // 2. Oversized cover (>5MB content-length) must be skipped while still caching audio cleanly
      let coverArrayBufCalled = false;
      const oversizedCoverFetch = async (url) => {
        if (url.endsWith('.mp3')) {
          return {
            ok: true,
            status: 200,
            headers: new Map([['content-type', 'audio/mpeg']]),
            async arrayBuffer() {
              return new Uint8Array(8192).fill(0x55).buffer;
            },
          };
        }
        return {
          ok: true,
          status: 200,
          headers: new Map([
            ['content-type', 'image/jpeg'],
            ['content-length', String(20 * 1024 * 1024)],
          ]),
          async arrayBuffer() {
            coverArrayBufCalled = true;
            return new ArrayBuffer(1024);
          },
        };
      };

      const res2 = await cacheTrackFromUpstream({
        track: { platform: 'kuwo', id: 'bigcov-1', title: 'Big Cover Test', cover: 'https://cdn.kuwo.cn/huge.jpg' },
        audioUrl: 'https://cdn.kuwo.cn/ok.mp3',
        fetchFn: oversizedCoverFetch,
      });
      assert.equal(res2.ok, true);
      assert.equal(coverArrayBufCalled, false, 'must skip downloading >5MB covers based on Content-Length');
      assert.equal(res2.entry.coverFile, '');
    } finally {
      if (prev === undefined) delete process.env.AETHER_DATA_DIR;
      else process.env.AETHER_DATA_DIR = prev;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('local-recommend merges case-insensitive artists, filters placeholders, and visits 4 distinct local tracks when length is a multiple of 7', async () => {
    const prof = extractLocalTasteProfile({
      favorites: [
        { uid: 'qq:1', platform: 'qq', id: '1', title: 'A', artist: 'Jay Chou feat. A-Mei' },
        { uid: 'qq:2', platform: 'qq', id: '2', title: 'B', artist: 'jay chou' },
        { uid: 'qq:3', platform: 'qq', id: '3', title: 'C', artist: 'Unknown Artist' },
      ],
    });
    assert.equal(prof.topArtists[0].artist, 'Jay Chou');
    assert.equal(prof.topArtists[0].score, 6);
    assert.ok(!prof.topArtists.some((a) => a.artist.toLowerCase().includes('unknown')));

    // Exactly 7 local tracks -> coprime stride (3 instead of 7) must yield 4 distinct tracks!
    const local7 = Array.from({ length: 7 }, (_, i) => ({
      uid: `local_lib:${i}`,
      platform: 'local_lib',
      id: `l${i}`,
      title: `Local Track ${i}`,
      artist: `Artist ${i}`,
    }));
    const rec = await buildDailyRecommendations({
      localTracks: local7,
      dateKey: '2026-12-28',
      limit: 10,
    });
    const localRecs = rec.tracks.filter((t) => t.recommendReason === '本地曲库漫游');
    assert.equal(localRecs.length, 4, '7-track local library must produce 4 distinct rediscoveries, not 1 repeated 4x');
    assert.equal(new Set(localRecs.map((t) => t.id)).size, 4);
  });

  it('Android LocalMediaProxy enforces manual SSRF redirect validation in handleNativeHttp, IPv6 private checks, and bounded HTTP line/header limits', () => {
    const java = fs.readFileSync(
      path.join(ROOT, 'android/app/src/main/java/com/aetherpulse/android/LocalMediaProxy.java'),
      'utf8'
    );
    assert.match(java, /MAX_HTTP_LINE_BYTES\s*=\s*16384/);
    assert.match(java, /MAX_HTTP_HEADERS\s*=\s*64/);
    assert.match(java, /lower\.startsWith\("fe80:"\)/);
    const nativeBlock = java.slice(java.indexOf('private void handleNativeHttp'), java.indexOf('private void handleStreamProxy'));
    assert.match(nativeBlock, /setInstanceFollowRedirects\(false\)/);
    assert.match(nativeBlock, /isPrivateOrLoopbackHost\(resolved\.getHost\(\)\)/);
    assert.match(nativeBlock, /crossHostRedirected/);
  });
});
