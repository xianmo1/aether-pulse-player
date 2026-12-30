// Aether Pulse Shared Update Checker, SHA-256 Verifier & China-Accelerated Mirror Resolver
// Used by both Desktop Electron (in-app download & self-install) and HTTP Gateway (/api/update/check).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const REPO = 'xianmo1/aether-pulse-player';
export const RELEASES_PAGE = `https://github.com/${REPO}/releases`;
export const PAGES_VERSION_URL = 'https://xianmo1.github.io/aether-pulse-player/version.json';
export const RAW_VERSION_URL = `https://raw.githubusercontent.com/${REPO}/main/website/version.json`;
export const GH_LATEST_API = `https://api.github.com/repos/${REPO}/releases/latest`;
const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const UPDATE_MIRRORS = [
  { id: 'gh-proxy-org', label: '国内极速主线 (gh-proxy.org)', prefix: 'https://gh-proxy.org/' },
  { id: 'gh-proxy', label: '国内首选 (gh-proxy.com)', prefix: 'https://gh-proxy.com/' },
  { id: 'ghproxy-net', label: '国内高速 (ghproxy.net)', prefix: 'https://ghproxy.net/' },
  { id: 'edgeone', label: '腾讯 EdgeOne 加速', prefix: 'https://edgeone.gh-proxy.org/' },
  { id: 'hk-proxy', label: '香港高速节点', prefix: 'https://hk.gh-proxy.org/' },
  { id: 'ddlc', label: '国内备用 (ddlc)', prefix: 'https://gh.ddlc.top/' },
  { id: 'direct', label: 'GitHub 官方直连', prefix: '' },
];

export function normalizeVersion(v = '') {
  const m = String(v || '').trim().match(/(\d+)\.(\d+)\.(\d+)/);
  return m ? `${m[1]}.${m[2]}.${m[3]}` : '0.0.0';
}

export function compareSemver(a, b) {
  const pa = normalizeVersion(a).split('.').map(Number);
  const pb = normalizeVersion(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if (pa[i] > pb[i]) return 1;
    if (pa[i] < pb[i]) return -1;
  }
  return 0;
}

export function applyMirrorUrl(rawUrl, mirrorId = 'gh-proxy') {
  const clean = String(rawUrl || '').trim();
  if (!clean) return '';
  if (!clean.startsWith('https://github.com/') && !clean.startsWith('https://raw.githubusercontent.com/')) {
    return clean;
  }
  const found = UPDATE_MIRRORS.find((m) => m.id === mirrorId);
  if (!found || !found.prefix) return clean;
  return `${found.prefix}${clean}`;
}

export function buildCandidateUrls(rawUrl, preferredMirrorId = 'auto') {
  const clean = String(rawUrl || '').trim();
  if (!clean) return [];
  if (!clean.startsWith('https://github.com/') && !clean.startsWith('https://raw.githubusercontent.com/')) {
    return [{ mirrorId: 'direct', label: '直连', url: clean }];
  }
  const ordered =
    preferredMirrorId && preferredMirrorId !== 'auto'
      ? [
          ...UPDATE_MIRRORS.filter((m) => m.id === preferredMirrorId),
          ...UPDATE_MIRRORS.filter((m) => m.id !== preferredMirrorId),
        ]
      : UPDATE_MIRRORS;
  return ordered.map((m) => ({
    mirrorId: m.id,
    label: m.label,
    url: m.prefix ? `${m.prefix}${clean}` : clean,
  }));
}

export function isValidSha256Hex(val = '') {
  return /^[a-f0-9]{64}$/i.test(String(val || '').trim());
}

export function parseSha256Sums(text = '') {
  const map = {};
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^([a-f0-9]{64})\s+\*?(.+)$/i);
    if (m) {
      const hash = m[1].toLowerCase();
      const fileName = m[2].trim().split(/[/\\]/).pop();
      if (fileName) map[fileName] = hash;
    }
  }
  return map;
}

export async function computeFileSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

export async function verifyFileSha256(filePath, expectedSha256) {
  const expected = String(expectedSha256 || '').trim().toLowerCase();
  const actual = await computeFileSha256(filePath);
  if (!isValidSha256Hex(expected)) {
    return { ok: true, skipped: true, actual, expected: '' };
  }
  return { ok: actual === expected, skipped: false, actual, expected };
}

