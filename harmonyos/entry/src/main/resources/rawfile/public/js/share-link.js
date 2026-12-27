// Share Card QR Landing Page Compact URL Encoder & Sanitizer (v2.3.2)
// Builds scannable QR links targeting the official Website 2.0 interactive share card landing page.

export const SHARE_LANDING_BASE = 'https://xianmo1.github.io/aether-pulse-player/share.html';
const VALID_HEX_RE = /^#[0-9a-f]{6}$/i;
const VALID_THEMES = new Set(['liquid', 'vinyl', 'letter']);

function cleanText(raw, maxLen = 40) {
  return String(raw || '')
    .replace(/[\u0000-\u001f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function cleanHex(raw, fallback) {
  const s = String(raw || '').trim();
  const normalized = s.startsWith('#') ? s : `#${s}`;
  return VALID_HEX_RE.test(normalized) ? normalized.toLowerCase() : fallback;
}

export function encodeShareLandingUrl(
  {
    title = '',
    artist = '',
    quote = '',
    theme = 'liquid',
    accentA = '#52dbff',
    accentB = '#9473ff',
    preset = 'supernova',
    bpm = 0,
  } = {},
  { baseUrl = SHARE_LANDING_BASE, maxUrlChars = 160 } = {}
) {
  const rawBase = String(baseUrl || SHARE_LANDING_BASE).trim().split('?')[0];
  const safeBase = /^https?:\/\//i.test(rawBase) ? rawBase : SHARE_LANDING_BASE;
  const t = cleanText(title, 24);
  const a = cleanText(artist, 18);
  const q = cleanText(quote, 36);
  const th = VALID_THEMES.has(theme) ? theme : 'liquid';
  const c1 = cleanHex(accentA, '#52dbff').slice(1);
  const c2 = cleanHex(accentB, '#9473ff').slice(1);
  const pr = cleanText(preset, 18).toLowerCase().replace(/[^a-z0-9_]/g, '') || 'supernova';
  const bpmNum = Math.round(Number(bpm) || 0);
  const validBpm = bpmNum >= 40 && bpmNum <= 240 ? bpmNum : 0;

  // Progressively trim optional params to stay comfortably within scannable QR capacity
  const attempts = [
    () => {
      const p = new URLSearchParams();
      if (t) p.set('t', t);
      if (a) p.set('a', a);
      if (q) p.set('q', q);
      if (th !== 'liquid') p.set('m', th);
      p.set('c', `${c1}-${c2}`);
      if (pr !== 'supernova') p.set('p', pr);
      if (validBpm) p.set('b', String(validBpm));
      return p;
    },
    () => {
      const p = new URLSearchParams();
      if (t) p.set('t', t.slice(0, 14));
      if (a) p.set('a', a.slice(0, 10));
      p.set('c', `${c1}-${c2}`);
      if (pr !== 'supernova') p.set('p', pr);
      if (validBpm) p.set('b', String(validBpm));
      return p;
    },
    () => {
      const p = new URLSearchParams();
      p.set('c', `${c1}-${c2}`);
      if (pr !== 'supernova') p.set('p', pr);
      return p;
    },
  ];

  for (const makeParams of attempts) {
    const qs = makeParams().toString();
    const candidate = qs ? `${safeBase}?${qs}` : safeBase;
    if (candidate.length <= maxUrlChars) return candidate;
  }
  return safeBase;
}

export function decodeShareLandingParams(searchOrUrl = '') {
  let qs = String(searchOrUrl || '');
  if (qs.includes('?')) qs = qs.slice(qs.indexOf('?') + 1);
  const params = new URLSearchParams(qs);

  const colorPair = String(params.get('c') || '').split('-');
  const accentA = cleanHex(colorPair[0] || '', '#52dbff');
  const accentB = cleanHex(colorPair[1] || '', '#9473ff');
  const rawTheme = String(params.get('m') || 'liquid').trim().toLowerCase();

  const rawBpm = Math.round(Number(params.get('b') || 0));
  const bpm = rawBpm >= 40 && rawBpm <= 240 ? rawBpm : 0;

  return {
    title: cleanText(params.get('t') || '星海脉动 · Supernova Pulse', 48) || '星海脉动 · Supernova Pulse',
    artist: cleanText(params.get('a') || 'Aether Pulse Studio', 36) || 'Aether Pulse Studio',
    quote:
      cleanText(params.get('q') || '打开星门的那一秒，八万九千颗星芒在指尖聚成海。', 96) ||
      '打开星门的那一秒，八万九千颗星芒在指尖聚成海。',
    theme: VALID_THEMES.has(rawTheme) ? rawTheme : 'liquid',
    accentA,
    accentB,
    preset: cleanText(params.get('p') || 'supernova', 24).toLowerCase().replace(/[^a-z0-9_]/g, '') || 'supernova',
    bpm,
  };
}
