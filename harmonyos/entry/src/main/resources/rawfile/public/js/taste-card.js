// Zero-Cloud Local Listening Wrapped & Music Persona Card Generator (v2.5.3)
// Computes listener archetype, diversity score, platform spread & copyable summary purely on-device.

export const PERSONA_ARCHETYPES = Object.freeze({
  nocturnal_voyager: Object.freeze({
    id: 'nocturnal_voyager',
    title: '🌙 深夜星海漫游者',
    badge: 'NOCTURNAL VOYAGER',
    tagline: '在万籁俱寂的星夜里，用 89K+ 星芒陪自己安放情绪。',
  }),
  repeat_devotee: Object.freeze({
    id: 'repeat_devotee',
    title: '🔁 单曲循环收藏家',
    badge: 'REPEAT DEVOTEE',
    tagline: '遇到命定旋律便反复重温，把每一句歌词听进骨子里。',
  }),
  cross_hunter: Object.freeze({
    id: 'cross_hunter',
    title: '🌌 全能跨平台猎手',
    badge: 'OMNI EXPLORER',
    tagline: '穿梭网易云、QQ、酷狗与本地无损曲库，从不放过一首好歌。',
  }),
  melody_curator: Object.freeze({
    id: 'melody_curator',
    title: '✨ 液态玻璃策展人',
    badge: 'SONIC CURATOR',
    tagline: '用精心编排的歌单与色彩宇宙，把日常过成电影原声带。',
  }),
});

export function buildListeningPersona({
  history = [],
  favorites = [],
  customPlaylists = [],
  peakPeriod = '',
} = {}) {
  const hist = Array.isArray(history) ? history : [];
  const favs = Array.isArray(favorites) ? favorites : [];
  const cpls = Array.isArray(customPlaylists) ? customPlaylists : [];

  let totalPlays = 0;
  let maxSingleRepeat = 0;
  const artists = new Set();
  const platforms = new Set();

  const IGNORE_ARTISTS = new Set(['', '未知歌手', '本地歌手', 'unknown', 'unknown artist']);
  const recordArtist = (raw) => {
    if (!raw) return;
    const norm = String(raw).split(/[/,&、，]+/)[0].trim().toLowerCase();
    if (!IGNORE_ARTISTS.has(norm)) artists.add(norm);
  };

  for (const t of hist) {
    if (!t) continue;
    const c = Math.max(1, Number(t.playCount || 1));
    totalPlays += c;
    if (c > maxSingleRepeat) maxSingleRepeat = c;
    recordArtist(t.artist);
    if (t.platform && t.platform !== 'demo') platforms.add(String(t.platform));
  }
  for (const t of favs) {
    if (!t) continue;
    recordArtist(t.artist);
    if (t.platform && t.platform !== 'demo') platforms.add(String(t.platform));
  }

  let archetype = PERSONA_ARCHETYPES.melody_curator;
  if (/深夜|凌晨|夜间/i.test(String(peakPeriod || ''))) {
    archetype = PERSONA_ARCHETYPES.nocturnal_voyager;
  } else if (maxSingleRepeat >= 8) {
    archetype = PERSONA_ARCHETYPES.repeat_devotee;
  } else if (platforms.size >= 3) {
    archetype = PERSONA_ARCHETYPES.cross_hunter;
  } else if (cpls.length >= 2 || favs.length >= 10) {
    archetype = PERSONA_ARCHETYPES.melody_curator;
  }

  const diversityScore = Math.min(100, Math.round(artists.size * 6 + platforms.size * 12 + Math.min(20, cpls.length * 5)));

  return {
    archetype,
    totalPlays,
    uniqueArtists: artists.size,
    platformCount: platforms.size,
    playlistCount: cpls.length,
    favoriteCount: favs.length,
    diversityScore,
  };
}

export function formatPersonaShareText(persona, { topArtist = '' } = {}) {
  const p = persona || buildListeningPersona();
  const lines = [
    `✦ 我的 Aether Pulse 星云听歌人格：${p.archetype.title} (${p.archetype.badge})`,
    `「${p.archetype.tagline}」`,
    `🎧 累计聆听 ${p.totalPlays} 次 · 探索 ${p.uniqueArtists} 位歌手 · 红心收藏 ${p.favoriteCount} 首 · 曲风多元度 ${p.diversityScore}/100`,
  ];
  if (topArtist) lines.push(`⭐ 最常循环歌手：${topArtist}`);
  lines.push('🔗 https://xianmo1.github.io/aether-pulse-player/');
  return lines.join('\n');
}