async function fetchJsonFast(url, timeoutMs = 6500) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(new Error('timeout')), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': CHROME_UA,
        Accept: 'application/json',
      },
      signal: ctrl.signal,
    });
    clearTimeout(t);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    clearTimeout(t);
    throw err;
  }
}

function parseReleaseNotes(rawBody = '') {
  if (Array.isArray(rawBody)) {
    return rawBody.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 8);
  }
  const lines = String(rawBody || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^[-*•]\s+/.test(l))
    .map((l) =>
      l
        .replace(/^[-*•]\s+/, '')
        .replace(/\*\*(.*?)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .trim()
    )
    .filter((l) => l.length > 4 && !/下载\s+Aether-Pulse/i.test(l));
  return lines.slice(0, 6);
}

function mapGithubAssets(assets = []) {
  const out = {};
  let sha256Url = '';
  for (const a of assets || []) {
    const name = String(a.name || '');
    const lower = name.toLowerCase();
    const url = a.browser_download_url || '';
    if (!url) continue;
    if (lower === 'sha256sums.txt') {
      sha256Url = url;
      continue;
    }
    const item = { name, url, size: Number(a.size || 0) };
    if (a.digest && String(a.digest).startsWith('sha256:')) {
      const hex = String(a.digest).slice(7).trim().toLowerCase();
      if (isValidSha256Hex(hex)) item.sha256 = hex;
    }
    if (lower.includes('setup') && lower.endsWith('.exe')) out['win-setup'] = item;
    else if (lower.includes('portable') && lower.endsWith('.exe')) out['win-portable'] = item;
    else if (lower.includes('mac') && lower.includes('arm64') && lower.endsWith('.zip')) out['mac-arm64-zip'] = item;
    else if (lower.includes('mac') && lower.includes('arm64') && lower.endsWith('.dmg')) out['mac-arm64-dmg'] = item;
    else if (lower.includes('mac') && lower.includes('x64') && lower.endsWith('.zip')) out['mac-x64-zip'] = item;
    else if (lower.includes('mac') && lower.includes('x64') && lower.endsWith('.dmg')) out['mac-x64-dmg'] = item;
    else if (lower.endsWith('.appimage')) out['linux-appimage'] = item;
    else if (lower.endsWith('.apk')) out['android-apk'] = item;
    else if (lower.endsWith('.ipa')) out['ios-ipa'] = item;
    else if (lower.includes('harmonyos-next') && lower.endsWith('.zip')) out['harmony-zip'] = item;
  }
  return { assets: out, sha256Url };
}

function normalizeGithubRelease(gh) {
  if (!gh?.tag_name) return null;
  const version = normalizeVersion(gh.tag_name);
  if (version === '0.0.0') return null;
  const mapped = mapGithubAssets(gh.assets);
  return {
    source: 'github-api',
    version,
    tag: gh.tag_name,
    name: gh.name || `Aether Pulse ${gh.tag_name}`,
    publishedAt: gh.published_at || '',
    releaseUrl: gh.html_url || `${RELEASES_PAGE}/tag/${gh.tag_name}`,
    notes: parseReleaseNotes(gh.body),
    assets: mapped.assets,
    sha256Url: mapped.sha256Url,
  };
}

function normalizeManifest(mf, source) {
  if (!mf?.version) return null;
  const version = normalizeVersion(mf.version);
  if (version === '0.0.0') return null;
  return {
    source,
    version,
    tag: mf.tag || `v${version}`,
    name: mf.name || `Aether Pulse v${version}`,
    publishedAt: mf.publishedAt || '',
    releaseUrl: mf.releaseUrl || `${RELEASES_PAGE}/tag/v${version}`,
    notes: parseReleaseNotes(mf.notes),
    assets: mf.assets && typeof mf.assets === 'object' ? mf.assets : {},
  };
}

