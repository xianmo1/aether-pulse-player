import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ABLoopController, LyricOffsetManager } from '../public/js/playback-tools.js';
import { moveQueueItem, smartShuffleQueue } from '../public/js/queue-ops.js';
import { QueueUndoStack, formatTracklistMarkdown } from '../public/js/queue-history.js';
import { sortQueueByDjFlow } from '../public/js/dj-flow.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('v2.9.35 (400+ Automated Tests Milestone!) A-B range, offset LRU, primary-artist shuffle & iOS/Android mobile hardening', () => {
  it('supports explicit A-B setRange() normalization and short-clip clamping without breaking toggle() contract', () => {
    const ab = new ABLoopController();
    const res = ab.setRange(60, 30, 200);
    assert.equal(res.state, 'AB');
    assert.equal(res.pointA, 30);
    assert.equal(res.pointB, 60);

    // Short 1.2s audio clip must clamp pointB inside duration so checkSeekTarget can fire
    const shortAb = new ABLoopController();
    shortAb.toggle(0.2, 1.2);
    const sRes = shortAb.toggle(0.9, 1.2);
    assert.ok(sRes.pointB <= 1.1 && sRes.pointB > sRes.pointA);
  });

  it('caps LyricOffsetManager on loadFromObject and refreshes LRU recency on adjust()', () => {
    const mgr = new LyricOffsetManager({ maxTracks: 3 });
    mgr.loadFromObject({ t1: 0.5, t2: 0.5, t3: 0.5, t4: 0.5, t5: 0.5 });
    assert.equal(mgr.offsets.size, 3);
    // Refresh t1 so t2 becomes oldest and gets evicted when t6 is added
    mgr.adjust('t1', 0.25);
    mgr.adjust('t6', 0.5);
    assert.equal(mgr.get('t1'), 0.75, 'recently adjusted track must not be evicted');
    assert.equal(mgr.get('t2'), 0, 'oldest untouched track should be evicted');
  });

  it('rejects NaN indices in moveQueueItem and spreads duet collaborations by primary artist in smartShuffleQueue', () => {
    const q = [{ uid: '1', artist: 'A' }, { uid: '2', artist: 'B' }];
    const unchanged = moveQueueItem(q, 0, NaN, 1);
    assert.deepEqual(unchanged.queue.map((x) => x.uid), ['1', '2']);

    const duets = [
      { uid: '1', artist: '周杰伦' },
      { uid: '2', artist: '周杰伦 / 费玉清' },
      { uid: '3', artist: '周杰伦 / 梁心颐' },
      { uid: '4', artist: '林俊杰' },
      { uid: '5', artist: '陈奕迅' },
    ];
    const shuffled = smartShuffleQueue(duets, 0, () => 0.1);
    assert.equal(shuffled.queue[0].uid, '1');
    // Track 1 must NOT be another 周杰伦 duet since 林俊杰 / 陈奕迅 are available!
    assert.equal(shuffled.queue[1].artist.startsWith('周杰伦'), false);

    // Clamps out-of-bounds currentIndex on <=2 track queues
    const tiny = smartShuffleQueue([{ uid: '1', artist: 'A' }], 9);
    assert.equal(tiny.currentIndex, 0);
  });

  it('clamps QueueUndoStack & sortQueueByDjFlow indices safely and sanitizes Markdown headings/backticks', () => {
    const stack = new QueueUndoStack();
    stack.push([{ uid: '1', title: 'A' }], 99);
    assert.equal(stack.undo().currentIndex, 0);

    const md = formatTracklistMarkdown(
      [{ title: 'Song `One`', artist: 'Artist', platform: 'qq;rm', duration: 120 }],
      { title: 'My List\n# Injected' }
    );
    assert.equal(md.includes('\n# Injected'), false);
    assert.match(md, /`qqrm`/);

    const shortFlow = sortQueueByDjFlow([{ uid: '1', title: 'Only' }], NaN, 'unknown_mode');
    assert.equal(shortFlow.currentIndex, 0);
    assert.equal(shortFlow.mode, 'arc');
  });

  it('hardens iOS cold-start WKScriptMessageHandler bridge, mobile gateway timeout, Android v31 dark NoActionBar & mobile toast/popover layout', () => {
    const directSrc = fs.readFileSync(path.join(ROOT, 'public/js/mobile-direct-engine.js'), 'utf8');
    assert.match(directSrc, /window\.webkit\?\.messageHandlers\?\.aetherIOS[\s\S]{0,1200}window\.__AetherIOSHttp\s*=/);
    const appSrc = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    assert.match(appSrc, /useMobileTimeout[\s\S]{0,250}4500/);
    const v31Style = fs.readFileSync(path.join(ROOT, 'android/app/src/main/res/values-v31/styles.xml'), 'utf8');
    assert.match(v31Style, /Theme\.AppCompat\.NoActionBar/);
    assert.match(v31Style, /windowSplashScreenBackground/);
    const cssSrc = fs.readFileSync(path.join(ROOT, 'public/styles.css'), 'utf8');
    assert.match(cssSrc, /@media \(max-width: 940px\)[\s\S]{0,3600}\.toast\s*\{[\s\S]{0,120}top:\s*auto;/);
    assert.match(cssSrc, /\.quality-wrap\s*\{\s*position:\s*static;\s*\}/);
  });
});
