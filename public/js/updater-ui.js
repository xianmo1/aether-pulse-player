// Aether Pulse In-App Update Controller (Desktop Electron Self-Install + Android Native APK Update + iOS/Harmony/Web Accelerated Download)

const SKIP_VERSION_KEY = 'aether_skipped_update_version';
const MIRROR_PREF_KEY = 'aether_update_mirror_pref';

const DEFAULT_MIRRORS = [
  { id: 'auto', label: '智能国内加速（自动容灾）', prefix: '' },
  { id: 'gh-proxy-org', label: '国内极速主线 (gh-proxy.org)', prefix: 'https://gh-proxy.org/' },
  { id: 'gh-proxy', label: '国内首选 (gh-proxy.com)', prefix: 'https://gh-proxy.com/' },
  { id: 'ghproxy-net', label: '国内高速 (ghproxy.net)', prefix: 'https://ghproxy.net/' },
  { id: 'edgeone', label: '腾讯 EdgeOne 加速', prefix: 'https://edgeone.gh-proxy.org/' },
  { id: 'hk-proxy', label: '香港高速节点', prefix: 'https://hk.gh-proxy.org/' },
  { id: 'ddlc', label: '国内备用 (ddlc)', prefix: 'https://gh.ddlc.top/' },
  { id: 'direct', label: 'GitHub 官方直连', prefix: '' },
];

