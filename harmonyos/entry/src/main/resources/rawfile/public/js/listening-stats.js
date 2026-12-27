// Aether Pulse (v1.9.3) — Pure On-Device Listening Insights & Keyboard Shortcut Cheatsheet
// Strictly computed from local play history & favorites with zero external telemetry.

export const KEYBOARD_SHORTCUTS = [
  { key: 'Space', label: '播放 / 暂停' },
  { key: '1 – 8', label: '切换 8 大基础 3D 粒子星云' },
  { key: '9', label: '封面点阵重构（3D 真彩浮雕点云）' },
  { key: '0', label: '3D 声波地形山脉（64×32 滚动频谱）' },
  { key: 'Q', label: '4D 量子魔方（超立方体立体投影）' },
  { key: 'J', label: '深海星母（发光水母伞盖与流光触须）' },
  { key: 'L', label: '星海莲台（三层底鼓绽放玻璃莲瓣）' },
  { key: 'X', label: '混沌蝶影（洛伦兹吸引子 GPU 蝴蝶双翼）' },
  { key: 'K', label: '莫比乌斯环（(3,5) 编织三维流光结丝带）' },
  { key: 'G', label: '星环土星（卡西尼环缝双星环与伴星卫）' },
  { key: 'A', label: '极光幕布（三重磁力线频谱极光丝幕）' },
  { key: 'H', label: '星沙漏斗（双曲面晶莹沙漏与倾泻星沙流）' },
  { key: 'E', label: '星弦竖琴（24 根实时频谱驻波振动竖琴弦）' },
  { key: 'O', label: '星象浑天仪（四重嵌套三维星刻环与太阳核心）' },
  { key: 'Y', label: '琉璃生命树（六脉分枝流光冠盖与星火流萤）' },
  { key: 'R', label: '琉璃珊瑚海（七扇荧光海扇珊瑚与浮游星泡）' },
  { key: 'V', label: '量子磁通环（螺旋托卡马克超导磁环与极向喷流）' },
  { key: 'F', label: '琉璃光瀑（八道抛物线液态光瀑与激波涟漪）' },
  { key: 'M', label: '九曜星曼陀罗（九瓣圣莲几何核与十八重彩窗光环）' },
  { key: 'Ctrl/⌘ + K', label: '打开液态玻璃快速命令面板（直达 25 宇宙与全栈工坊）' },
  { key: 'W / Esc', label: '进入 / 退出一键全屏壁纸模式' },
  { key: 'C', label: '壁纸模式下切换 Apple 锁屏时钟' },
  { key: 'Z', label: '沉浸纯净模式（隐藏四周面板）' },
  { key: 'I', label: '开启 / 隐藏实时 GPU 性能与 BPM 遥测 HUD' },
  { key: 'T', label: '手动节拍点测 BPM + 联动星芒爆发' },
  { key: '[  /  ]', label: '逐曲歌词时间轴提前 / 延后 0.25 秒' },
  { key: '← / →', label: '快退 / 快进 5 秒' },
  { key: '?', label: '打开本快捷键与本机听歌报告浮窗' },
];

const PLACEHOLDER_ARTISTS = new Set([
  'aether pulse studio',
  '未知歌手',
  '未知艺术家',
  '本地歌手',
  'unknown',
  'unknown artist',
  'various artists',
]);

export function computeLocalListeningInsights({ history = [], favorites = [], customPlaylists = [] } = {}) {
  const validHistory = (Array.isArray(history) ? history : []).filter((t) => t && t.title);
  const validFavs = (Array.isArray(favorites) ? favorites : []).filter((t) => t && t.title);
  const validPls = Array.isArray(customPlaylists) ? customPlaylists : [];

  let totalPlays = 0;
  let totalMinutes = 0;
  const artistCounts = new Map();
  const artistDisplayNames = new Map();
  const platformCounts = new Map();
  const hourBuckets = new Array(24).fill(0);

  const addArtistScore = (rawArtist, weight) => {
    const artist = String(rawArtist || '').trim();
    if (!artist) return;
    const key = artist.toLowerCase();
    if (PLACEHOLDER_ARTISTS.has(key)) return;
    if (!artistDisplayNames.has(key)) artistDisplayNames.set(key, artist);
    artistCounts.set(key, (artistCounts.get(key) || 0) + weight);
  };

  for (const h of validHistory) {
    const plays = Math.max(1, Number(h.playCount) || 1);
    totalPlays += plays;
    const durSec = Math.max(60, Math.min(1800, Number(h.duration) || 210));
    totalMinutes += (durSec * plays) / 60;

    addArtistScore(h.artist, plays);
    const pf = String(h.platform || 'local');
    platformCounts.set(pf, (platformCounts.get(pf) || 0) + plays);

    const ts = Number(h.playedAt || h.updatedAt || 0);
    if (ts > 0) {
      const hr = new Date(ts).getHours();
      if (hr >= 0 && hr < 24) hourBuckets[hr] += plays;
    }
  }

  for (const f of validFavs) {
    addArtistScore(f.artist, 2);
  }

  const topArtists = [...artistCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([key, score]) => ({ name: artistDisplayNames.get(key) || key, score }));

  let peakHour = -1;
  let peakVal = 0;
  for (let h = 0; h < 24; h++) {
    if (hourBuckets[h] > peakVal) {
      peakVal = hourBuckets[h];
      peakHour = h;
    }
  }

  const peakPeriod =
    peakHour < 0
      ? '刚刚启程'
      : peakHour >= 22 || peakHour < 5
        ? '深夜星河党'
        : peakHour < 11
          ? '清晨微光党'
          : peakHour < 17
            ? '午后律动党'
            : '黄昏沉浸党';

  return {
    uniqueTracks: validHistory.length,
    totalPlays,
    estimatedMinutes: Math.round(totalMinutes),
    favoriteCount: validFavs.length,
    playlistCount: validPls.length,
    topArtists,
    peakHour,
    peakPeriod,
    platforms: Object.fromEntries(platformCounts.entries()),
  };
}
