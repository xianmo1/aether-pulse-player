// Aether Pulse (v2.7.3) — Zero-Cloud Recent Search History & Quick-Discover Chips
// Bounded LRU search history list with case-insensitive deduplication and starter discovery chips.

export const SEARCH_HISTORY_KEY = 'aether_search_history_v1';
export const STARTER_SEARCH_CHIPS = Object.freeze([
  '周杰伦',
  '赵雷',
  '陈奕迅',
  '毛不易',
  'Synthwave',
  '久石让',
]);

export function sanitizeSearchKeyword(raw = '') {
  return String(raw || '')
    .replace(/[\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);
}

export class SearchHistoryStore {
  constructor({ maxItems = 12 } = {}) {
    this.maxItems = Math.max(3, Number(maxItems) || 12);
    this.items = [];
  }

  loadFromArray(arr) {
    this.items = [];
    if (!Array.isArray(arr)) return;
    const seen = new Set();
    for (const raw of arr) {
      const clean = sanitizeSearchKeyword(raw);
      const low = clean.toLowerCase();
      if (!clean || seen.has(low)) continue;
      seen.add(low);
      this.items.push(clean);
      if (this.items.length >= this.maxItems) break;
    }
  }

  toArray() {
    return [...this.items];
  }

  record(rawQuery = '') {
    const clean = sanitizeSearchKeyword(rawQuery);
    if (!clean) return this.toArray();
    const low = clean.toLowerCase();
    this.items = [clean, ...this.items.filter((x) => x.toLowerCase() !== low)].slice(0, this.maxItems);
    return this.toArray();
  }

  remove(rawQuery = '') {
    const low = sanitizeSearchKeyword(rawQuery).toLowerCase();
    if (!low) return false;
    const before = this.items.length;
    this.items = this.items.filter((x) => x.toLowerCase() !== low);
    return this.items.length < before;
  }

  clear() {
    this.items = [];
  }

  list() {
    return [...this.items];
  }
}