export function selectAssetForEnvironment(assets = {}, { platform = 'win32', arch = 'x64', isPortable = false } = {}) {
  const pf = String(platform || '').toLowerCase();
  const ar = String(arch || '').toLowerCase();
  if (pf === 'win32' || pf === 'windows') {
    if (isPortable && assets['win-portable']) return { key: 'win-portable', ...assets['win-portable'] };
    return assets['win-setup']
      ? { key: 'win-setup', ...assets['win-setup'] }
      : assets['win-portable']
        ? { key: 'win-portable', ...assets['win-portable'] }
        : null;
  }
  if (pf === 'darwin' || pf === 'macos') {
    const isArm = ar.includes('arm') || ar.includes('aarch64');
    const order = isArm
      ? ['mac-arm64-zip', 'mac-arm64-dmg', 'mac-x64-zip', 'mac-x64-dmg']
      : ['mac-x64-zip', 'mac-x64-dmg', 'mac-arm64-zip', 'mac-arm64-dmg'];
    for (const k of order) {
      if (assets[k]) return { key: k, ...assets[k] };
    }
    return null;
  }
  if (pf === 'linux') {
    return assets['linux-appimage'] ? { key: 'linux-appimage', ...assets['linux-appimage'] } : null;
  }
  if (pf === 'android') {
    return assets['android-apk'] ? { key: 'android-apk', ...assets['android-apk'] } : null;
  }
  if (pf === 'ios') {
    return assets['ios-ipa'] ? { key: 'ios-ipa', ...assets['ios-ipa'] } : null;
  }
  if (pf === 'harmony' || pf === 'harmonyos') {
    return assets['harmony-zip'] ? { key: 'harmony-zip', ...assets['harmony-zip'] } : null;
  }
  return assets['win-setup'] ? { key: 'win-setup', ...assets['win-setup'] } : null;
}

// Fetches latest release metadata from multiple resilient sources (GitHub API + GitHub Pages + China Mirror raw)
// and picks the highest valid semantic version so China users never hit blocks or rate limits!
export async function fetchLatestReleaseInfo({
  currentVersion = '2.10.1',
  platform = process.platform,
  arch = process.arch,
  isPortable = false,
} = {}) {
  const probes = [
    fetchJsonFast(GH_LATEST_API, 6000).then(normalizeGithubRelease).catch(() => null),
    fetchJsonFast(`${PAGES_VERSION_URL}?t=${Date.now()}`, 6000)
      .then((d) => normalizeManifest(d, 'pages-manifest'))
      .catch(() => null),
    fetchJsonFast(`https://gh-proxy.org/${RAW_VERSION_URL}?t=${Date.now()}`, 6500)
      .then((d) => normalizeManifest(d, 'china-mirror-org-manifest'))
      .catch(() => null),
    fetchJsonFast(`https://gh-proxy.com/${RAW_VERSION_URL}?t=${Date.now()}`, 6500)
      .then((d) => normalizeManifest(d, 'china-mirror-manifest'))
      .catch(() => null),
  ];

  const settled = (await Promise.all(probes)).filter(Boolean);
  if (!settled.length) {
    throw new Error('暂时无法连接更新服务器，请检查网络后重试');
  }

  // Pick the highest version across all reachable sources; prefer GitHub API when versions tie (real asset sizes!)
  settled.sort((a, b) => {
    const cmp = compareSemver(b.version, a.version);
    if (cmp !== 0) return cmp;
    if (a.source === 'github-api') return -1;
    if (b.source === 'github-api') return 1;
    return 0;
  });

  const best = settled[0];
  // Merge SHA-256 digests from any same-version manifest/GitHub source so mirrors are strictly verified
  const mergedAssets = structuredClone(best.assets || {});
  for (const s of settled) {
    if (s.version !== best.version || !s.assets) continue;
    for (const [k, item] of Object.entries(s.assets)) {
      if (mergedAssets[k] && !mergedAssets[k].sha256 && isValidSha256Hex(item?.sha256)) {
        mergedAssets[k].sha256 = String(item.sha256).toLowerCase();
      }
    }
  }

  // If SHA256SUMS.txt exists on the release and any asset lacks sha256, hydrate directly from SHA256SUMS.txt
  const missingHash = Object.values(mergedAssets).some((a) => a && !isValidSha256Hex(a.sha256));
  const shaUrl = settled.find((s) => s.version === best.version && s.sha256Url)?.sha256Url || '';
  if (missingHash && shaUrl) {
    try {
      const cands = buildCandidateUrls(shaUrl, 'gh-proxy-org').slice(0, 3);
      for (const c of cands) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4500);
        try {
          const r = await fetch(c.url, { headers: { 'User-Agent': CHROME_UA }, signal: ctrl.signal });
          clearTimeout(timer);
          if (r.ok) {
            const sums = parseSha256Sums(await r.text());
            for (const item of Object.values(mergedAssets)) {
              if (item?.name && sums[item.name] && !item.sha256) {
                item.sha256 = sums[item.name];
              }
            }
            break;
          }
        } catch {
          clearTimeout(timer);
        }
      }
    } catch {
      // non-fatal; verified via manifest sha256 when available
    }
  }

  const curNorm = normalizeVersion(currentVersion);
  const hasUpdate = compareSemver(best.version, curNorm) > 0;
  const recommendedAsset = selectAssetForEnvironment(mergedAssets, { platform, arch, isPortable });

  return {
    ok: true,
    checkedAt: new Date().toISOString(),
    source: best.source,
    currentVersion: curNorm,
    latestVersion: best.version,
    tag: best.tag,
    hasUpdate,
    releaseName: best.name,
    publishedAt: best.publishedAt,
    releaseUrl: best.releaseUrl,
    notes: best.notes.length ? best.notes : ['性能优化与问题修复'],
    assets: mergedAssets,
    recommendedAsset,
    mirrors: UPDATE_MIRRORS,
  };
}

