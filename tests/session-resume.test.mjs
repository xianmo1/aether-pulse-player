import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  sanitizeTrackForSession,
  serializePlaybackSession,
  deserializePlaybackSession,
} from '../public/js/session-resume.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('session-resume (v2.9.3) zero-cloud queue & playback timestamp persistence', () => {
  it('filters transient blob: tracks, preserves online/local_lib tracks, and remaps currentIndex cleanly', () => {
    const queue = [
      { uid: 'local:1', platform: 'local', id: 'a.flac', title: 'Drop', objectUrl: 'blob:http://localhost/1' },
      { uid: 'kuwo:123', platform: 'kuwo', id: '123', title: '阿刁', artist: '赵雷', duration: 329 },
      { uid: 'qq:456', platform: 'qq', id: '456', title: '我记得', artist: '赵雷', duration: 329 },
    ];
    const snap = serializePlaybackSession({
      queue,
      currentIndex: 2,
      currentTime: 84.7,
      loopMode: 'shuffle',
      volume: 0.65,
    });
    assert.ok(snap);
    assert.equal(snap.queue.length, 2);
    assert.equal(snap.currentIndex, 1);
    assert.equal(snap.currentTime, 84);
    assert.equal(snap.loopMode, 'shuffle');
    assert.equal(snap.volume, 0.65);

    const restored = deserializePlaybackSession(JSON.stringify(snap));
    assert.ok(restored);
    assert.equal(restored.queue[1].title, '我记得');
    assert.equal(restored.currentTime, 84);
    assert.equal(restored.loopMode, 'shuffle');
  });

  it('skips saving demo-only default queues and safely rejects malformed JSON', () => {
    assert.equal(
      serializePlaybackSession({ queue: [{ platform: 'demo', id: 'supernova-pulse', title: 'Demo' }] }),
      null
    );
    assert.equal(deserializePlaybackSession('{bad json'), null);
    assert.equal(sanitizeTrackForSession({ platform: 'local', id: 'x', title: 'x' }), null);
  });

  it('is wired into public/js/app.js for silent restore on boot and debounced/pagehide save', () => {
    const appJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    assert.match(appJs, /PLAYBACK_SESSION_KEY/);
    assert.match(appJs, /serializePlaybackSession/);
    assert.match(appJs, /deserializePlaybackSession/);
    assert.match(appJs, /savePlaybackSession/);
    assert.match(appJs, /restorePlaybackSession/);
  });
});
