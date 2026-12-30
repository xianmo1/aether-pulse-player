// Pure, zero-DOM particle morphology catalog & helpers for Aether Pulse (ui-revolution-test Batch 2)
// Exact 25/25 bijection with public/index.html data-preset buttons and PARTICLE_PRESETS.

export const RECENT_MORPHS_KEY = 'aether_ui_rev_recent_morphs_v1';
export const FAVORITE_MORPHS_KEY = 'aether_ui_rev_fav_morphs_v1';

export const DEFAULT_RECENT_MORPHS = Object.freeze([
  'supernova',
  'galaxy',
  'terrain',
  'aurora_curtain',
  'star_mandala',
]);

export const MORPH_GROUPS = Object.freeze([
  Object.freeze({ id: 'cosmos', label: '宇宙', accent: '#7c6cff' }),
  Object.freeze({ id: 'terrain', label: '地形', accent: '#ffb35c' }),
  Object.freeze({ id: 'fluid', label: '流体', accent: '#ff5c8a' }),
]);

export const MORPH_ITEMS = Object.freeze([
  // cosmos (9)
  Object.freeze({ id: 'supernova', name: '液态环', group: 'cosmos', hotkey: '1', pinyin: 'yth yetaihuan', glyph: 'ring' }),
  Object.freeze({ id: 'galaxy', name: '丝绸系', group: 'cosmos', hotkey: '2', pinyin: 'scx sichouxi', glyph: 'spiral' }),
  Object.freeze({ id: 'portal', name: '折跃流', group: 'cosmos', hotkey: '5', pinyin: 'zyl zheyueliu', glyph: 'portal' }),
  Object.freeze({ id: 'blackhole', name: '引力镜', group: 'cosmos', hotkey: '6', pinyin: 'ylj yinlijing', glyph: 'blackhole' }),
  Object.freeze({ id: 'tesseract', name: '量子魔方', group: 'cosmos', hotkey: 'Q', pinyin: 'lzmf liangzimofang', glyph: 'cube' }),
  Object.freeze({ id: 'lorenz', name: '混沌蝶影', group: 'cosmos', hotkey: 'X', pinyin: 'hddy hundundieying', glyph: 'butterfly' }),
  Object.freeze({ id: 'saturn', name: '星环土星', group: 'cosmos', hotkey: 'G', pinyin: 'xhtx xinghuantuxing', glyph: 'saturn' }),
  Object.freeze({ id: 'astrolabe', name: '星象浑天仪', group: 'cosmos', hotkey: 'O', pinyin: 'xxhty xingxianghuntianyi', glyph: 'astrolabe' }),
  Object.freeze({ id: 'star_mandala', name: '九曜星曼陀罗', group: 'cosmos', hotkey: 'M', pinyin: 'jyxmtl jiuyaoxingmantuoluo', glyph: 'mandala' }),

  // terrain (7)
  Object.freeze({ id: 'covercloud', name: '封面点阵', group: 'terrain', hotkey: '9', pinyin: 'fmdz fengmiandianzhen', glyph: 'matrix' }),
  Object.freeze({ id: 'terrain', name: '声波地形', group: 'terrain', hotkey: '0', pinyin: 'sbdx shengbodixing', glyph: 'peaks' }),
  Object.freeze({ id: 'hourglass', name: '星沙漏斗', group: 'terrain', hotkey: 'H', pinyin: 'xsld xingshaloudou', glyph: 'hourglass' }),
  Object.freeze({ id: 'harp', name: '星弦竖琴', group: 'terrain', hotkey: 'E', pinyin: 'xxsq xingxianshuqin', glyph: 'harp' }),
  Object.freeze({ id: 'crystal_tree', name: '琉璃生命树', group: 'terrain', hotkey: 'Y', pinyin: 'llsms liulishengmingshu', glyph: 'tree' }),
  Object.freeze({ id: 'lotus', name: '星海莲台', group: 'terrain', hotkey: 'L', pinyin: 'xhlt xinghailiantai', glyph: 'lotus' }),
  Object.freeze({ id: 'glass_fountain', name: '琉璃光瀑', group: 'terrain', hotkey: 'F', pinyin: 'llgp liuliguangpu', glyph: 'fountain' }),

  // fluid (9)
  Object.freeze({ id: 'dna', name: '双螺旋', group: 'fluid', hotkey: '3', pinyin: 'slx shuangluoxuan', glyph: 'helix' }),
  Object.freeze({ id: 'quantum', name: '极光海', group: 'fluid', hotkey: '4', pinyin: 'jgh jiguanghai', glyph: 'wave' }),
  Object.freeze({ id: 'phoenix', name: '流光翼', group: 'fluid', hotkey: '7', pinyin: 'lgy liuguangyi', glyph: 'wings' }),
  Object.freeze({ id: 'sakura', name: '琉璃雨', group: 'fluid', hotkey: '8', pinyin: 'lly liuliyu', glyph: 'petals' }),
  Object.freeze({ id: 'jellyfish', name: '深海星母', group: 'fluid', hotkey: 'J', pinyin: 'shxm shenhaixingmu', glyph: 'jellyfish' }),
  Object.freeze({ id: 'torusknot', name: '莫比乌斯环', group: 'fluid', hotkey: 'K', pinyin: 'mbwsh mobiwusihuan', glyph: 'knot' }),
  Object.freeze({ id: 'aurora_curtain', name: '极光幕布', group: 'fluid', hotkey: 'A', pinyin: 'jgmb jiguangmubu', glyph: 'curtain' }),
  Object.freeze({ id: 'coral_reef', name: '琉璃珊瑚海', group: 'fluid', hotkey: 'R', pinyin: 'llshh liulishanhuhai', glyph: 'coral' }),
  Object.freeze({ id: 'flux_torus', name: '量子磁通环', group: 'fluid', hotkey: 'V', pinyin: 'lzcth liangzicitonghuan', glyph: 'torus' }),
]);