// Reads a Web ReadableStreamDefaultReader chunk-by-chunk with a per-chunk idle timeout watchdog
// so stalled mirrors abort cleanly and allow automatic failover to the next mirror node.
export async function readStreamWithIdleTimeout(
  reader,
  { idleTimeoutMs = 30000, onChunk, abortController = null } = {}
) {
  const timeoutMs = Math.max(50, Number(idleTimeoutMs) || 30000);
  while (true) {
    let timer = null;
    let timedOut = false;
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        timedOut = true;
        const err = new Error('下载节点数据流停滞超时，正在切换备用加速节点');
        try {
          if (abortController && !abortController.signal?.aborted) {
            abortController.abort(err);
          }
        } catch {
          // ignore
        }
        try {
          reader?.cancel?.(err)?.catch?.(() => {});
        } catch {
          // ignore
        }
        reject(err);
      }, timeoutMs);
      if (typeof timer.unref === 'function') timer.unref();
    });

    let readResult;
    const readPromise = reader.read();
    // Prevent Node.js UnhandledPromiseRejection if timeoutPromise wins and reader.read() later rejects on abort/cancel
    readPromise.catch(() => {});
    try {
      readResult = await Promise.race([readPromise, timeoutPromise]);
    } finally {
      if (timer) clearTimeout(timer);
    }

    if (timedOut) {
      throw new Error('下载节点数据流停滞超时，正在切换备用加速节点');
    }
    const { done, value } = readResult || { done: true, value: undefined };
    if (done) break;
    if (value && typeof onChunk === 'function') {
      await onChunk(value);
    }
  }
}

// Sweeps abandoned .part downloads, extract-* folders, and apply-aether-* helper scripts older than maxAgeMs.
export function cleanupStaleUpdateTemps(tempDir, { maxAgeMs = 30 * 60 * 1000, now = Date.now() } = {}) {
  const removed = [];
  const kept = [];
  if (!tempDir || !fs.existsSync(tempDir)) return { removed, kept };
  const thresholdMs = Math.max(0, Number(maxAgeMs) || 0);
  const safeNow = Number.isFinite(Number(now)) ? Number(now) : Date.now();
  let entries = [];
  try {
    entries = fs.readdirSync(tempDir, { withFileTypes: true });
  } catch {
    return { removed, kept };
  }
  for (const ent of entries) {
    const name = ent.name || '';
    const isManagedTemp =
      name.endsWith('.part') ||
      name.startsWith('extract-') ||
      name.startsWith('apply-aether-');
    if (!isManagedTemp) {
      kept.push(name);
      continue;
    }
    const full = path.join(tempDir, name);
    try {
      const stat = fs.statSync(full);
      if (safeNow - stat.mtimeMs >= thresholdMs) {
        fs.rmSync(full, { recursive: true, force: true });
        removed.push(name);
      } else {
        kept.push(name);
      }
    } catch {
      // ignore races
    }
  }
  return { removed, kept };
}
