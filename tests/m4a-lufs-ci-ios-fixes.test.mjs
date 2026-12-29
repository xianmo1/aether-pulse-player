import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  parseAudioBufferMetadata,
  parseFilenameFallback,
} from '../server/local-library.mjs';
import {
  estimateTruePeakDb,
  LufsLoudnessTracker,
} from '../public/js/lufs-meter.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function mp4Atom(typeLatin1, payloadBuf) {
  const hdr = Buffer.alloc(8);
  hdr.writeUInt32BE(8 + payloadBuf.length, 0);
  hdr.write(typeLatin1, 4, 4, 'latin1');
  return Buffer.concat([hdr, payloadBuf]);
}

function mp4IlstText(typeLatin1, text) {
  const utf8 = Buffer.from(text, 'utf8');
  const dataBody = Buffer.alloc(8 + utf8.length);
  dataBody.writeUInt32BE(1, 0); // UTF-8 flag
  dataBody.writeUInt32BE(0, 4);
  utf8.copy(dataBody, 8);
  return mp4Atom(typeLatin1, mp4Atom('data', dataBody));
}

describe('v2.9.47 M4A ©nam/©ART/©alb latin1 fix, LUFS Infinity/NaN guard & Apple Silicon build-ios CI runner', () => {
  it('parses MP4/M4A ©nam, ©ART, ©alb, covr & mvhd duration accurately and preserves hyphenated artists in filename fallback', () => {
    // Build minimal MP4 moov -> mvhd + udta -> meta (4-byte ver/flags) -> ilst -> ©nam, ©ART, ©alb, covr
    const mvhd = Buffer.alloc(24, 0);
    mvhd.writeUInt32BE(1000, 12); // timescale = 1000
    mvhd.writeUInt32BE(245000, 16); // duration = 245s

    const fakePng = Buffer.alloc(32, 0x89);
    const covrDataBody = Buffer.alloc(8 + fakePng.length);
    covrDataBody.writeUInt32BE(14, 0); // 14 = PNG
    fakePng.copy(covrDataBody, 8);

    const ilst = mp4Atom(
      'ilst',
      Buffer.concat([
        mp4IlstText('\u00a9nam', '夜的第七章'),
        mp4IlstText('\u00a9ART', '周杰伦'),
        mp4IlstText('\u00a9alb', '依然范特西'),
        mp4Atom('covr', mp4Atom('data', covrDataBody)),
      ])
    );
    const metaAtom = mp4Atom('meta', Buffer.concat([Buffer.alloc(4, 0), ilst]));
    const moov = mp4Atom('moov', Buffer.concat([mp4Atom('mvhd', mvhd), mp4Atom('udta', metaAtom)]));

    const parsed = parseAudioBufferMetadata(moov, '.m4a', moov.length, { includeCover: true });
    assert.equal(parsed.title, '夜的第七章', '0xA9 ©nam atom must decode via latin1 without stripping high bit');
    assert.equal(parsed.artist, '周杰伦');
    assert.equal(parsed.album, '依然范特西');
    assert.equal(parsed.duration, 245);
    assert.equal(parsed.hasCover, true);
    assert.equal(parsed.cover?.mime, 'image/png');

    // Hyphenated artists preserved
    assert.deepEqual(parseFilenameFallback('01 - Jay-Z - Empire State.m4a'), {
      artist: 'Jay-Z',
      title: 'Empire State',
    });
    assert.deepEqual(parseFilenameFallback('Lo-Fi - Midnight Rain.flac'), {
      artist: 'Lo-Fi',
      title: 'Midnight Rain',
    });
  });

  it('guards LUFS & 4x True Peak estimator against NaN and Infinity PCM glitches cleanly', () => {
    const glitchy = [0.2, 0.3, NaN, Infinity, -Infinity, 0.4, -0.3, 0.2];
    const tp = estimateTruePeakDb(glitchy);
    assert.equal(Number.isFinite(tp.samplePeakDb), true);
    assert.equal(Number.isFinite(tp.truePeakDbTp), true);
    assert.equal(tp.interSampleOver, false);

    const tracker = new LufsLoudnessTracker();
    const out = tracker.update(0.1, { timeData: glitchy });
    assert.equal(Number.isFinite(out.momentaryLufs), true);
    assert.equal(Number.isFinite(out.shortTermLufs), true);
    assert.equal(Number.isFinite(out.integratedLufs), true);
    assert.equal(Number.isFinite(out.truePeakDbTp), true);
    assert.equal(Number.isFinite(out.crestDb), true);
  });

  it('runs build-ios on verified macos-15-intel runner in release.yml (macos-15 received 0 runners and auto-cancelled)', () => {
    const yml = fs.readFileSync(path.join(ROOT, '.github/workflows/release.yml'), 'utf8');
    const iosBlock = yml.slice(yml.indexOf('build-ios:'), yml.indexOf('build-android-harmony:'));
    assert.match(iosBlock, /runs-on:\s*macos-15-intel\b/);
    assert.doesNotMatch(iosBlock, /runs-on:\s*macos-15\s*$/m);
  });
});
