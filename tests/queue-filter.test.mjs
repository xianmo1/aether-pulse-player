import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseQueueFilterQuery, filterQueueTracks } from '../public/js/queue-filter.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('queue-filter (v2.6.1) smart queue multi-syntax instant search', () => {
  const sampleQueue = [
    { uid: 'qq:1', title: '晴天', artist: '周杰伦', album: '叶惠美', platform: 'qq', duration: 269 },
    { uid: 'netease:2', title: '晴天 (Live)', artist: '周杰伦', album: '演唱会', platform: 'netease', duration: 310 },
    { uid: 'local:3', title: 'Starlight Drift', artist: 'Aether Studio', album: 'Nebula', platform: 'local', duration: 195 },
    { uid: 'kuwo:4', title: '阿刁', artist: '赵雷', album: '无法长大', platform: 'kuwo', duration: 244 },
  ];

  it('parses platform aliases, duration bounds, inclusions, and exclusions accurately', () => {
    const q = parseQueueFilterQuery('周杰伦 pf:ncm >4m -dj');
    assert.equal(q.active, true);
    assert.deepEqual(q.platforms, ['netease']);
    assert.deepEqual(q.includes, ['周杰伦']);
    assert.deepEqual(q.excludes, ['dj']);
    assert.equal(q.minSec, 240);
    assert.equal(q.maxSec, null);
    assert.equal(parseQueueFilterQuery('   ').active, false);
  });

  it('filters tracks non-destructively across free-text, platform groups, exclusions, and durations', () => {
    const res1 = filterQueueTracks(sampleQueue, '周杰伦 -live');
    assert.equal(res1.matched, 1);
    assert.equal(res1.tracks[0].uid, 'qq:1');

    const res2 = filterQueueTracks(sampleQueue, 'pf:free');
    assert.equal(res2.matched, 1);
    assert.equal(res2.tracks[0].uid, 'kuwo:4');

    const res3 = filterQueueTracks(sampleQueue, '<4m');
    assert.equal(res3.matched, 1);
    assert.equal(res3.tracks[0].uid, 'local:3');
    assert.equal(res3.totalDurationSec, 195);

    // Empty query returns full queue untouched
    const all = filterQueueTracks(sampleQueue, '');
    assert.equal(all.active, false);
    assert.equal(all.matched, 4);
  });

  it('is wired into public/index.html #queueSearchInput and public/js/app.js', () => {
    const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const appJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    assert.match(html, /id="queueSearchInput"/);
    assert.match(html, /id="queueFilterMeta"/);
    assert.match(appJs, /filterQueueTracks/);
  });
});
