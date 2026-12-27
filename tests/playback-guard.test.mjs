import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAsyncLatestGuard, createObjectUrlTracker } from '../public/js/playback-guard.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('playback-guard (v2.9.2) stale async track-switch guard & ObjectURL leak prevention', () => {
  it('invalidates superseded async tokens strictly so rapid track switches never hijack playback', () => {
    const guard = createAsyncLatestGuard();
    const t1 = guard.begin();
    assert.equal(guard.isCurrent(t1), true);
    const t2 = guard.begin();
    assert.equal(guard.isCurrent(t1), false);
    assert.equal(guard.isCurrent(t2), true);
    guard.invalidate();
    assert.equal(guard.isCurrent(t2), false);
    assert.equal(guard.isCurrent('bad'), false);
  });

  it('tracks only blob: URLs and revokes removed local audio ObjectURLs without double-revoking', () => {
    const revoked = [];
    const tracker = createObjectUrlTracker((u) => revoked.push(u));
    tracker.track('blob:https://aether.local/track-a');
    tracker.track('blob:https://aether.local/track-b');
    tracker.track('https://cdn.example.com/not-a-blob.mp3');
    assert.equal(tracker.size(), 2);

    const n1 = tracker.syncActive(['blob:https://aether.local/track-b']);
    assert.equal(n1, 1);
    assert.deepEqual(revoked, ['blob:https://aether.local/track-a']);
    assert.equal(tracker.size(), 1);

    const n2 = tracker.revokeAll();
    assert.equal(n2, 1);
    assert.equal(tracker.size(), 0);
    assert.equal(tracker.revokeAll(), 0);
  });

  it('is wired into public/js/app.js playTrack(), cover palette extraction, and queue cleanup', () => {
    const appJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    assert.match(appJs, /createAsyncLatestGuard/);
    assert.match(appJs, /createObjectUrlTracker/);
    assert.match(appJs, /playGuard\.begin\(\)/);
    assert.match(appJs, /playGuard\.isCurrent\(playToken\)/);
    assert.match(appJs, /paletteGuard\.begin\(\)/);
    assert.match(appJs, /localBlobTracker\.track\(/);
    assert.match(appJs, /pruneUnusedLocalObjectUrls/);
  });
});
