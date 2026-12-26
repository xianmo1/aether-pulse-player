import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_EXPORT_BYTES } from '../public/js/visual-studio.js';
import {
  SOCIAL_EXPORT_PRESETS,
  resolveSocialExportPreset,
  buildSocialPublishCaption,
  buildSocialExportFilename,
} from '../public/js/export-presets.js';

describe('export-presets (v2.3.3) one-click Douyin / Bilibili / Xiaohongshu / Moments presets', () => {
  it('resolves all 4 social platform presets with valid dimensions, safe zones & strictly <50 MB budgets', () => {
    const ids = Object.keys(SOCIAL_EXPORT_PRESETS);
    assert.deepEqual(ids, ['douyin', 'bilibili', 'xiaohongshu', 'moments']);

    for (const id of ids) {
      const p = resolveSocialExportPreset(id);
      assert.ok(p.width >= 720 && p.height >= 720);
      assert.ok(p.estimatedBytes > 0 && p.estimatedBytes < MAX_EXPORT_BYTES, `${id} exceeded 50MB cap`);
      assert.ok(p.safeZone.topPct >= 0 && p.safeZone.bottomPct <= 30);
      assert.ok(p.hashtags.length >= 2);
    }

    const dy = resolveSocialExportPreset('douyin');
    assert.equal(dy.width, 1080);
    assert.equal(dy.height, 1920);
    const bili = resolveSocialExportPreset('bilibili');
    assert.equal(bili.width, 1920);
    assert.equal(bili.height, 1080);
  });

  it('builds ready-to-paste Douyin/Bilibili publish captions with lyric quote & platform hashtags', () => {
    const cap = buildSocialPublishCaption('douyin', {
      title: '晴天',
      artist: '周杰伦',
      quote: '从前从前有个人爱你很久',
    });
    assert.match(cap, /《晴天》— 周杰伦/);
    assert.match(cap, /从前从前有个人爱你很久/);
    assert.match(cap, /#AetherPulse/);
    assert.match(cap, /#音乐可视化/);

    const biliCap = buildSocialPublishCaption('bilibili', { title: '星海', artist: 'Aether' });
    assert.match(biliCap, /#开源音乐播放器/);
  });

  it('generates clean platform-tagged export filenames safe across Windows/macOS/Linux', () => {
    const fn = buildSocialExportFilename('bilibili', { title: 'My:Song/Name?*2026', ext: 'MP4' });
    assert.equal(fn, 'AetherPulse-Bilibili-My_Song_Name_2026.mp4');
    assert.doesNotMatch(fn, /[\\/:*?"<>|]/);
  });
});
