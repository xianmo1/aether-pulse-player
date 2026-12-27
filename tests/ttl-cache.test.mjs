import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TtlLruCache } from '../server/ttl-cache.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('ttl-cache (v2.7.1) bounded TTL LRU cache & in-flight request coalescing', () => {
  it('expires entries after TTL and evicts least-recently-used keys strictly at maxEntries', () => {
    let clock = 1000;
    const cache = new TtlLruCache({ maxEntries: 4, defaultTtlMs: 5000, nowFn: () => clock });
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);
    cache.set('d', 4);
    assert.equal(cache.get('a'), 1); // touches 'a', making 'b' oldest
    cache.set('e', 5); // evicts 'b'
    assert.equal(cache.get('b'), undefined);
    assert.equal(cache.get('a'), 1);
    assert.equal(cache.getStats().evictions, 1);

    clock += 6000; // past TTL
    assert.equal(cache.get('a'), undefined);
  });

  it('coalesces concurrent identical in-flight promises and skips caching rejected/empty payloads', async () => {
    let calls = 0;
    const cache = new TtlLruCache({ maxEntries: 16, defaultTtlMs: 30_000 });
    const slowFetch = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return { tracks: [{ id: '1' }] };
    };

    const [r1, r2, r3] = await Promise.all([
      cache.getOrCompute('search:jay', slowFetch, { shouldCache: (v) => v.tracks.length > 0 }),
      cache.getOrCompute('search:jay', slowFetch, { shouldCache: (v) => v.tracks.length > 0 }),
      cache.getOrCompute('search:jay', slowFetch, { shouldCache: (v) => v.tracks.length > 0 }),
    ]);
    assert.equal(calls, 1, '3 concurrent identical lookups must fan out to exactly 1 upstream call');
    assert.equal(r1.cacheStatus, 'miss');
    assert.equal(r2.cacheStatus, 'coalesced');
    assert.equal(r3.cacheStatus, 'coalesced');

    const r4 = await cache.getOrCompute('search:jay', slowFetch);
    assert.equal(r4.cacheStatus, 'hit');
    assert.equal(calls, 1);

    // Empty result must not pollute cache
    let emptyCalls = 0;
    await cache.getOrCompute('search:empty', async () => ({ tracks: [], c: ++emptyCalls }), {
      shouldCache: (v) => v.tracks.length > 0,
    });
    await cache.getOrCompute('search:empty', async () => ({ tracks: [], c: ++emptyCalls }), {
      shouldCache: (v) => v.tracks.length > 0,
    });
    assert.equal(emptyCalls, 2);
  });

  it('is wired into server/index.mjs (/api/search, /api/lyric, and /api/health telemetry)', () => {
    const srv = fs.readFileSync(path.join(ROOT, 'server/index.mjs'), 'utf8');
    assert.match(srv, /import\s*\{\s*TtlLruCache\s*\}\s*from\s*'\.\/ttl-cache\.mjs'/);
    assert.match(srv, /searchCache\.getOrCompute/);
    assert.match(srv, /lyricCache\.getOrCompute/);
  });
});
