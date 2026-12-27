// Website 2.0 Incoming Share-Card Deep-Link Parser (v2.4.1)
// Maps ?c=hexA-hexB&p=preset&t=title from share.html directly onto the playable 89K+ WebGL2 stage.

export const PRESET_TO_WEB_FORMATION = Object.freeze({
  supernova: 0,
  galaxy: 4,
  dna: 2,
  quantum: 1,
  portal: 4,
  blackhole: 3,
  phoenix: 1,
  sakura: 2,
  covercloud: 5,
  terrain: 6,
  tesseract: 7,
  jellyfish: 8,
  lotus: 9,
  lorenz: 10,
  torusknot: 11,
  saturn: 12,
  aurora_curtain: 13,
  hourglass: 14,
  harp: 15,
  astrolabe: 16,
  crystal_tree: 17,
  coral_reef: 18,
  flux_torus: 19,
  glass_fountain: 20,
  star_mandala: 21,
});

const HEX6_RE = /^#[0-9a-f]{6}$/i;

export function hexToNormalizedRgb(hex, fallback = [0.32, 0.86, 1.0]) {
  const clean = String(hex || '').trim();
  const full = clean.startsWith('#') ? clean : `#${clean}`;
  if (!HEX6_RE.test(full)) return [...fallback];
  const r = parseInt(full.slice(1, 3), 16) / 255;
  const g = parseInt(full.slice(3, 5), 16) / 255;
  const b = parseInt(full.slice(5, 7), 16) / 255;
  return [Number(r.toFixed(4)), Number(g.toFixed(4)), Number(b.toFixed(4))];
}

