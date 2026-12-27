import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { I18N_DICT, t } from '../public/js/i18n.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('kinetic-perf, i18n-completeness & dynamic-site-sizes (v2.9.6)', () => {
  it('uses pre-allocated Float32Array coordinate buffers, cached horizon gradient, idle skip & mobile shadowBlur bypass', () => {
    const js = fs.readFileSync(path.join(ROOT, 'public/js/kinetic-overlay.js'), 'utf8');
    assert.match(js, /this\._orbitalX = new Float32Array\(/);
    assert.match(js, /this\._horizonX = new Float32Array\(/);
    assert.match(js, /this\._horizonGradKey/);
    assert.match(js, /this\._canvasDirty/);
    assert.match(js, /if \(!this\.mobileLight\) \{\s*ctx\.shadowBlur = 14;/);
  });

  it('maintains 100% key parity between zh-CN and en dictionaries including Queue & Lyric Studio tools', () => {
    const zhKeys = Object.keys(I18N_DICT['zh-CN']).sort();
    const enKeys = Object.keys(I18N_DICT.en).sort();
    assert.deepEqual(enKeys, zhKeys, 'zh-CN and en dictionaries must have exact key parity');
    assert.equal(t('queue.audit', 'en'), '🩺 Audit');
    assert.equal(t('queue.djSort', 'en'), '🎛 DJ Flow');
    assert.equal(t('lyric.syncStudio', 'en'), '⏱ Lyric Sync');
    assert.equal(t('lyric.pinBookmark', 'en'), '📌 Hot-Cue');
  });

  it('syncs expanded download drawer button sizes dynamically from version.json with zero stale v1.7 labels', () => {
    const html = fs.readFileSync(path.join(ROOT, 'website/index.html'), 'utf8');
    const mainJs = fs.readFileSync(path.join(ROOT, 'website/main.js'), 'utf8');
    assert.doesNotMatch(html, /v1\.7 实机渲染/, 'Stale v1.7 showcase badge should be cleaned');
    assert.match(html, /data-base-label="安装版 \(\.exe\)"/);
    assert.match(html, /data-base-label="未签名 IPA"/);
    assert.match(mainJs, /btn\.dataset\.baseLabel/);
  });
});
