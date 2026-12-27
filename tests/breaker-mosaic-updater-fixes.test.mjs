import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { ProviderCircuitBreaker } from '../server/circuit-breaker.mjs';
import { selectMosaicCoverUrls } from '../public/js/mosaic-cover.js';
import { parseSha256Sums, readStreamWithIdleTimeout } from '../server/updater-core.mjs';
import { parseTrackFilenameMeta } from '../website/local-audio-helper.js';

describe('v2.9.45 circuit-breaker storm/clock guard, mosaic-cover proxy/XSS fix & updater/local-audio hardening', () => {
  it('circuit-breaker does not escalate backoff on concurrent post-open failures and re-anchors on backward clock jumps', async () => {
    let clock = 100_000;
    const cb = new ProviderCircuitBreaker({
      failureThreshold: 2,
      baseCooldownMs: 30_000,
      maxCooldownMs: 300_000,
      nowFn: () => clock,
    });

    // 5 concurrent requests start while CLOSED and all fail together
    const p1 = cb.execute('kuwo', async () => {
      throw new Error('timeout-1');
    });
    const p2 = cb.execute('kuwo', async () => {
      throw new Error('timeout-2');
    });
    const p3 = cb.execute('kuwo', async () => {
      throw new Error('timeout-3');
    });
    const p4 = cb.execute('kuwo', async () => {
      throw new Error('timeout-4');
    });
    const p5 = cb.execute('kuwo', async () => {
      throw new Error('timeout-5');
    });
    await Promise.allSettled([p1, p2, p3, p4, p5]);

    const snap = cb.getSnapshot().kuwo;
    assert.equal(snap.state, 'OPEN');
    // Cooldown must remain 30s (tripCount === 1), NOT escalate to 60s/120s/240s from same burst!
    assert.equal(snap.cooldownRemainSec, 30);

    // Backward NTP clock jump (clock jumps back 1 hour) must NOT lock provider for 3630s
    clock -= 3600_000;
    assert.equal(cb.canRequest('kuwo'), false);
    assert.ok(cb.getSnapshot().kuwo.cooldownRemainSec <= 30);
    clock += 30_000;
    assert.equal(cb.canRequest('kuwo'), true);
  });

  it('mosaic-cover preserves distinct /api/cover?url=... & /api/local/cover?id=... covers and blocks unsafe URL schemes', () => {
    const tracks = [
      { cover: 'javascript:alert(1)' },
      { cover: 'data:text/html,<script>alert(1)</script>' },
      { cover: '//evil.example/x.png' },
      { cover: '/api/cover?url=https%3A%2F%2Fcdn.test%2Falbum1.jpg%3Fparam%3D200' },
      { cover: '/api/cover?url=http%3A%2F%2Fcdn.test%2Falbum1.jpg%3Fparam%3D500' }, // same underlying album1 -> deduped
      { cover: '/api/cover?url=https%3A%2F%2Fcdn.test%2Falbum2.jpg' },
      { cover: '/api/local/cover?id=track-10' },
      { cover: '/api/local/cover?id=track-11' },
    ];
    const picked = selectMosaicCoverUrls(tracks, '', 4);
    assert.equal(picked.length, 4, 'must keep 4 distinct proxied/local covers instead of collapsing to /api/cover');
    assert.ok(picked[0].includes('album1.jpg'));
    assert.ok(picked[1].includes('album2.jpg'));
    assert.ok(picked[2].includes('track-10'));
    assert.ok(picked[3].includes('track-11'));
  });

  it('updater-core handles Windows backslash SHA256SUMS, avoids unhandledRejection on late abort, and web local-audio parses en/em dashes', async () => {
    const hash = 'a'.repeat(64);
    const sums = parseSha256Sums(`${hash}  dist\\Aether-Pulse-Setup-2.9.45.exe\n`);
    assert.equal(sums['Aether-Pulse-Setup-2.9.45.exe'], hash);

    // Late rejection after timeout wins Promise.race must NOT trigger unhandledRejection
    let unhandled = 0;
    const onUnhandled = () => {
      unhandled += 1;
    };
    process.on('unhandledRejection', onUnhandled);
    try {
      let rejectPendingRead = null;
      const reader = {
        read() {
          return new Promise((_, rej) => {
            rejectPendingRead = rej;
          });
        },
        async cancel() {
          setTimeout(() => rejectPendingRead?.(new Error('late AbortError after race')), 5);
        },
      };
      await assert.rejects(() => readStreamWithIdleTimeout(reader, { idleTimeoutMs: 50 }), /停滞超时/);
      await new Promise((r) => setTimeout(r, 30));
      assert.equal(unhandled, 0, 'late rejection on cancelled reader.read() must not emit unhandledRejection');
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }

    assert.deepEqual(parseTrackFilenameMeta('周杰伦 – 晴天.flac'), { artist: '周杰伦', title: '晴天' });
    assert.deepEqual(parseTrackFilenameMeta('林俊杰 — 修炼爱情.mp3'), { artist: '林俊杰', title: '修炼爱情' });
    assert.deepEqual(parseTrackFilenameMeta('Jay-Z - Empire State.mp3'), { artist: 'Jay-Z', title: 'Empire State' });
  });
});
