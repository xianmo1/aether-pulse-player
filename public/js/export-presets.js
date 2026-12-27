// One-Click Social Platform Lyric Video Export Presets (Douyin / Bilibili / Xiaohongshu / Moments) (v2.3.3)
import { computeVideoBudget, resolveVideoDimensions, sanitizeExportFilename } from './visual-studio.js';

export const SOCIAL_EXPORT_PRESETS = Object.freeze({
  douyin: Object.freeze({
    id: 'douyin',
    platformTag: 'Douyin',
    label: '🎵 抖音 9:16 竖屏',
    aspect: '9:16',
    resolution: '1080p',
    durationSec: 15,
    template: 'liquid',
    watermark: true,
    safeZone: Object.freeze({ topPct: 12, bottomPct: 22, rightPct: 14, leftPct: 6 }),
    hashtags: Object.freeze(['#AetherPulse', '#星云律动', '#粒子特效', '#音乐可视化', '#歌词分享']),
  }),
  bilibili: Object.freeze({
    id: 'bilibili',
    platformTag: 'Bilibili',
    label: '📺 B站 16:9 宽屏',
    aspect: '16:9',
    resolution: '1080p',
    durationSec: 30,
    template: 'cinema',
    watermark: true,
    safeZone: Object.freeze({ topPct: 8, bottomPct: 14, rightPct: 6, leftPct: 6 }),
    hashtags: Object.freeze(['#AetherPulse', '#开源音乐播放器', '#WebGL2粒子', '#歌词MV', '#桌面美学']),
  }),
  xiaohongshu: Object.freeze({
    id: 'xiaohongshu',
    platformTag: 'Xiaohongshu',
    label: '📕 小红书 9:16 黑胶',
    aspect: '9:16',
    resolution: '1080p',
    durationSec: 20,
    template: 'vinyl',
    watermark: true,
    safeZone: Object.freeze({ topPct: 10, bottomPct: 20, rightPct: 10, leftPct: 6 }),
    hashtags: Object.freeze(['#AetherPulse', '#宝藏软件', '#液态玻璃', '#氛围感音乐', '#音乐可视化']),
  }),
  moments: Object.freeze({
    id: 'moments',
    platformTag: 'Moments',
    label: '💬 朋友圈 1:1 方形',
    aspect: '1:1',
    resolution: '720p',
    durationSec: 15,
    template: 'liquid',
    watermark: false,
    safeZone: Object.freeze({ topPct: 6, bottomPct: 8, rightPct: 6, leftPct: 6 }),
    hashtags: Object.freeze(['#今日循环', '#星云律动']),
  }),
});

export function resolveSocialExportPreset(id = 'douyin') {
  const spec = SOCIAL_EXPORT_PRESETS[id] || SOCIAL_EXPORT_PRESETS.douyin;
  const dims = resolveVideoDimensions(spec.aspect, spec.resolution);
  const budget = computeVideoBudget(spec.durationSec, Math.min(dims.width, dims.height));
  return {
    ...spec,
    width: dims.width,
    height: dims.height,
    estimatedBytes: budget.estimatedBytes,
    videoBitsPerSecond: budget.videoBitsPerSecond,
  };
}

export function buildSocialPublishCaption(
  presetId = 'douyin',
  { title = '星海脉动', artist = 'Aether Pulse', quote = '' } = {}
) {
  const spec = SOCIAL_EXPORT_PRESETS[presetId] || SOCIAL_EXPORT_PRESETS.douyin;
  const cleanTitle = String(title || '星海脉动').trim();
  const cleanArtist = String(artist || '').trim();
  const cleanQuote = String(quote || '').replace(/\s+/g, ' ').trim().slice(0, 64);
  const headline = cleanArtist ? `🎧《${cleanTitle}》— ${cleanArtist}` : `🎧《${cleanTitle}》`;
  const lines = [headline];
  if (cleanQuote) lines.push(`「${cleanQuote}」`);
  lines.push('89,000+ WebGL2 实时星芒粒子 × Apple 液态玻璃浮动歌词，由开源播放器 Aether Pulse 一键导出 ✨');
  lines.push(spec.hashtags.join(' '));
  return lines.join('\n');
}

export function buildSocialExportFilename(presetId = 'douyin', { title = 'track', ext = 'mp4' } = {}) {
  const spec = SOCIAL_EXPORT_PRESETS[presetId] || SOCIAL_EXPORT_PRESETS.douyin;
  const safeExt = String(ext || 'mp4').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'mp4';
  return `AetherPulse-${spec.platformTag}-${sanitizeExportFilename(title)}.${safeExt}`;
}
