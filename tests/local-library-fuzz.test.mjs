import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseAudioBufferMetadata } from '../server/local-library.mjs';

function makePrng(seed = 0x5f3759df) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s;
  };
}

describe('local-library binary tag parser fuzz & malformed-file resilience', () => {
  it('survives truncated, oversized, zero-size, and deeply-nested crafted MP3/FLAC/MP4/WAV inputs without crashing or hanging', () => {
    const t0 = Date.now();
    const crafted = [
      // Empty & tiny buffers
      ['.mp3', Buffer.alloc(0)],
      ['.flac', Buffer.from('fLaC')],
      ['.m4a', Buffer.from([0, 0, 0, 0, 0x6d, 0x6f, 0x6f, 0x76])],
      ['.wav', Buffer.from('RIFF\xff\xff\xff\xffWAVE')],

      // ID3v2 with huge extended header & oversized synchsafe frame
      ['.mp3', Buffer.concat([
        Buffer.from('ID3'), Buffer.from([3, 0, 0x40, 0x7f, 0x7f, 0x7f, 0x7f]),
        Buffer.from([0xff, 0xff, 0xff, 0xff]),
      ])],
      // ID3v2 APIC missing null terminators & odd UTF-16 length
      ['.mp3', Buffer.concat([
        Buffer.from('ID3'), Buffer.from([3, 0, 0, 0, 0, 0, 40]),
        Buffer.from('APIC'), Buffer.from([0, 0, 0, 20]), Buffer.from([0, 0]),
        Buffer.from([0x01, 0x69, 0x6d, 0x61, 0x67, 0x65, 0x00, 0x03, 0xff, 0xfe, 0x41]),
      ])],
      // ID3v2 TIT2 UTF-16BE truncated
      ['.mp3', Buffer.concat([
        Buffer.from('ID3'), Buffer.from([4, 0, 0, 0, 0, 0, 20]),
        Buffer.from('TIT2'), Buffer.from([0, 0, 0, 5]), Buffer.from([0, 0]),
        Buffer.from([0x01, 0xfe, 0xff, 0x00, 0x41]),
      ])],

      // FLAC STREAMINFO zero sampleRate + huge VORBIS_COMMENT vendorLen/count + huge PICTURE mimeLen
      ['.flac', Buffer.concat([
        Buffer.from('fLaC'),
        // blockType 0 (STREAMINFO), len 18, all zeros (sr=0)
        Buffer.from([0x00, 0x00, 0x00, 18]), Buffer.alloc(18, 0),
        // blockType 4 (VORBIS_COMMENT), len 12, vendorLen = 0xffffffff
        Buffer.from([0x04, 0x00, 0x00, 12]), Buffer.from([0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0, 0, 0, 0]),
        // blockType 4 (VORBIS_COMMENT), len 16, vendorLen=0, count=0xffffffff, itemLen=0
        Buffer.from([0x04, 0x00, 0x00, 16]), Buffer.from([0, 0, 0, 0, 0xff, 0xff, 0xff, 0xff, 0, 0, 0, 0, 0, 0, 0, 0]),
        // blockType 6 (PICTURE), len 40, mimeLen=0xffffffff
        Buffer.from([0x86, 0x00, 0x00, 40]), Buffer.concat([Buffer.from([0, 0, 0, 3, 0xff, 0xff, 0xff, 0xff]), Buffer.alloc(32, 0)]),
      ])],

      // MP4 deeply nested moov recursion bomb (64 levels deep)
      ['.m4a', (() => {
        let buf = Buffer.from([0, 0, 0, 16, ...Buffer.from('mvhd'), 0, 0, 0, 0, 0, 0, 0, 0]);
        for (let i = 0; i < 64; i++) {
          const hdr = Buffer.alloc(8);
          hdr.writeUInt32BE(buf.length + 8, 0);
          hdr.write('moov', 4, 'ascii');
          buf = Buffer.concat([hdr, buf]);
        }
        return buf;
      })()],

      // MP4 64-bit atom overflow (size === 1, big = 0xffffffffffffffff) & invalid size === 4
      ['.m4a', Buffer.from([
        0, 0, 0, 1, ...Buffer.from('moov'), 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff,
      ])],
      ['.m4a', Buffer.from([0, 0, 0, 4, ...Buffer.from('moov'), 0, 0, 0, 0])],

      // WAV with zero byteRate & huge chunk sizes
      ['.wav', Buffer.concat([
        Buffer.from('RIFF'), Buffer.from([0xff, 0xff, 0xff, 0xff]), Buffer.from('WAVE'),
        Buffer.from('fmt '), Buffer.from([16, 0, 0, 0]), Buffer.alloc(16, 0),
        Buffer.from('JUNK'), Buffer.from([0xff, 0xff, 0xff, 0xff]),
        Buffer.from('data'), Buffer.from([0xff, 0xff, 0xff, 0xff]),
      ])],
    ];

    for (const [ext, buf] of crafted) {
      const res = parseAudioBufferMetadata(buf, ext, buf.length, { includeCover: true });
      assert.equal(typeof res.title, 'string');
      assert.equal(typeof res.duration, 'number');
      assert.ok(Number.isFinite(res.duration));
    }

    // 120 deterministic pseudo-random fuzz buffers across all 4 binary parsers
    const rand = makePrng(20261225);
    const exts = ['.mp3', '.flac', '.m4a', '.wav'];
    const magics = {
      '.mp3': Buffer.from('ID3\x03\x00\x00'),
      '.flac': Buffer.from('fLaC'),
      '.m4a': Buffer.from([0, 0, 0, 64, ...Buffer.from('moov')]),
      '.wav': Buffer.from('RIFF\x80\x00\x00\x00WAVE'),
    };
    for (let i = 0; i < 120; i++) {
      const ext = exts[i % exts.length];
      const len = 8 + (rand() % 512);
      const noise = Buffer.alloc(len);
      for (let j = 0; j < len; j++) noise[j] = rand() & 0xff;
      const sample = i % 2 === 0 ? Buffer.concat([magics[ext], noise]) : noise;
      const res = parseAudioBufferMetadata(sample, ext, sample.length, { includeCover: true });
      assert.equal(typeof res.duration, 'number');
      assert.ok(Number.isFinite(res.duration));
    }

    assert.ok(Date.now() - t0 < 2000, 'Fuzz suite must finish quickly with zero infinite loops');
  });
});
