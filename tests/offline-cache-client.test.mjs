import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createBlobUrlLru } from '../public/js/offline-cache-client.js';

describe('offline-cache-client bounded Blob URL LRU', () => {
  it('evicts and revokes oldest Blob URL when capacity is exceeded', () => {
    let seq = 0;
    const revoked = [];
    const lru = createBlobUrlLru({
      maxEntries: 3,
      createObjectURL: () => `blob:aether-${++seq}`,
      revokeObjectURL: (u) => revoked.push(u),
    });

    const u1 = lru.getOrCreate('netease:1', { size: 100 });
    const u2 = lru.getOrCreate('netease:2', { size: 100 });
    const u3 = lru.getOrCreate('netease:3', { size: 100 });
    assert.equal(lru.size(), 3);
    assert.deepEqual(revoked, []);

    // Touch key 1 so key 2 becomes oldest
    assert.equal(lru.getOrCreate('netease:1', { size: 100 }), u1);
    const u4 = lru.getOrCreate('qq:4', { size: 100 });
    assert.equal(lru.size(), 3);
    assert.equal(u4, 'blob:aether-4');
    assert.deepEqual(revoked, [u2]);
    assert.deepEqual(lru.keys(), ['netease:3', 'netease:1', 'qq:4']);
  });

  it('supports single-entry delete and full clear with revocation counts', () => {
    let seq = 0;
    const revoked = [];
    const lru = createBlobUrlLru({
      maxEntries: 5,
      createObjectURL: () => `blob:item-${++seq}`,
      revokeObjectURL: (u) => revoked.push(u),
    });

    const a = lru.getOrCreate('kugou:a', { size: 10 });
    const b = lru.getOrCreate('kugou:b', { size: 10 });
    assert.equal(lru.delete('kugou:a'), true);
    assert.equal(lru.delete('missing'), false);
    assert.deepEqual(revoked, [a]);

    const cleared = lru.clear();
    assert.equal(cleared, 1);
    assert.equal(lru.size(), 0);
    assert.deepEqual(revoked, [a, b]);
  });
});
