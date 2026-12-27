// Aether Pulse (v2.0.1) — Harmonious 3-Stop Nebula Palette Generator & Hex/RGB Color Utilities

export const HARMONY_MODES = ['triadic', 'analogous', 'split_complementary', 'aurora_neon'];

export function hslToRgb01(hDeg, s, l) {
  const h = (((Number(hDeg) || 0) % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, Number(s) || 0));
  const lig = Math.max(0, Math.min(1, Number(l) || 0));
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = lig - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [
    Number((r + m).toFixed(4)),
    Number((g + m).toFixed(4)),
    Number((b + m).toFixed(4)),
  ];
}

export function rgb01ToHex([r, g, b]) {
  const clampByte = (v) => Math.max(0, Math.min(255, Math.round((Number(v) || 0) * 255)));
  return '#' + [r, g, b].map((v) => clampByte(v).toString(16).padStart(2, '0')).join('');
}

export function parseHexToRgb01(hex) {
  let clean = String(hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
  }
  if (!/^[0-9a-f]{6}$/i.test(clean)) return null;
  return [
    Number((parseInt(clean.slice(0, 2), 16) / 255).toFixed(4)),
    Number((parseInt(clean.slice(2, 4), 16) / 255).toFixed(4)),
    Number((parseInt(clean.slice(4, 6), 16) / 255).toFixed(4)),
  ];
}

export function relativeLuminance([r, g, b]) {
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/**
 * Generate a vibrant, liquid-glass-balanced 3-stop nebula palette guaranteed to stay luminous
 * against deep dark cosmic backgrounds (#040712).
 */
export function generateHarmoniousPalette(baseHueDeg = 195, mode = 'triadic') {
  const h = (((Number(baseHueDeg) || 0) % 360) + 360) % 360;
  let offsets;
  if (mode === 'analogous') offsets = [0, 34, -34];
  else if (mode === 'split_complementary') offsets = [0, 150, 210];
  else if (mode === 'aurora_neon') offsets = [0, 72, 148];
  else offsets = [0, 118, 242];

  const rgb = offsets.map((off, idx) => hslToRgb01(h + off, idx === 0 ? 0.92 : 0.86, idx === 1 ? 0.64 : 0.68));
  const hex = rgb.map(rgb01ToHex);
  return {
    mode: HARMONY_MODES.includes(mode) ? mode : 'triadic',
    baseHue: Math.round(h),
    rgb,
    hex,
  };
}

export function buildCustomPaletteFromHex(hexA, hexB, hexC) {
  const a = parseHexToRgb01(hexA);
  const b = parseHexToRgb01(hexB);
  const c = parseHexToRgb01(hexC);
  if (!a || !b || !c) return null;
  return {
    rgb: [a, b, c],
    hex: [rgb01ToHex(a), rgb01ToHex(b), rgb01ToHex(c)],
  };
}