export function parseIncomingStageDeepLink(search = '') {
  const qs = String(search || '').replace(/^\?/, '');
  if (!qs) return null;
  const params = new URLSearchParams(qs);
  const rawC = params.get('c') || '';
  const rawP = String(params.get('p') || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  const rawT = String(params.get('t') || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 48);
  if (!rawC && !rawP) return null;

  const [c1Raw = '', c2Raw = ''] = rawC.split('-');
  const normHex = (s, fb) => {
    const f = s.startsWith('#') ? s : `#${s}`;
    return HEX6_RE.test(f) ? f.toLowerCase() : fb;
  };
  const hexA = normHex(c1Raw, '#52dbff');
  const hexB = normHex(c2Raw, '#9473ff');
  const hexC = '#f28fe0';
  const formationIdx = Object.prototype.hasOwnProperty.call(PRESET_TO_WEB_FORMATION, rawP)
    ? PRESET_TO_WEB_FORMATION[rawP]
    : null;

  return {
    title: rawT,
    preset: rawP || 'supernova',
    formationIdx,
    hex: [hexA, hexB, hexC],
    rgb: [
      hexToNormalizedRgb(hexA, [0.32, 0.86, 1.0]),
      hexToNormalizedRgb(hexB, [0.58, 0.45, 1.0]),
      hexToNormalizedRgb(hexC, [0.95, 0.56, 0.88]),
    ],
  };
}

export const PRESET_DISPLAY_NAMES = Object.freeze({
  supernova: Object.freeze({ zh: '液态星环', en: 'Liquid Halo' }),
  galaxy: Object.freeze({ zh: '丝绸星系', en: 'Silk Galaxy' }),
  dna: Object.freeze({ zh: '流体双螺旋', en: 'Fluid Helix' }),
  quantum: Object.freeze({ zh: '极光声海', en: 'Aurora Sea' }),
  portal: Object.freeze({ zh: '光影折跃', en: 'Prism Flow' }),
  blackhole: Object.freeze({ zh: '引力透镜', en: 'Gravity Lens' }),
  phoenix: Object.freeze({ zh: '流光星翼', en: 'Light Wings' }),
  sakura: Object.freeze({ zh: '琉璃花雨', en: 'Glass Petals' }),
  covercloud: Object.freeze({ zh: '封面点阵', en: 'Cover Matrix' }),
  terrain: Object.freeze({ zh: '声波地形', en: 'Wave Terrain' }),
  tesseract: Object.freeze({ zh: '量子魔方', en: '4D Tesseract' }),
  jellyfish: Object.freeze({ zh: '深海星母', en: 'Space Jellyfish' }),
  lotus: Object.freeze({ zh: '星海莲台', en: 'Celestial Lotus' }),
  lorenz: Object.freeze({ zh: '混沌蝶影', en: 'Lorenz Chaos' }),
  torusknot: Object.freeze({ zh: '莫比乌斯环', en: 'Mobius Knot' }),
  saturn: Object.freeze({ zh: '星环土星', en: 'Celestial Saturn' }),
  aurora_curtain: Object.freeze({ zh: '极光幕布', en: 'Auroral Curtain' }),
  hourglass: Object.freeze({ zh: '星沙漏斗', en: 'Starlight Hourglass' }),
  harp: Object.freeze({ zh: '星弦竖琴', en: 'Celestial Harp' }),
  astrolabe: Object.freeze({ zh: '星象浑天仪', en: 'Celestial Astrolabe' }),
  crystal_tree: Object.freeze({ zh: '琉璃生命树', en: 'Crystal Prism Tree' }),
  coral_reef: Object.freeze({ zh: '琉璃珊瑚海', en: 'Bioluminescent Coral Reef' }),
  flux_torus: Object.freeze({ zh: '量子磁通环', en: 'Quantum Flux Torus' }),
  glass_fountain: Object.freeze({ zh: '琉璃光瀑', en: 'Prismatic Glass Fountain' }),
  star_mandala: Object.freeze({ zh: '九曜星曼陀罗', en: 'Celestial Star Mandala' }),
});

export const WEB_FORMATION_TO_PRESET = Object.freeze({
  0: 'supernova',
  1: 'quantum',
  2: 'dna',
  3: 'blackhole',
  4: 'galaxy',
  5: 'covercloud',
  6: 'terrain',
  7: 'tesseract',
  8: 'jellyfish',
  9: 'lotus',
  10: 'lorenz',
  11: 'torusknot',
  12: 'saturn',
  13: 'aurora_curtain',
  14: 'hourglass',
  15: 'harp',
  16: 'astrolabe',
  17: 'crystal_tree',
  18: 'coral_reef',
  19: 'flux_torus',
  20: 'glass_fountain',
  21: 'star_mandala',
});

export function buildWebsiteShareLandingUrl({
  baseUrl = 'https://xianmo1.github.io/aether-pulse-player/share.html',
  title = '',
  artist = '',
  quote = '',
  bpm = 0,
  preset = '',
  formationIdx = null,
  hexA = '#52dbff',
  hexB = '#9473ff',
} = {}) {
  const cleanHex = (h, fb) => {
    const s = String(h || '').trim().replace(/^#/, '').toLowerCase();
    return /^[0-9a-f]{6}$/.test(s) ? s : fb;
  };
  const resolvedPreset =
    preset && Object.prototype.hasOwnProperty.call(PRESET_TO_WEB_FORMATION, preset)
      ? preset
      : WEB_FORMATION_TO_PRESET[Number(formationIdx)] || 'supernova';
  const params = new URLSearchParams();
  if (title) params.set('t', String(title).trim().slice(0, 48));
  if (artist) params.set('a', String(artist).trim().slice(0, 36));
  if (quote) params.set('q', String(quote).trim().slice(0, 84));
  const safeBpm = Math.round(Number(bpm) || 0);
  if (safeBpm >= 40 && safeBpm <= 240) params.set('b', String(safeBpm));
  params.set('p', resolvedPreset);
  params.set('c', `${cleanHex(hexA, '52dbff')}-${cleanHex(hexB, '9473ff')}`);
  return `${String(baseUrl).replace(/\?.*$/, '')}?${params.toString()}`;
}
