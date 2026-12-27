import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { importSafeBackup, loadStore } from '../server/store.mjs';

describe('store backup sanitization, atomic writes & website recorder/battery hardening (v2.9.13)', () => {
  it('sanitizes imported backup tracks (preserving Hi-Res hashes, stripping blob: & bloat) and leaves zero .tmp files', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-store-bk-'));
    const origDir = process.env.AETHER_DATA_DIR;
    const origMulti = process.env.AETHER_MULTI_USER;
    process.env.AETHER_DATA_DIR = tmpDir;
    delete process.env.AETHER_MULTI_USER;

    try {
      const res = importSafeBackup({
        customPlaylists: [
          {
            id: 'pl-1',
            name: 'Hi-Res 备份',
            cover: 'blob:http://localhost/bad-pl-cover',
            tracks: [
              {
                platform: 'kugou',
                id: 'KG_1',
                sqHash: 'SQ_1',
                hiresHash: 'HR_1',
                emixsongid: 'EMIX_1',
                title: '光辉岁月',
                artist: 'Beyond',
                cover: 'blob:http://localhost/bad-track-cover',
                maliciousExtra: 'x'.repeat(2000),
              },
            ],
          },
        ],
        favorites: [
          { platform: 'local', id: '', title: '本地A', artist: '歌手A' },
          { platform: 'local', id: '', title: '本地B', artist: '歌手B' },
        ],
        history: [
          { platform: 'qq', id: 'Q1', mediaMid: 'MM_1', title: '稻香', artist: '周杰伦', junk: 123 },
        ],
      });

      assert.equal(res.ok, true);
      assert.equal(res.addedPlaylists, 1);
      assert.equal(res.addedFavorites, 2, 'Local tracks with empty id must deduplicate by title, not collide');
      assert.equal(res.addedHistory, 1);

      const stored = loadStore();
      assert.equal(stored.customPlaylists[0].cover, '');
      assert.equal(stored.customPlaylists[0].tracks[0].sqHash, 'SQ_1');
      assert.equal(stored.customPlaylists[0].tracks[0].hiresHash, 'HR_1');
      assert.equal(stored.customPlaylists[0].tracks[0].cover, '');
      assert.equal('maliciousExtra' in stored.customPlaylists[0].tracks[0], false);
      assert.equal(stored.history[0].mediaMid, 'MM_1');
      assert.equal('junk' in stored.history[0], false);

      const leftoverTmps = fs.readdirSync(tmpDir).filter((f) => f.endsWith('.tmp'));
      assert.deepEqual(leftoverTmps, []);
    } finally {
      if (origDir === undefined) delete process.env.AETHER_DATA_DIR;
      else process.env.AETHER_DATA_DIR = origDir;
      if (origMulti === undefined) delete process.env.AETHER_MULTI_USER;
      else process.env.AETHER_MULTI_USER = origMulti;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('hardens website 9:16 recorder, true visibilitychange sleep, pagehide dispose, and removes stale v1.7 demo lyrics', () => {
    const mainSrc = fs.readFileSync(path.resolve('website/main.js'), 'utf8');
    assert.match(mainSrc, /releaseWebRecTracks/);
    assert.match(mainSrc, /rec\.onerror\s*=/);
    assert.match(mainSrc, /traceRoundedRect/);
    assert.match(mainSrc, /document\.addEventListener\(['"]visibilitychange['"]/);
    assert.match(mainSrc, /window\.addEventListener\(['"]pagehide['"]/);
    assert.match(mainSrc, /synth\.dispose\(\)/);

    const synthSrc = fs.readFileSync(path.resolve('website/audio-synth.js'), 'utf8');
    assert.match(synthSrc, /dispose\(\)\s*\{/);
    assert.doesNotMatch(synthSrc, /Aether Pulse v1\.7|38 automated tests/);
  });
});
