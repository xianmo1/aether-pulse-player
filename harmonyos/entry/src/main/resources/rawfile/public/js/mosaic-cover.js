// Automatic 2x2 Liquid Glass Album-Art Mosaic Collage Generator for Custom Playlists (v2.9.5)
// Pure HTML/CSS Retina collage (zero CORS canvas taint) with unique cover deduplication.

function escapeAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpe?g|webp|gif|avif|bmp);/i;
const IDENTITY_QUERY_KEYS = ['url', 'id', 'mid', 'hash', 'pic', 'album', 'songid'];

function isSafeMosaicCoverUrl(clean) {
  if (!clean) return false;
  if (/^https?:\/\//i.test(clean)) return true;
  if (clean.startsWith('/') && !clean.startsWith('//')) return true;
  if (SAFE_DATA_IMAGE_RE.test(clean)) return true;
  return false;
}

function normalizeMosaicKey(clean) {
  const noHash = clean.replace(/^http:/i, 'https:').replace(/#.*$/, '');
  const qIdx = noHash.indexOf('?');
  if (qIdx < 0) return noHash;
  const base = noHash.slice(0, qIdx);
  const qs = noHash.slice(qIdx + 1);
  try {
    const sp = new URLSearchParams(qs);
    const idParts = [];
    for (const k of IDENTITY_QUERY_KEYS) {
      const v = sp.get(k);
      if (v) {
        const normVal = k === 'url' ? v.replace(/^http:/i, 'https:').replace(/[?#].*$/, '') : v;
        idParts.push(`${k}=${normVal}`);
      }
    }
    return idParts.length ? `${base}?${idParts.join('&')}` : base;
  } catch {
    return base;
  }
}

export function selectMosaicCoverUrls(tracks = [], explicitCover = '', maxTiles = 4) {
  const cap = Math.max(1, Math.min(4, Number(maxTiles) || 4));
  const seen = new Set();
  const urls = [];

  const pushUnique = (raw) => {
    const clean = String(raw || '').trim();
    if (!isSafeMosaicCoverUrl(clean)) return;
    const norm = normalizeMosaicKey(clean);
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
