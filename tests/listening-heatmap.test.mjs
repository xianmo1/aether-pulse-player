import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeListeningHeatmap, renderListeningHeatmapHtml } from '../public/js/listening-heatmap.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('listening-heatmap & hires-persist (v2.9.4) 24h heatmap, daily streak & lossless metadata preservation', () => {
  it('computes 24-hour buckets, normalized intensities, peak hour, and consecutive daily streaks', () => {
    const d1 = new Date(2026, 11, 20, 22, 15).getTime();
    const d2 = new Date(2026, 11, 21, 22, 40).getTime();
    const d3 = new Date(2026, 11, 22, 9, 10).getTime();
    const d4 = new Date(2026, 11, 25, 22, 5).getTime();
    const res = computeListeningHeatmap([
      { playedAt: d1 },
      { playedAt: d2 },
      { playedAt: d3 },
      { playedAt: d4 },
      { playedAt: 0 },
    ]);
    assert.equal(res.hours[22], 3);
    assert.equal(res.hours[9], 1);
    assert.equal(res.peakHour, 22);
    assert.equal(res.peakHourLabel, '22:00');
    assert.equal(res.intensities[22], 1);
    assert.equal(res.activeDays, 4);
    assert.equal(res.longestStreak, 3);

    const html = renderListeningHeatmapHtml(res);
    assert.match(html, /24 小时听歌节律热力图/);
    assert.match(html, /最长连续 3 天/);
  });

  it('preserves KuGou Hi-Res/SQ hashes & QQ mediaMid in sanitizeTrackForPersist and wires heatmap into app.js', () => {
    const appJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    assert.match(appJs, /computeListeningHeatmap/);
    assert.match(appJs, /renderListeningHeatmapHtml/);
    assert.match(appJs, /mediaMid:\s*track\.mediaMid/);
    assert.match(appJs, /sqHash:\s*track\.sqHash/);
    assert.match(appJs, /hiresHash:\s*track\.hiresHash/);
    assert.match(appJs, /emixsongid:\s*track\.emixsongid/);
  });
});