function formatBytes(bytes = 0) {
  const b = Math.max(0, Number(bytes || 0));
  if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  if (b >= 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${b} B`;
}

export function detectClientPlatform(env = null) {
  const win = env?.window ?? (typeof window !== 'undefined' ? window : {});
  const nav = env?.navigator ?? (typeof navigator !== 'undefined' ? navigator : {});
  if (win.aetherDesktop?.isDesktop) {
    if (win.aetherDesktop.platform === 'darwin') return 'darwin';
    if (win.aetherDesktop.platform === 'linux') return 'linux';
    return 'win32';
  }
  if (win.__AETHER_HARMONY__) return 'harmony';
  if (win.__AETHER_IOS_NATIVE__ || win.AetherIOS) return 'ios';
  if (win.AetherNative?.canInAppUpdate?.()) return 'android';
  const ua = String(nav.userAgent || '');
  const maxTouchPoints = Number(nav.maxTouchPoints || 0);
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  // iPadOS 13+ Safari reports Macintosh UA with multi-touch support -> serve iOS IPA, not macOS dmg
  if (/Mac OS X|Macintosh/i.test(ua) && maxTouchPoints > 1) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  if (/Mac OS X|Macintosh/i.test(ua)) return 'darwin';
  if (/Linux|X11/i.test(ua)) return 'linux';
  return 'win32';
}

function buildMirrorCandidates(rawUrl, preferredId = 'auto') {
  const clean = String(rawUrl || '').trim();
  if (!clean) return [];
  const realMirrors = DEFAULT_MIRRORS.filter((m) => m.id !== 'auto');
  const ordered =
    preferredId && preferredId !== 'auto'
      ? [...realMirrors.filter((m) => m.id === preferredId), ...realMirrors.filter((m) => m.id !== preferredId)]
      : realMirrors;
  return ordered.map((m) => ({
    mirrorId: m.id,
    label: m.label,
    url: m.prefix && clean.startsWith('https://github.com/') ? `${m.prefix}${clean}` : clean,
  }));
}

function getDownloadHref(rawUrl, mirrorId = 'auto') {
  const cands = buildMirrorCandidates(rawUrl, mirrorId);
  return cands[0]?.url || rawUrl;
}

export function initInAppUpdater({ showToast } = {}) {
  const $ = (id) => document.getElementById(id);
  const btnTop = $('btnUpdateCenter');
  const topLabel = $('updateBtnLabel');
  const banner = $('updateBanner');
  const modal = $('updateModal');

  if (!modal) return { openModal: () => {}, checkNow: async () => {} };

  const isDesktop = Boolean(window.aetherDesktop?.updater);
  const isAndroidNative = Boolean(!isDesktop && window.AetherNative?.canInAppUpdate?.());
  const canInAppInstall = isDesktop || isAndroidNative;

  const savedMirror = (() => {
    try {
      return localStorage.getItem(MIRROR_PREF_KEY) || 'auto';
    } catch {
      return 'auto';
    }
  })();

  const testCurrentOverride = (() => {
    try {
      return new URLSearchParams(window.location.search).get('testUpdateFrom') || '';
    } catch {
      return '';
    }
  })();

  const uState = {
    status: 'idle', // idle | checking | available | up-to-date | downloading | downloaded | installing | error
    currentVersion: '2.9.49',
    latestVersion: '',
    hasUpdate: false,
    releaseInfo: null,
    percent: 0,
    transferred: 0,
    total: 0,
    speedBps: 0,
    mirrorId: savedMirror,
    mirrorLabel: '',
    sha256Verified: false,
    error: '',
    platform: detectClientPlatform(),
  };

  function getEnvModeLabel() {
    if (isDesktop) {
      if (window.aetherDesktop.platform === 'darwin') return 'macOS 桌面端 · 支持软件内自动替换重启';
      if (window.aetherDesktop.platform === 'linux') return 'Linux 桌面端 · 支持软件内下载 AppImage 并校验更新';
      return 'Windows 桌面端 · 支持软件内静默升级重启';
    }
    if (isAndroidNative) {
      return 'Android / 鸿蒙原生版 · 支持软件内下载覆装';
    }
    if (uState.platform === 'ios') {
      return 'iPhone / iPad 原生版 · 国内高速下载最新 IPA，分享至 SideStore / AltStore / TrollStore 原地覆盖升级（保留歌单数据）';
    }
    if (uState.platform === 'harmony') return '纯血鸿蒙版 · 支持国内加速下载最新工程';
    return '网页 / 网关模式 · 支持国内加速一键下载新版安装包';
  }

  function renderUI() {
    // 1. Top bar version / update pill
    if (btnTop && topLabel) {
      btnTop.classList.toggle('has-update', uState.hasUpdate || uState.status === 'downloaded');
      if (uState.status === 'downloading') {
        topLabel.textContent = `更新中 ${uState.percent}%`;
      } else if (uState.status === 'downloaded') {
        topLabel.textContent = `立即安装 v${uState.latestVersion}`;
      } else if (uState.hasUpdate && uState.latestVersion) {
        topLabel.textContent = `新版本 v${uState.latestVersion}`;
      } else {
        topLabel.textContent = `v${uState.currentVersion}`;
      }
    }

    // 2. Modal version header & environment hint
    if ($('updCurrentVer')) $('updCurrentVer').textContent = `v${uState.currentVersion}`;
    if ($('updLatestVer')) {
      $('updLatestVer').textContent = uState.latestVersion ? `v${uState.latestVersion}` : '检测中...';
    }
    if ($('updEnvBadge')) $('updEnvBadge').textContent = getEnvModeLabel();

    // 3. Status headline & release notes
    const statusTextEl = $('updStatusText');
    const notesEl = $('updNotesList');
    const assetMetaEl = $('updAssetMeta');
    const info = uState.releaseInfo;

    if (statusTextEl) {
      if (uState.status === 'checking') {
        statusTextEl.textContent = '正在通过国内高速节点检测最新版本...';
      } else if (uState.status === 'error') {
        statusTextEl.textContent = `更新异常：${uState.error || '请切换线路或稍后重试'}`;
      } else if (uState.status === 'downloading') {
        statusTextEl.textContent = `正在软件内高速下载 v${uState.latestVersion}（${uState.mirrorLabel || '国内加速'}）...`;
      } else if (uState.status === 'downloaded') {
        statusTextEl.textContent = `v${uState.latestVersion} 安装包已就绪并校验通过，点击下方立即完成更新！`;
      } else if (uState.status === 'installing') {
        statusTextEl.textContent = '正在启动更新安装程序，软件将自动重启进入新版本...';
      } else if (uState.hasUpdate) {
        statusTextEl.textContent = info?.releaseName || `发现全新版本 v${uState.latestVersion}`;
      } else if (uState.status === 'up-to-date') {
        statusTextEl.textContent = `当前已是最新版本 v${uState.currentVersion}，尽情享受星海音乐！`;
      } else {
        statusTextEl.textContent = '点击「检查更新」检测 Aether Pulse 最新全平台版本';
      }
    }

    if (notesEl) {
      const notes = info?.notes || [];
      if (notes.length) {
        notesEl.innerHTML = notes
          .map((line) => `<li>${String(line).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</li>`)
          .join('');
      } else {
        notesEl.innerHTML = '<li>内置国内多节点高速镜像，支持免代理软件内检测与升级</li>';
      }
    }

    const asset = info?.recommendedAsset;
    if (assetMetaEl) {
      if (asset?.name) {
        const sizeStr = asset.size ? ` · ${formatBytes(asset.size)}` : '';
        assetMetaEl.textContent = `适配安装包：${asset.name}${sizeStr}`;
      } else {
        assetMetaEl.textContent = '';
      }
    }

    // 4. Progress bar visibility & telemetry
    const progBox = $('updProgressBox');
    const showProg = uState.status === 'downloading' || uState.status === 'downloaded';
    if (progBox) progBox.hidden = !showProg;
    if (showProg) {
      if ($('updProgressFill')) $('updProgressFill').style.width = `${uState.percent}%`;
      if ($('updProgressPct')) $('updProgressPct').textContent = `${uState.percent}%`;
      if ($('updProgressDetail')) {
        const bytesTxt = uState.total > 0
          ? `${formatBytes(uState.transferred)} / ${formatBytes(uState.total)}`
          : formatBytes(uState.transferred);
        const speedTxt = uState.speedBps > 0 ? ` · ${formatBytes(uState.speedBps)}/s` : '';
        const nodeTxt = uState.mirrorLabel ? ` · ${uState.mirrorLabel}` : '';
        $('updProgressDetail').textContent =
          uState.status === 'downloaded'
            ? `下载完成 (${bytesTxt}) · ${uState.sha256Verified ? 'SHA-256 完整性校验通过' : '安装包头校验通过'}`
            : `${bytesTxt}${speedTxt}${nodeTxt}`;
      }
    }

    // 5. Mirror selector
    const mirrorSel = $('updMirrorSelect');
    if (mirrorSel && mirrorSel.value !== uState.mirrorId) {
      mirrorSel.value = uState.mirrorId;
    }

    // 6. Primary action button state
    const primaryBtn = $('btnUpdPrimary');
    const browserBtn = $('btnUpdBrowser');
    const cancelBtn = $('btnUpdCancel');
    const recheckBtn = $('btnUpdRecheck');
    const releaseLink = $('lnkUpdRelease');

    if (releaseLink && info?.releaseUrl) {
      releaseLink.href = info.releaseUrl;
    }
    if (browserBtn) {
      const showBrowserFallback = Boolean(
        !isDesktop && uState.hasUpdate && info?.recommendedAsset?.url && uState.status !== 'installing'
      );
      browserBtn.hidden = !showBrowserFallback;
      browserBtn.classList.toggle('accent', uState.status === 'error');
    }
    if (cancelBtn) cancelBtn.hidden = uState.status !== 'downloading';
    if (recheckBtn) recheckBtn.disabled = uState.status === 'checking' || uState.status === 'downloading';

    if (primaryBtn) {
      primaryBtn.disabled = uState.status === 'checking' || uState.status === 'installing';
      if (uState.status === 'downloading') {
        primaryBtn.hidden = true;
      } else if (uState.status === 'downloaded') {
        primaryBtn.hidden = false;
        primaryBtn.textContent = isAndroidNative ? '立即安装 APK 更新' : '立即重启并安装更新';
      } else if (uState.status === 'installing') {
        primaryBtn.hidden = false;
        primaryBtn.textContent = '正在安装并重启...';
      } else if (uState.hasUpdate) {
        primaryBtn.hidden = false;
        primaryBtn.textContent =
          uState.status === 'error'
            ? '重试软件内下载'
            : canInAppInstall
              ? `立即软件内更新 v${uState.latestVersion}`
              : `国内加速下载 v${uState.latestVersion}`;
      } else {
        primaryBtn.hidden = true;
      }
    }
  }

  let bannerReturnFocusEl = null;
  let modalReturnFocusEl = null;

  function resolveUpdateFocusFallback() {
    const topBtn = $('btnUpdateCenter');
    if (topBtn && topBtn.offsetParent !== null && topBtn.getClientRects().length > 0) return topBtn;
    return $('btnTopbarMore') || null;
  }

  function restoreUpdateFocus(el) {
    const target =
      el && el.isConnected && el.getClientRects().length > 0 && el.offsetParent !== null
        ? el
        : resolveUpdateFocusFallback();
    target?.focus?.();
  }

  function showUpdateBanner() {
    if (!banner || !uState.hasUpdate) return;
    let skipped = '';
    try {
      skipped = localStorage.getItem(SKIP_VERSION_KEY) || '';
    } catch {
      // ignore
    }
    if (skipped === uState.latestVersion && !testCurrentOverride) return;
    if (
      !banner.classList.contains('show') &&
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body &&
      !banner.contains(document.activeElement)
    ) {
      bannerReturnFocusEl = document.activeElement;
    }
    if ($('updBannerTitle')) $('updBannerTitle').textContent = `发现新版本 v${uState.latestVersion}`;
    if ($('updBannerDesc')) {
      $('updBannerDesc').textContent =
        uState.releaseInfo?.notes?.[0] || '支持免登录免费无损音频库与性能优化，点击立即更新';
    }
    banner.classList.add('show');
    void banner.offsetHeight;
    const focusTarget = $('btnUpdBannerOpen');
    focusTarget?.focus?.();
    if (document.activeElement !== focusTarget) {
      setTimeout(() => {
        if (banner.classList.contains('show')) focusTarget?.focus?.();
      }, 20);
    }
  }

  function hideUpdateBanner(restoreFocus = false) {
    if (!banner?.classList.contains('show')) return;
    banner.classList.remove('show');
    const target = bannerReturnFocusEl;
    bannerReturnFocusEl = null;
    if (restoreFocus) restoreUpdateFocus(target);
  }

  function openModal({ autoCheck = false } = {}) {
    if (!modal.classList.contains('open')) {
      modalReturnFocusEl =
        document.activeElement instanceof HTMLElement &&
        document.activeElement !== document.body &&
        !banner?.contains(document.activeElement)
          ? document.activeElement
          : bannerReturnFocusEl;
    }
    hideUpdateBanner(false);
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    renderUI();
    void modal.offsetHeight;
    const focusTarget = $('btnCloseUpdateModal');
    focusTarget?.focus?.();
    if (document.activeElement !== focusTarget) {
      setTimeout(() => {
        if (modal.classList.contains('open')) focusTarget?.focus?.();
      }, 20);
    }
    if (autoCheck && (uState.status === 'idle' || uState.status === 'error')) {
      checkForUpdates({ silent: false });
    }
  }

  function closeModal(restoreFocus = true) {
    if (!modal.classList.contains('open')) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    const target = modalReturnFocusEl;
    modalReturnFocusEl = null;
    if (restoreFocus) restoreUpdateFocus(target);
  }

  function applyDesktopState(st) {
    if (!st) return;
    Object.assign(uState, {
      status: st.status || uState.status,
      currentVersion: st.currentVersion || uState.currentVersion,
      latestVersion: st.latestVersion || uState.latestVersion,
      hasUpdate: Boolean(st.hasUpdate),
      releaseInfo: st.releaseInfo || uState.releaseInfo,
      percent: Number(st.percent || 0),
      transferred: Number(st.transferred || 0),
      total: Number(st.total || 0),
      speedBps: Number(st.speedBps || 0),
      mirrorLabel: st.mirrorLabel || uState.mirrorLabel,
      sha256Verified: Boolean(st.sha256Verified),
      error: st.error || '',
    });
    renderUI();
  }

  let checkSeq = 0;

  async function checkForUpdates({ silent = true } = {}) {
    // Never clobber an active check, download, ready-to-install package, or installer launch
    if (
      uState.status === 'checking' ||
      uState.status === 'downloading' ||
      uState.status === 'installing' ||
      (silent && uState.status === 'downloaded')
    ) {
      return;
    }
    const seq = ++checkSeq;
    uState.status = 'checking';
    uState.error = '';
    renderUI();

    try {
      if (isDesktop) {
        const res = await window.aetherDesktop.updater.check(
          testCurrentOverride ? { currentVersionOverride: testCurrentOverride } : {}
        );
        if (seq !== checkSeq || uState.status === 'downloading' || uState.status === 'installing') return;
        applyDesktopState(res);
      } else {
        let curVer = testCurrentOverride || uState.currentVersion;
        if (!testCurrentOverride) {
          if (isAndroidNative && window.AetherNative?.getAppVersion) {
            curVer = window.AetherNative.getAppVersion() || curVer;
          } else if (window.AetherIOS?.getAppVersion) {
            curVer = window.AetherIOS.getAppVersion() || curVer;
          } else {
            const h = await fetch('/api/health').then((r) => r.json()).catch(() => null);
            if (h?.version) curVer = h.version;
          }
        }
        const qs = new URLSearchParams({
          current: curVer,
          platform: uState.platform,
        });
        const resp = await fetch(`/api/update/check?${qs}`);
        if (!resp.ok) throw new Error(`更新服务器响应异常 (HTTP ${resp.status})`);
        const info = await resp.json();
        if (info?.error) throw new Error(info.error);
        if (seq !== checkSeq || uState.status === 'downloading' || uState.status === 'installing') return;
        uState.currentVersion = info.currentVersion || curVer;
        uState.latestVersion = info.latestVersion || '';
        uState.hasUpdate = Boolean(info.hasUpdate);
        uState.releaseInfo = info;
        uState.status = info.hasUpdate ? 'available' : 'up-to-date';
      }

      renderUI();
      if (uState.hasUpdate) {
        if (silent && !modal.classList.contains('open')) {
          showUpdateBanner();
        }
      } else if (!silent) {
        showToast?.(`当前已是最新版本 v${uState.currentVersion}`);
      }
    } catch (err) {
      if (seq !== checkSeq || uState.status === 'downloading' || uState.status === 'installing') return;
      uState.status = 'error';
      uState.error = err?.message || '检查更新失败';
      renderUI();
      if (!silent) showToast?.(`检查更新失败: ${uState.error}`);
    }
  }

  async function startUpdateAction() {
    if (uState.status === 'downloaded') {
      if (isDesktop) {
        showToast?.('正在退出并应用新版本更新，完成后将自动重启...');
        await window.aetherDesktop.updater.install();
        return;
      }
      if (isAndroidNative) {
        const ret = window.AetherNative.installDownloadedApk();
        if (ret === 'need_permission') {
          showToast?.('请在系统设置中允许「Aether Pulse」安装应用，返回后再次点击「立即安装」');
        } else if (ret !== 'ok') {
          showToast?.(`调起系统安装器失败: ${ret}`);
        }
        return;
      }
    }

    const asset = uState.releaseInfo?.recommendedAsset;
    const rawUrl = asset?.url || uState.releaseInfo?.releaseUrl || '';
    if (!rawUrl) {
      showToast?.('未找到适配当前设备的安装包，正在打开发布页');
      window.open(uState.releaseInfo?.releaseUrl || 'https://github.com/xianmo1/aether-pulse-player/releases', '_blank', 'noopener');
      return;
    }

    if (isDesktop) {
      await window.aetherDesktop.updater.download({
        downloadUrl: rawUrl,
        assetName: asset?.name || '',
        mirrorId: uState.mirrorId,
        expectedSha256: asset?.sha256 || '',
      });
      if (uState.status === 'downloaded') {
        showToast?.(`v${uState.latestVersion} 下载完成并校验通过，点击「立即重启并安装更新」即可升级`);
      }
      return;
    }

    if (isAndroidNative) {
      const candidates = buildMirrorCandidates(rawUrl, uState.mirrorId);
      const fileName = asset?.name || `Aether-Pulse-${uState.latestVersion}.apk`;
      const expectedSize = Number(asset?.size || 0);
      const expectedSha256 = String(asset?.sha256 || '');
      uState.status = 'downloading';
      uState.percent = 0;
      uState.transferred = 0;
      uState.total = expectedSize;
      uState.sha256Verified = false;
      uState.error = '';
      renderUI();
      if (typeof window.AetherNative.startApkUpdateSecure === 'function') {
        window.AetherNative.startApkUpdateSecure(JSON.stringify(candidates), fileName, expectedSize, expectedSha256);
      } else if (typeof window.AetherNative.startApkUpdateWithSize === 'function') {
        window.AetherNative.startApkUpdateWithSize(JSON.stringify(candidates), fileName, expectedSize);
      } else {
        window.AetherNative.startApkUpdate(JSON.stringify(candidates), fileName);
      }
      return;
    }

    // iOS / HarmonyOS NEXT / Browser Web -> trigger direct accelerated download via chosen China mirror
    const finalUrl = getDownloadHref(rawUrl, uState.mirrorId);
    openExternalUrl(
      finalUrl,
      window.AetherIOS?.openExternal
        ? '正在 Safari 打开国内高速下载最新 IPA，下载后可直接在 SideStore / AltStore 覆盖安装'
        : `正在通过系统浏览器高速下载 ${asset?.name || '最新版本'}`
    );
  }

  function openExternalUrl(url, toastMsg = '') {
    if (!url) return;
    if (toastMsg) showToast?.(toastMsg);
    try {
      if (window.AetherNative?.openExternal) {
        window.AetherNative.openExternal(url);
        return;
      }
      if (window.AetherIOS?.openExternal) {
        window.AetherIOS.openExternal(url);
        return;
      }
      if (window.__AetherHarmonyHttp?.openExternal) {
        window.__AetherHarmonyHttp.openExternal(url);
        return;
      }
    } catch {
      // fall through to anchor navigation
    }
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  // Subscribe to Electron live download progress events
  if (isDesktop) {
    window.aetherDesktop.updater.onState((st) => applyDesktopState(st));
    window.aetherDesktop.updater.getState().then((st) => applyDesktopState(st)).catch(() => {});
  }

  // Subscribe to Android native APK download progress events
  window.__aetherAndroidUpdateEvent = (ev) => {
    if (!ev || typeof ev !== 'object') return;
    if (ev.status === 'cancelled') {
      uState.status = uState.hasUpdate ? 'available' : 'idle';
      uState.percent = 0;
      renderUI();
      return;
    }
    uState.status = ev.status || uState.status;
    if (ev.percent !== undefined) uState.percent = Number(ev.percent);
    if (ev.transferred !== undefined) uState.transferred = Number(ev.transferred);
    if (ev.total !== undefined) uState.total = Number(ev.total);
    if (ev.speedBps !== undefined) uState.speedBps = Number(ev.speedBps);
    if (ev.mirrorLabel) uState.mirrorLabel = ev.mirrorLabel;
    if (ev.sha256Verified !== undefined) uState.sha256Verified = Boolean(ev.sha256Verified);
    if (ev.status === 'downloading' || ev.status === 'downloaded') {
      uState.error = '';
    } else if (ev.error) {
      uState.error = ev.error;
    }
    renderUI();
    if (ev.status === 'downloaded') {
      showToast?.('✨ 新版 APK 下载完成，正在唤起系统安装界面...');
      const ret = window.AetherNative?.installDownloadedApk?.();
      if (ret === 'need_permission') {
        showToast?.('请先允许「Aether Pulse」安装未知应用，返回后再点一次「立即安装 APK 更新」');
      }
    }
  };

  // Populate mirror select options
  const mirrorSel = $('updMirrorSelect');
  if (mirrorSel) {
    mirrorSel.innerHTML = DEFAULT_MIRRORS.map(
      (m) => `<option value="${m.id}">${m.label}</option>`
    ).join('');
    mirrorSel.value = uState.mirrorId;
    mirrorSel.addEventListener('change', () => {
      uState.mirrorId = mirrorSel.value;
      try {
        localStorage.setItem(MIRROR_PREF_KEY, uState.mirrorId);
      } catch {
        // ignore
      }
    });
  }

  // Wire UI buttons
  btnTop?.addEventListener('click', () => openModal({ autoCheck: true }));
  $('btnModalCheckUpdate')?.addEventListener('click', () => {
    $('btnCloseModal')?.click();
    openModal({ autoCheck: false });
    checkForUpdates({ silent: false });
  });
  $('btnCloseUpdateModal')?.addEventListener('click', () => closeModal(true));
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal(true);
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('open')) {
      e.preventDefault();
      closeModal(true);
    } else if (e.key === 'Escape' && banner?.classList.contains('show')) {
      e.preventDefault();
      hideUpdateBanner(true);
    }
  });
  $('btnUpdRecheck')?.addEventListener('click', () => checkForUpdates({ silent: false }));
  $('btnUpdPrimary')?.addEventListener('click', startUpdateAction);
  $('btnUpdBrowser')?.addEventListener('click', () => {
    const rawUrl = uState.releaseInfo?.recommendedAsset?.url || uState.releaseInfo?.releaseUrl || '';
    if (!rawUrl) return;
    const finalUrl = getDownloadHref(rawUrl, uState.mirrorId);
    openExternalUrl(finalUrl, '正在唤起系统浏览器通过国内加速线路下载安装包...');
  });
  $('lnkUpdRelease')?.addEventListener('click', (e) => {
    if (window.AetherNative?.openExternal || window.AetherIOS?.openExternal || window.__AetherHarmonyHttp?.openExternal) {
      e.preventDefault();
      openExternalUrl($('lnkUpdRelease')?.href || 'https://github.com/xianmo1/aether-pulse-player/releases');
    }
  });
  $('btnUpdCancel')?.addEventListener('click', async () => {
    if (isDesktop) await window.aetherDesktop.updater.cancel();
    else if (isAndroidNative) window.AetherNative.cancelApkUpdate();
    uState.status = uState.hasUpdate ? 'available' : 'idle';
    uState.percent = 0;
    renderUI();
    showToast?.('已取消下载');
  });

  // Floating banner controls
  $('btnUpdBannerOpen')?.addEventListener('click', () => openModal({ autoCheck: false }));
  $('btnUpdBannerLater')?.addEventListener('click', () => hideUpdateBanner(true));
  $('btnUpdBannerSkip')?.addEventListener('click', () => {
    if (uState.latestVersion) {
      try {
        localStorage.setItem(SKIP_VERSION_KEY, uState.latestVersion);
      } catch {
        // ignore
      }
    }
    hideUpdateBanner(true);
    showToast?.(`已忽略 v${uState.latestVersion} 弹窗提醒，随时可点击顶栏版本胶囊更新`);
  });

  // Fetch initial current version quickly so top bar always displays accurate version
  (async () => {
    if (isDesktop) {
      const st = await window.aetherDesktop.updater.getState().catch(() => null);
      if (st?.currentVersion) uState.currentVersion = st.currentVersion;
    } else if (isAndroidNative && window.AetherNative?.getAppVersion) {
      uState.currentVersion = window.AetherNative.getAppVersion() || uState.currentVersion;
    } else if (window.AetherIOS?.getAppVersion) {
      uState.currentVersion = window.AetherIOS.getAppVersion() || uState.currentVersion;
    } else {
      const h = await fetch('/api/health').then((r) => r.json()).catch(() => null);
      if (h?.version) uState.currentVersion = h.version;
    }
    if (testCurrentOverride) uState.currentVersion = testCurrentOverride;
    renderUI();
  })();

  // Silent non-blocking update check shortly after launch
  setTimeout(() => {
    checkForUpdates({ silent: true });
  }, testCurrentOverride ? 900 : 3200);

  return {
    openModal,
    closeModal,
    checkNow: () => {
      openModal({ autoCheck: false });
      return checkForUpdates({ silent: false });
    },
    isOpen: () => modal.classList.contains('open'),
  };
}
