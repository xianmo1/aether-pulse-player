import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  saveTrackToOfflineCache,
  getCachedLyric,
  pruneOrphanCacheFiles,
  getOfflineCacheDir,
} from '../server/offline-cache.mjs';
import { parseAudioBufferMetadata } from '../server/local-library.mjs';
import { midiNoteToStageBurst, WebMidiStageBridge } from '../public/js/midi-bridge.js';

function buildId3v23TextFrame(frameId, encodingByte, payloadBuf) {
  const body = Buffer.concat([Buffer.from([encodingByte]), payloadBuf]);
  const header = Buffer.alloc(10);
  header.write(frameId, 0, 'ascii');
  header.writeUInt32BE(body.length, 4);
  return Buffer.concat([header, body]);
}

function wrapId3v23(framesBuf) {
  const sz = framesBuf.length;
  const header = Buffer.from([
    0x49, 0x44, 0x33, 3, 0, 0,
    (sz >> 21) & 0x7f, (sz >> 14) & 0x7f, (sz >> 7) & 0x7f, sz & 0x7f,
  ]);
  return Buffer.concat([header, framesBuf]);
}

describe('v2.9.29 (135th Suite!) offline-cache races/ytlrc, ID3v2 GBK/UTF-8 decoding & MIDI/Web locale', () => {
  it('spares active .part/.tmp files during orphan pruning, preserves ytlrc, and cleans up replaced cover extensions', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-cache-v2929-'));
    const prevEnv = process.env.AETHER_DATA_DIR;
    process.env.AETHER_DATA_DIR = tmpDir;
    try {
      const audio = Buffer.alloc(8192, 0x41);
      const jpgCover = Buffer.alloc(256, 0xfe);
      const pngCover = Buffer.alloc(256, 0x89);
      const track = { platform: 'netease', id: '998877', title: '星云测试', artist: 'Aether' };

      const first = saveTrackToOfflineCache({
        track,
        audioBuffer: audio,
        audioMime: 'audio/mpeg',
        coverBuffer: jpgCover,
        coverMime: 'image/jpeg',
        lyric: { lrc: '[00:01.00]Hello', ytlrc: '[00:01.00]你好' },
      });
      assert.equal(first.ok, true);
      const cachedLrc = getCachedLyric('netease', '998877');
      assert.equal(cachedLrc.ytlrc, '[00:01.00]你好');

      // Re-cache same track with PNG cover -> old .jpg cover must be removed cleanly
      const oldJpgPath = path.join(getOfflineCacheDir(), 'covers', `${first.key}.jpg`);
      assert.equal(fs.existsSync(oldJpgPath), true);
      saveTrackToOfflineCache({
        track,
        audioBuffer: audio,
        audioMime: 'audio/mpeg',
        coverBuffer: pngCover,
        coverMime: 'image/png',
      });
      assert.equal(fs.existsSync(oldJpgPath), false, 'replaced cover extension should be unlinked');

      // Fresh .part & .tmp staging files must NOT be deleted by pruneOrphanCacheFiles
      const freshPart = path.join(getOfflineCacheDir(), 'audio', 'active-write.mp3.123.part');
      const freshTmp = path.join(getOfflineCacheDir(), 'audio', 'active-write.mp3.123.tmp');
      fs.writeFileSync(freshPart, audio);
      fs.writeFileSync(freshTmp, audio);
      pruneOrphanCacheFiles();
      assert.equal(fs.existsSync(freshPart), true);
      assert.equal(fs.existsSync(freshTmp), true);
    } finally {
      if (prevEnv === undefined) delete process.env.AETHER_DATA_DIR;
      else process.env.AETHER_DATA_DIR = prevEnv;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('decodes ID3v2 encoding=0 UTF-8 Chinese, GBK Chinese, and Western ISO-8859-1 tags without mojibake', () => {
    // 1. UTF-8 Chinese stored in encoding=0 (very common in Chinese MP3 taggers)
    const utf8Title = Buffer.from('告白气球', 'utf8');
    // 2. GBK bytes for "周杰伦" = D6 DC BD DC C2 D7
    const gbkArtist = Buffer.from([0xd6, 0xdc, 0xbd, 0xdc, 0xc2, 0xd7]);
    // 3. Western ISO-8859-1 "Café" = 43 61 66 E9 (invalid UTF-8 and invalid GB18030 tail byte -> latin1 fallback!)
    const latinAlbum = Buffer.from([0x43, 0x61, 0x66, 0xe9]);

    const mp3Buf = wrapId3v23(
      Buffer.concat([
        buildId3v23TextFrame('TIT2', 0, utf8Title),
        buildId3v23TextFrame('TPE1', 0, gbkArtist),
        buildId3v23TextFrame('TALB', 0, latinAlbum),
      ])
    );
    const meta = parseAudioBufferMetadata(mp3Buf, '.mp3', mp3Buf.length);
    assert.equal(meta.title, '告白气球');
    assert.equal(meta.artist, '周杰伦');
    assert.equal(meta.album, 'Café');
  });

  it('fixes MIDI note=0 jump bug, routes pitch_bend, and guards async requestMIDIAccess cancellation', async () => {
    const low = midiNoteToStageBurst(0, 100);
    assert.equal(low.note, 0, 'MIDI note 0 must not fall back to 60');
    assert.equal(low.xNorm, 0.12);

    let bends = 0;
    const fakeInput = {
      state: 'connected',
      listeners: [],
      addEventListener(_t, fn) { this.listeners.push(fn); },
      removeEventListener(_t, fn) { this.listeners = this.listeners.filter((f) => f !== fn); },
    };
    const prevNav = globalThis.navigator;
    let resolveMidi;
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        requestMIDIAccess: () => new Promise((r) => { resolveMidi = r; }),
      },
    });
    try {
      const bridge = new WebMidiStageBridge({ onPitchBend: () => { bends++; } });
      const pendingStart = bridge.start();
      // Cancel while permission prompt is still pending
      bridge.stop();
      resolveMidi({ inputs: new Map([['1', fakeInput]]), onstatechange: null });
      const count = await pendingStart;
      assert.equal(count, 0);
      assert.equal(bridge.active, false);
      assert.equal(fakeInput.listeners.length, 0);

      // Normal active pitch_bend forwarding
      const activeBridge = new WebMidiStageBridge({ onPitchBend: () => { bends++; } });
      const p2 = activeBridge.start();
      resolveMidi({ inputs: new Map([['1', fakeInput]]), onstatechange: null });
      await p2;
      fakeInput.listeners[0]({ data: new Uint8Array([0xe0, 0x00, 0x60]) });
      assert.equal(bends, 1);
      activeBridge.stop();
    } finally {
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value: prevNav });
    }
  });
});
