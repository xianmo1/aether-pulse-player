// Zero-dependency bounded ring-buffer latency & error telemetry for Gateway /api/health (v2.9.2)

export function classifyGatewayRoute(pathname = '') {
  const p = String(pathname || '');
  if (!p.startsWith('/api/')) return null;
  if (p === '/api/health') return null;
  if (p === '/api/search') return 'search';
  if (p === '/api/lyric') return 'lyric';
  if (p === '/api/track/url') return 'track-url';
  if (p === '/api/track/match') return 'track-match';
  if (p === '/api/proxy/audio') return 'proxy-audio';
  if (p === '/api/proxy/image') return 'proxy-image';
  if (p.startsWith('/api/charts/')) return 'charts';
  if (p.startsWith('/api/playlist')) return 'playlist';
  if (p.startsWith('/api/album')) return 'album';
  return 'other';
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(1));
}

export function createRequestMetrics({ windowSize = 128 } = {}) {
  const cap = Math.max(8, Math.min(2048, Number(windowSize) || 128));
  const startedAt = Date.now();
  const buckets = new Map();

  function ensureBucket(route) {
    let b = buckets.get(route);
    if (!b) {
      b = { samples: [], cursor: 0, count: 0, errors: 0, maxMs: 0 };
      buckets.set(route, b);
    }
    return b;
  }

  return {
    record(pathname, durationMs, statusCode = 200) {
      const route = classifyGatewayRoute(pathname);
      if (!route) return;
      const b = ensureBucket(route);
      const ms = Number.isFinite(durationMs) && durationMs >= 0 ? durationMs : 0;
      if (b.samples.length < cap) {
        b.samples.push(ms);
      } else {
        b.samples[b.cursor] = ms;
        b.cursor = (b.cursor + 1) % cap;
      }
      b.count += 1;
      if (ms > b.maxMs) b.maxMs = ms;
      if (Number(statusCode) >= 500) b.errors += 1;
    },

    getSnapshot() {
      const routes = {};
      let totalRequests = 0;
      let totalErrors = 0;
      for (const [route, b] of buckets.entries()) {
        totalRequests += b.count;
        totalErrors += b.errors;
        const sorted = [...b.samples].sort((a, c) => a - c);
        const avg = sorted.length
          ? Number((sorted.reduce((acc, v) => acc + v, 0) / sorted.length).toFixed(1))
          : 0;
        routes[route] = {
          count: b.count,
          errors: b.errors,
          errorRate: b.count ? Number((b.errors / b.count).toFixed(4)) : 0,
          avgMs: avg,
          p50Ms: percentile(sorted, 50),
          p95Ms: percentile(sorted, 95),
          maxMs: Number(b.maxMs.toFixed(1)),
        };
      }
      return {
        uptimeSec: Math.max(0, Math.round((Date.now() - startedAt) / 1000)),
        windowSize: cap,
        totalRequests,
        totalErrors,
        routes,
      };
    },

    reset() {
      buckets.clear();
    },
  };
}
