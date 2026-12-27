// Automatic 2x2 Liquid Glass Album-Art Mosaic Collage Generator for Custom Playlists (v2.9.5)
// Pure HTML/CSS Retina collage (zero CORS canvas taint) with unique cover deduplication.

function escapeAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function selectMosaicCoverUrls(tracks = [], explicitCover = '', maxTiles = 4) {
  const cap = Math.max(1, Math.min(4, Number(maxTiles) || 4));
  const seen = new Set();
  const urls = [];

  const pushUnique = (raw) => {
    const clean = String(raw || '').trim();
    if (!clean || clean.startsWith('data:image/svg')) return;
    const norm = clean.replace(/^http:/i, 'https:').replace(/[?#].*$/, '');
    if (seen.has(norm)) return;
    seen.add(norm);
    urls.push(clean);
  };

  if (explicitCover) pushUnique(explicitCover);
  for (const t of Array.isArray(tracks) ? tracks : []) {
    if (urls.length >= cap) break;
    if (t?.cover) pushUnique(t.cover);
  }
  return urls.slice(0, cap);
}

export function renderMosaicCoverHtml({
  tracks = [],
  explicitCover = '',
  resolveSrc = (u) => u,
  fallbackSrc = '',
  className = 'mosaic-cover-box',
} = {}) {
  const unique = selectMosaicCoverUrls(tracks, explicitCover, 4);
  if (unique.length >= 2) {
    const tiles = [];
    for (let i = 0; i < 4; i++) {
      const raw = unique[i % unique.length];
      tiles.push(resolveSrc(raw) || fallbackSrc);
    }
    const imgs = tiles
      .map((src) => `<img class="mosaic-tile" src="${escapeAttr(src)}" loading="lazy" alt="" />`)
      .join('');
    return `<div class="${escapeAttr(className)} is-mosaic" aria-hidden="true">${imgs}</div>`;
  }
  const single = unique.length === 1 ? resolveSrc(unique[0]) || fallbackSrc : fallbackSrc;
  return `<img class="${escapeAttr(className)} is-single" src="${escapeAttr(single)}" loading="lazy" alt="" />`;
}
