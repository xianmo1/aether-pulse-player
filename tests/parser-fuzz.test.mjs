import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseLrc,
  parseYrc,
  parseQrc,
  parseKrc,
  buildUnifiedLyrics,
} from '../public/js/lyrics-engine.js';
import {
  parseM3uPlaylist,
  parsePortablePlaylistJson,
} from '../public/js/playlist-io.js';
import { decodeSceneCode } from '../public/js/scene-presets.js';
import { parseReplayGainDb, parseReplayGainPeak, computeReplayGainLinear } from '../public/js/replaygain.js';
import { sanitizeCrashText } from '../public/js/crash-diagnostics.js';
import { normalizeGatewayUrl } from '../public/js/runtime-config.js';
import { normalizeTrackString, mergeCrossPlatformTracks } from '../public/js/track-matcher.js';
import { parseSimpleLrcForWeb, parseTrackFilenameMeta } from '../website/local-audio-helper.js';

// Deterministic Mulberry32 PRNG for reproducible fuzz testing
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ADVERSARIAL_SEEDS = [
  '',
  '   \r\n\t  ',
  '\u0000\u0001\u0007\u001b[31m\uFFFD',
  '[[[[[[99:99.999999]]]]]]<0,999999999>(NaN,-Infinity)',
  '[999999:99.99]x'.repeat(120),
  '{"__proto__":{"polluted":true},"constructor":{"prototype":{"x":1}}}',
  '#EXTM3U\n#EXTINF:-9999999999,A - B\njavascript:alert(1)\nfile:///etc/passwd\n',
  'AETHER1:' + 'A'.repeat(2048),
  '<script>alert(1)</script><img src=x onerror=alert(1)>',
  'C:\\Users\\Alice\\AppData\\Local\\secret?cookie=MUSIC_U=deadbeef1234567890&token=abc1234567890',
  '-9999999 dB',
  'NaN dB',
  'Infinity',
  'https://[::1]:99999/../../etc',
  '🎵🎶🔥(Live 2026) - 《中文全角》【无损】.flac',
];

function generateFuzzCorpus(count = 160, seed = 20261227) {
  const rng = mulberry32(seed);
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789[](){}<>:,.;=-+_/#@!?\\/"\'\r\n\t 中文星海🎵\u0000';
  const out = [...ADVERSARIAL_SEEDS];
  for (let i = 0; i < count; i++) {
    const len = Math.floor(rng() * 140);
    let s = '';
    for (let j = 0; j < len; j++) {
      s += alphabet[Math.floor(rng() * alphabet.length)];
    }
    out.push(s);
  }
  return out;
}

describe('parser-fuzz (v2.3.0) expanded adversarial fuzz suite across all 11 parsers', () => {
  const corpus = generateFuzzCorpus(160);

  it('fuzzes LRC, YRC, QRC, KRC & unified lyric parsers without crashes, NaN times, or prototype pollution', () => {
    for (const sample of corpus) {
      for (const fn of [parseLrc, parseYrc, parseQrc, parseKrc]) {
        const rows = fn(sample);
        assert.ok(Array.isArray(rows));
        for (const row of rows) {
          assert.ok(Number.isFinite(row.time) && row.time >= 0);
          assert.equal(typeof row.text, 'string');
        }
      }
      const unified = buildUnifiedLyrics({ lrc: sample, tlyric: sample, yrc: sample, qrc: sample, krc: sample });
      assert.ok(Array.isArray(unified));
      const webRows = parseSimpleLrcForWeb(sample);
      assert.ok(Array.isArray(webRows));
    }
    assert.equal(({}).polluted, undefined);
  });

  it('fuzzes M3U/JSON playlist importers, scene-code decoder & track matcher safely', () => {
    for (const sample of corpus) {
      const m3u = parseM3uPlaylist(sample);
      assert.ok(m3u && Array.isArray(m3u.tracks));

      try {
        const jsonPl = parsePortablePlaylistJson(sample);
        assert.ok(jsonPl && Array.isArray(jsonPl.tracks));
      } catch (err) {
        // Explicit validation Error is acceptable for invalid JSON/schema; must be Error instance
        assert.ok(err instanceof Error);
      }

      const decoded = decodeSceneCode(sample);
      assert.ok(decoded === null || typeof decoded === 'object');

      const norm = normalizeTrackString(sample);
      assert.equal(typeof norm, 'string');

      const meta = parseTrackFilenameMeta(sample);
      assert.equal(typeof meta.title, 'string');
      assert.equal(typeof meta.artist, 'string');
    }

    const merged = mergeCrossPlatformTracks(
      corpus.slice(0, 40).map((s, idx) => ({
        uid: `k:${idx}`,
        platform: idx % 2 === 0 ? 'netease' : 'qq',
        title: s,
        artist: s.slice(0, 12),
      }))
    );
    assert.ok(Array.isArray(merged));
    assert.equal(({}).polluted, undefined);
  });

  it('fuzzes ReplayGain, gateway URL sanitizer & crash PII redactor with strictly bounded finite outputs', () => {
    for (const sample of corpus) {
      const db = parseReplayGainDb(sample);
      assert.ok(db === null || (Number.isFinite(db) && db >= -30 && db <= 20));

      const peak = parseReplayGainPeak(sample);
      assert.ok(peak === null || (Number.isFinite(peak) && peak > 0 && peak <= 4));

      const rg = computeReplayGainLinear({ trackGainDb: sample, trackPeak: sample });
      assert.ok(Number.isFinite(rg.linearGain) && rg.linearGain >= 0.05 && rg.linearGain <= 4);

      const gw = normalizeGatewayUrl(sample);
      assert.equal(typeof gw, 'string');
      if (gw) {
        assert.ok(/^https?:\/\//i.test(gw));
        assert.doesNotThrow(() => new URL(gw));
      }

      const clean = sanitizeCrashText(sample);
      assert.equal(typeof clean, 'string');
      assert.doesNotMatch(clean, /MUSIC_U=deadbeef/);
    }
  });
});
