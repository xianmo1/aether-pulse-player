// Zero-cloud 24-Hour Listening Activity Heatmap & Daily Streak Calculator (v2.9.4)
// Computed 100% locally from playback history timestamps — zero telemetry or cloud uploads.

function toLocalDayKey(ts) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function dayKeyToEpochDays(key) {
  const [y, m, d] = key.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function computeListeningHeatmap(history = []) {
  const hours = new Array(24).fill(0);
  const weekdays = new Array(7).fill(0); // 0=Sun..6=Sat
  const daySet = new Set();

  for (const item of Array.isArray(history) ? history : []) {
    const ts = Number(item?.playedAt || 0);
    if (!Number.isFinite(ts) || ts <= 0) continue;
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) continue;
    hours[d.getHours()] += 1;
    weekdays[d.getDay()] += 1;
    daySet.add(toLocalDayKey(ts));
  }

  const maxHourCount = Math.max(0, ...hours);
  let peakHour = 0;
  for (let h = 0; h < 24; h++) {
    if (hours[h] > hours[peakHour]) peakHour = h;
  }

  // Compute longest consecutive day streak from sorted unique day keys
  const sortedDays = Array.from(daySet).map(dayKeyToEpochDays).sort((a, b) => a - b);
  let longestStreak = 0;
  let curRun = 0;
  for (let i = 0; i < sortedDays.length; i++) {
    if (i === 0 || sortedDays[i] === sortedDays[i - 1] + 1) {
      curRun += 1;
    } else {
      curRun = 1;
    }
    if (curRun > longestStreak) longestStreak = curRun;
  }

  const intensities = hours.map((c) => (maxHourCount > 0 ? Number((c / maxHourCount).toFixed(3)) : 0));

  return {
    hours,
    intensities,
    weekdays,
    maxHourCount,
    peakHour: maxHourCount > 0 ? peakHour : -1,
    peakHourLabel: maxHourCount > 0 ? `${String(peakHour).padStart(2, '0')}:00` : '--',
    activeDays: daySet.size,
    longestStreak,
  };
}

export function renderListeningHeatmapHtml(heatmap) {
  const data = heatmap || computeListeningHeatmap([]);
  const bars = data.hours
    .map((count, h) => {
      const intensity = data.intensities[h] || 0;
      const pct = Math.max(10, Math.round(intensity * 100));
      const alpha = (0.18 + intensity * 0.78).toFixed(2);
      const label = `${String(h).padStart(2, '0')}:00 · ${count} 首`;
      return `<div title="${label}" style="flex:1;height:42px;display:flex;align-items:flex-end;">
        <span style="display:block;width:100%;height:${pct}%;border-radius:4px 4px 2px 2px;background:linear-gradient(180deg, rgba(82,219,255,${alpha}), rgba(154,115,255,${alpha}));"></span>
      </div>`;
    })
    .join('');
  return `
    <div class="glass-panel" style="padding:10px 12px;border-radius:14px;margin-bottom:12px;">
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;margin-bottom:8px;opacity:0.86;">
        <span>24 小时听歌节律热力图（纯本机历史）</span>
        <span>活跃 ${data.activeDays} 天 · 最长连续 ${data.longestStreak} 天 · 峰值 ${data.peakHourLabel}</span>
      </div>
      <div style="display:flex;gap:3px;align-items:flex-end;">${bars}</div>
      <div style="display:flex;justify-content:space-between;font-size:10px;opacity:0.55;margin-top:4px;">
        <span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>23:00</span>
      </div>
    </div>
  `;
}