const MORPH_BY_ID = new Map(MORPH_ITEMS.map((item) => [item.id, item]));
const GROUP_LABEL_BY_ID = new Map(MORPH_GROUPS.map((g) => [g.id, g.label]));

export function getMorphById(id) {
  return MORPH_BY_ID.get(String(id || '')) || MORPH_ITEMS[0];
}

export function getMorphGroup(groupId) {
  return MORPH_GROUPS.find((g) => g.id === groupId) || MORPH_GROUPS[0];
}

export function filterMorphItems(query = '', { favoritesOnly = false, favoriteIds = [] } = {}) {
  const q = String(query || '').trim().toLowerCase();
  const favSet = new Set(Array.isArray(favoriteIds) ? favoriteIds : []);

  return MORPH_ITEMS.filter((item) => {
    if (favoritesOnly && !favSet.has(item.id)) return false;
    if (!q) return true;
    const groupLabel = (GROUP_LABEL_BY_ID.get(item.group) || '').toLowerCase();
    return (
      item.name.toLowerCase().includes(q) ||
      item.id.toLowerCase().includes(q) ||
      item.pinyin.toLowerCase().includes(q) ||
      item.group.toLowerCase().includes(q) ||
      groupLabel.includes(q) ||
      item.hotkey.toLowerCase() === q
    );
  });
}

export function pushRecentMorph(list = [], id, max = 5) {
  const cap = Math.max(1, Number(max) || 5);
  const src = Array.isArray(list) ? list.filter((x) => MORPH_BY_ID.has(x)) : [];
  if (!MORPH_BY_ID.has(id)) {
    return src.filter((x, i) => src.indexOf(x) === i).slice(0, cap);
  }
  return [id, ...src.filter((x) => x !== id)].slice(0, cap);
}

export function toggleFavoriteMorph(list = [], id) {
  const src = Array.isArray(list)
    ? list.filter((x, i, arr) => MORPH_BY_ID.has(x) && arr.indexOf(x) === i)
    : [];
  if (!MORPH_BY_ID.has(id)) return src;
  return src.includes(id) ? src.filter((x) => x !== id) : [...src, id];
}

export function getMorphGridColumns(viewportWidth) {
  const w = Number.isFinite(Number(viewportWidth)) ? Number(viewportWidth) : 1280;
  if (w >= 1440) return 6;
  if (w >= 1200) return 5;
  if (w >= 769) return 4;
  return 3;
}
