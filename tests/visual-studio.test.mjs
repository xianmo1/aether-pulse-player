import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  RELEASE_QR_URL,
  MAX_EXPORT_BYTES,
  VIDEO_ASPECTS,
  VIDEO_TEMPLATES,
  SHARE_CARD_THEMES,
  resolveVideoDimensions,
  pickBestRecorderMime,
  computeVideoBudget,
  selectShareQuoteLines,
  sanitizeExportFilename,
} from '../public/js/visual-studio.js';

describe('visual-studio 9:16 video budget, codec selection & share card helpers', () => {
  it('prefers H.264 MP4 when supported and falls back cleanly to WebM', () => {
    const mp4Pick = pickBestRecorderMime((m) => m.includes('avc1'));
    assert.equal(mp4Pick.ext, 'mp4');
    assert.match(mp4Pick.mimeType, /^video\/mp4/);

    const webmPick = pickBestRecorderMime((m) => m.includes('vp9'));
    assert.equal(webmPick.ext, 'webm');
    assert.equal(webmPick.mimeType, 'video/webm;codecs=vp9,opus');

    const emptyPick = pickBestRecorderMime(() => false);
    assert.equal(emptyPick.ext, 'webm');
    assert.equal(emptyPick.mimeType, '');
  });

  it('keeps estimated 15s/20s/30s video size strictly under 50 MB for both 720p and 1080p', () => {
    for (const width of [720, 1080]) {
      for (const dur of [15, 20, 30]) {
        const budget = computeVideoBudget(dur, width);
        assert.equal(budget.durationSec, dur);
        assert.ok(budget.videoBitsPerSecond >= 1_200_000, 'bitrate stays crisp');
        assert.ok(
          budget.estimatedBytes < MAX_EXPORT_BYTES,
          `expected ${budget.estimatedBytes} < ${MAX_EXPORT_BYTES} for ${width}p ${dur}s`
        );
      }
    }
    // Clamps out-of-range duration safely to [5, 30]
    assert.equal(computeVideoBudget(120, 1080).durationSec, 30);
    assert.equal(computeVideoBudget(1, 720).durationSec, 5);
  });

  it('selects clean lyric quote lines from activeIndex and sanitizes export filenames', () => {
    const lines = [
      { time: 0, text: '第一句歌词' },
      { time: 5, text: '   ' },
      { time: 10, text: '星光落进液态玻璃' },
      { time: 15, text: '鼓点点亮整片星海' },
      { time: 20, text: '此刻被永久定格' },
    ];
    assert.deepEqual(selectShareQuoteLines(lines, 1, 3), [
      '星光落进液态玻璃',
      '鼓点点亮整片星海',
      '此刻被永久定格',
    ]);
    assert.deepEqual(selectShareQuoteLines([], 0, 3), []);

    assert.equal(sanitizeExportFilename('赵雷 / 阿刁:Live?*"<>|'), '赵雷 _ 阿刁_Live_');
    assert.equal(sanitizeExportFilename('   '), 'track');
  });

  it('uses an official GitHub Releases QR URL compact enough for QR version <= 6', () => {
    assert.match(RELEASE_QR_URL, /^https:\/\/github\.com\/xianmo1\/aether-pulse-player\/releases\/latest$/);
    const utf8Len = new TextEncoder().encode(RELEASE_QR_URL).length;
    assert.ok(utf8Len + 3 <= 80, `QR payload (${utf8Len}B) fits comfortably in QR Version 4`);
  });

  it('resolves multi-aspect video dimensions (9:16, 1:1, 16:9) & exposes templates/themes (v1.8.0)', () => {
    assert.deepEqual(resolveVideoDimensions('9:16', '720p'), { aspect: '9:16', width: 720, height: 1280 });
    assert.deepEqual(resolveVideoDimensions('9:16', '1080p'), { aspect: '9:16', width: 1080, height: 1920 });
    assert.deepEqual(resolveVideoDimensions('1:1', '1080p'), { aspect: '1:1', width: 1080, height: 1080 });
    assert.deepEqual(resolveVideoDimensions('16:9', '1080p'), { aspect: '16:9', width: 1920, height: 1080 });
    assert.deepEqual(resolveVideoDimensions('invalid', '720p'), { aspect: '9:16', width: 720, height: 1280 });

    assert.ok(Object.keys(VIDEO_ASPECTS).length === 3);
    assert.ok(VIDEO_TEMPLATES.liquid && VIDEO_TEMPLATES.vinyl && VIDEO_TEMPLATES.cinema);
    assert.ok(SHARE_CARD_THEMES.liquid && SHARE_CARD_THEMES.vinyl && SHARE_CARD_THEMES.letter);
  });
});
