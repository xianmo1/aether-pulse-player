import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  scanLocalFolders,
  readLocalTrackCover,
  readLocalTrackLyric,
  parseFilenameFallback,
  getAudioMime,
} from '../server/local-library.mjs';

function encodeSynchsafe32(n) {
  return Buffer.from([(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f]);
}

function makeId3v23TextFrame(id, text) {
  const payload = Buffer.concat([Buffer.from([0x03]), Buffer.from(text, 'utf8')]);
  const hdr = Buffer.alloc(10);
  hdr.write(id, 0, 4, 'ascii');
  hdr.writeUInt32BE(payload.length, 4);
  return Buffer.concat([hdr, payload]);
}

function makeId3v23ApicFrame(mime, imgBytes) {
  const payload = Buffer.concat([
    Buffer.from([0x00]),
    Buffer.from(mime, 'ascii'),
    Buffer.from([0x00, 0x03, 0x00]), // null + front cover type + empty desc null
    imgBytes,
  ]);
  const hdr = Buffer.alloc(10);
  hdr.write('APIC', 0, 4, 'ascii');
  hdr.writeUInt32BE(payload.length, 4);
  return Buffer.concat([hdr, payload]);
}

function buildSyntheticMp3({ title, artist, album, jpegBytes }) {
  const frames = Buffer.concat([
    makeId3v23TextFrame('TIT2', title),
    makeId3v23TextFrame('TPE1', artist),
    makeId3v23TextFrame('TALB', album),
    makeId3v23ApicFrame('image/jpeg', jpegBytes),
  ]);
  const header = Buffer.concat([
    Buffer.from('ID3', 'ascii'),
    Buffer.from([0x03, 0x00, 0x00]),
    encodeSynchsafe32(frames.length),
  ]);
  // Add minimal MPEG1 Layer3 128kbps 44.1kHz frame padding
  const audioStub = Buffer.alloc(4096, 0x00);
  audioStub[0] = 0xff;
  audioStub[1] = 0xfb;
  audioStub[2] = 0x90;
  return Buffer.concat([header, frames, audioStub]);
}

function buildFlacBlock(type, body, isLast = false) {
  const hdr = Buffer.alloc(4);
  hdr[0] = (isLast ? 0x80 : 0x00) | (type & 0x7f);
  hdr[1] = (body.length >> 16) & 0xff;
  hdr[2] = (body.length >> 8) & 0xff;
  hdr[3] = body.length & 0xff;
  return Buffer.concat([hdr, body]);
}

function buildSyntheticFlac({ title, artist, album, sampleRate = 44100, totalSamples = 132300, pngBytes }) {
  // STREAMINFO (34 bytes)
  const si = Buffer.alloc(34, 0);
  // Bytes 10..17: 20-bit sampleRate | 3-bit channels-1 | 5-bit bps-1 | 36-bit totalSamples
  const sr = sampleRate & 0xfffff;
  si[10] = (sr >> 12) & 0xff;
  si[11] = (sr >> 4) & 0xff;
  si[12] = ((sr & 0x0f) << 4) | (1 << 1) | 0; // 2 channels, 16-bit
  si[13] = (15 << 4) | Math.floor(totalSamples / 0x100000000);
  si.writeUInt32BE(totalSamples >>> 0, 14);

  // VORBIS_COMMENT
  const vendor = Buffer.from('AetherTest', 'utf8');
  const comments = [`TITLE=${title}`, `ARTIST=${artist}`, `ALBUM=${album}`].map((s) => Buffer.from(s, 'utf8'));
  const vcParts = [Buffer.alloc(4), vendor, Buffer.alloc(4)];
  vcParts[0].writeUInt32LE(vendor.length, 0);
  vcParts[2].writeUInt32LE(comments.length, 0);
  for (const c of comments) {
    const lb = Buffer.alloc(4);
    lb.writeUInt32LE(c.length, 0);
    vcParts.push(lb, c);
  }
  const vc = Buffer.concat(vcParts);

  // PICTURE
  const mimeBuf = Buffer.from('image/png', 'ascii');
  const picParts = [];
  const u32 = (v) => { const b = Buffer.alloc(4); b.writeUInt32BE(v, 0); return b; };
  picParts.push(u32(3), u32(mimeBuf.length), mimeBuf, u32(0), u32(100), u32(100), u32(24), u32(0), u32(pngBytes.length), pngBytes);
  const pic = Buffer.concat(picParts);

  return Buffer.concat([
    Buffer.from('fLaC', 'ascii'),
    buildFlacBlock(0, si, false),
    buildFlacBlock(4, vc, false),
    buildFlacBlock(6, pic, true),
  ]);
}

function buildSyntheticWav(durationSec = 2, sampleRate = 44100) {
  const numChannels = 2;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const dataSize = byteRate * durationSec;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(numChannels * (bitsPerSample / 8), 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, Buffer.alloc(64, 0)]);
}

