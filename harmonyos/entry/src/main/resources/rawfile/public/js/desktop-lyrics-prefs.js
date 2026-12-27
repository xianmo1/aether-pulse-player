// Aether Pulse (v2.8.1) — Desktop Floating Lyrics Appearance & Persistence Helper
// Pure shared preset registry for font scaling, high-contrast glow themes, and compact single-line mode.

export const DESKTOP_LYRICS_PREFS_KEY = 'aether_desktop_lyrics_prefs_v1';

export const DESKTOP_LYRICS_THEMES = Object.freeze([
  {
    id: 'album',
    label: '跟随封面',
    c1: null,
    c3: null,
    stroke: 'rgba(6, 10, 24, 0.58)',
    pillBg: 'transparent',
  },
  {
    id: 'contrast',
    label: '纯白高对比',
    c1: '#ffffff',
    c3: '#d8f4ff',
    stroke: 'rgba(0, 0, 0, 0.88)',
    pillBg: 'rgba(8, 12, 24, 0.62)',
  },
  {
    id: 'amber',
    label: '琥珀暖金',
    c1: '#ffd27a',
    c3: '#ff8ab8',
    stroke: 'rgba(20, 8, 4, 0.72)',
    pillBg: 'transparent',
  },
  {
    id: 'aurora',
    label: '翡翠极光',
    c1: '#52f5d8',
    c3: '#7aa8ff',
    stroke: 'rgba(4, 16, 28, 0.72)',
    pillBg: 'transparent',
  },
]);

export function sanitizeDesktopLyricsPrefs(raw = {}) {
  const scaleNum = Number(raw?.scale);
  const scale = Number.isFinite(scaleNum) ? Number(Math.max(0.7, Math.min(1.65, scaleNum)).toFixed(2)) : 1.0;
  const themeId = DESKTOP_LYRICS_THEMES.some((t) => t.id === raw?.themeId) ? raw.themeId : 'album';
  const showSub = raw?.showSub === undefined ? true : Boolean(raw.showSub);
  return { scale, themeId, showSub };
}

export function nextDesktopLyricsTheme(currentId = 'album') {
  const idx = DESKTOP_LYRICS_THEMES.findIndex((t) => t.id === currentId);
  return DESKTOP_LYRICS_THEMES[(idx + 1) % DESKTOP_LYRICS_THEMES.length];
}