describe('local-library scanner, tag parser, embedded artwork & sibling .lrc', () => {
  it('parses filename fallbacks and MIME mappings accurately', () => {
    assert.deepEqual(parseFilenameFallback('01 - 赵雷 - 成都.flac'), { artist: '赵雷', title: '成都' });
    assert.deepEqual(parseFilenameFallback('02. 夜曲.mp3'), { artist: '本地歌手', title: '夜曲' });
    assert.equal(getAudioMime('demo.flac'), 'audio/flac');
    assert.equal(getAudioMime('demo.mp3'), 'audio/mpeg');
    assert.equal(getAudioMime('demo.m4a'), 'audio/mp4');
  });

  it('recursively scans MP3 ID3v2.3 + FLAC Vorbis/PICTURE + WAV + sibling .lrc', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-local-lib-'));
    const subDir = path.join(tmpDir, 'Lossless');
    fs.mkdirSync(subDir, { recursive: true });

    const fakeJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
    const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);

    const mp3Path = path.join(tmpDir, 'track1.mp3');
    fs.writeFileSync(mp3Path, buildSyntheticMp3({
      title: '星海漫游',
      artist: '星云实验室',
      album: '液态玻璃 Vol.1',
      jpegBytes: fakeJpeg,
    }));
    fs.writeFileSync(path.join(tmpDir, 'track1.lrc'), '[00:01.00]光束穿过星尘\n[00:05.50]律动在耳边绽放\n', 'utf8');

    const flacPath = path.join(subDir, 'track2.flac');
    fs.writeFileSync(flacPath, buildSyntheticFlac({
      title: '无损极光',
      artist: '星云实验室',
      album: 'Hi-Res 典藏',
      sampleRate: 44100,
      totalSamples: 132300,
      pngBytes: fakePng,
    }));

    const wavPath = path.join(subDir, '03 - 深夜钢琴师 - 雨夜微光.wav');
    fs.writeFileSync(wavPath, buildSyntheticWav(2, 44100));

    try {
      const summary = scanLocalFolders([tmpDir]);
      assert.equal(summary.ok, true);
      assert.equal(summary.totalTracks, 3);
      assert.equal(summary.tracks.length, 3);
      // Ensure private absolute filePath is never leaked in public API summary
      assert.equal(summary.tracks.every((t) => t.filePath === undefined), true);

      const mp3 = summary.tracks.find((t) => t.title === '星海漫游');
      assert.ok(mp3, 'MP3 ID3v2.3 title should be parsed');
      assert.equal(mp3.artist, '星云实验室');
      assert.equal(mp3.album, '液态玻璃 Vol.1');
      assert.equal(mp3.hasLrc, true);
      assert.ok(mp3.cover.startsWith('/api/local/cover/'));

      const mp3Cover = readLocalTrackCover(mp3.id);
      assert.equal(mp3Cover.mime, 'image/jpeg');
      assert.deepEqual(mp3Cover.data, fakeJpeg);

      const mp3Lrc = readLocalTrackLyric(mp3.id);
      assert.ok(mp3Lrc.lrc.includes('光束穿过星尘'));

      const flac = summary.tracks.find((t) => t.title === '无损极光');
      assert.ok(flac, 'FLAC Vorbis title should be parsed');
      assert.equal(flac.artist, '星云实验室');
      assert.equal(flac.album, 'Hi-Res 典藏');
      assert.equal(flac.duration, 3);
      const flacCover = readLocalTrackCover(flac.id);
      assert.equal(flacCover.mime, 'image/png');
      assert.deepEqual(flacCover.data, fakePng);

      const wav = summary.tracks.find((t) => t.title === '雨夜微光');
      assert.ok(wav, 'WAV filename fallback should be parsed');
      assert.equal(wav.artist, '深夜钢琴师');
      assert.equal(wav.duration, 2);

      // Artists grouping should combine both 星云实验室 tracks
      const labArtist = summary.artists.find((a) => a.name === '星云实验室');
      assert.equal(labArtist?.count, 2);
    } finally {
      scanLocalFolders([]);
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
