// Aether Pulse Official Website — Live Starlight Particle Engine, Liquid Glass Playground & Smart OS Release Sync
(() => {
  const REPO = 'xianmo1/aether-pulse-player';
  const FALLBACK_VERSION = 'v1.2.0';

  const toastEl = document.getElementById('siteToast');
  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  // ==================== 1. LIVE COSMIC STARLIGHT PARTICLE UNIVERSE ====================
  const canvas = document.getElementById('heroParticles');
  const ctx = canvas ? canvas.getContext('2d') : null;
  const isMobile = window.innerWidth <= 760;
  const COUNT = isMobile ? 280 : 620;
  const PALETTE = [
    [56, 232, 255],
    [138, 120, 255],
    [255, 98, 188],
    [215, 245, 255],
  ];

  let W = window.innerWidth;
  let H = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let currentUniverse = 'ring';
  let pointer = { x: W * 0.5, y: H * 0.4, active: false };
  let ripples = [];
  let beatPulse = 0;

  const particles = Array.from({ length: COUNT }, (_, i) => {
    const col = PALETTE[i % PALETTE.length];
    return {
      x: Math.random() * W,
      y: Math.random() * H,
      tx: W * 0.5,
      ty: H * 0.5,
      vx: 0,
      vy: 0,
      seed: Math.random() * Math.PI * 2,
      seed2: Math.random(),
      size: i % 19 === 0 ? 2.5 + Math.random() * 1.4 : 0.9 + Math.random() * 1.35,
      heroFlare: i % 27 === 0,
      col,
      alpha: 0.45 + Math.random() * 0.5,
    };
  });

  function resizeCanvas() {
    if (!canvas) return;
    W = window.innerWidth;
    H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function computeTarget(p, idx, t, mode) {
    const cx = W * 0.5;
    const cy = H * 0.44;
    const minDim = Math.min(W, H);
    const u = idx / COUNT;
    const a = u * Math.PI * 2 + t * 0.22 + p.seed * 0.25;

    if (mode === 'ring') {
      const r = minDim * (0.28 + 0.16 * Math.sin(p.seed * 3 + t * 0.7)) + (p.seed2 - 0.5) * 90;
      return { x: cx + Math.cos(a) * r * 1.35, y: cy + Math.sin(a) * r * 0.68 };
    }
    if (mode === 'galaxy') {
      const arm = idx % 3;
      const dist = Math.pow(p.seed2, 0.72) * minDim * 0.58;
      const theta = arm * ((Math.PI * 2) / 3) + dist * 0.011 - t * 0.35 + (p.seed - 3.14) * 0.22;
      return { x: cx + Math.cos(theta) * dist * 1.25, y: cy + Math.sin(theta) * dist * 0.72 };
    }
    if (mode === 'helix') {
      const strand = idx % 2 === 0 ? 1 : -1;
      const x = (u - 0.5) * W * 0.92 + cx;
      const wave = Math.sin(u * 12 + t * 1.4) * minDim * 0.2 * strand;
      const spread = (p.seed2 - 0.5) * 44;
      return { x, y: cy + wave + spread };
    }
    if (mode === 'aurora') {
      const x = (u * 1.1 - 0.05) * W;
      const ribbon = Math.sin(u * 7 + t * 0.9 + (idx % 3)) * minDim * 0.18 + Math.cos(u * 3 - t * 0.5) * 55;
      return { x, y: cy + ribbon + (p.seed2 - 0.5) * 140 };
    }
    if (mode === 'warp') {
      const ang = p.seed * 2;
      const prog = ((p.seed2 + t * 0.18) % 1);
      const r = Math.pow(prog, 1.6) * Math.max(W, H) * 0.72;
      return { x: cx + Math.cos(ang) * r, y: cy + Math.sin(ang) * r * 0.75 };
    }
    if (mode === 'lens') {
      const ringR = minDim * (0.19 + (idx % 4) * 0.085);
      const ang = a * (idx % 2 === 0 ? 1 : -0.8);
      return { x: cx + Math.cos(ang) * ringR * 1.15, y: cy + Math.sin(ang) * ringR };
    }
    if (mode === 'wings') {
      const s = u * Math.PI * 2;
      const scale = minDim * 0.34;
      const bx = Math.sin(s) * (Math.exp(Math.cos(s)) - 2 * Math.cos(4 * s)) * 0.32;
      const by = -Math.cos(s) * (Math.exp(Math.cos(s)) - 2 * Math.cos(4 * s)) * 0.28;
      const flutter = 1 + Math.sin(t * 2.2) * 0.06;
      return { x: cx + bx * scale * flutter + (p.seed2 - 0.5) * 28, y: cy + by * scale + (p.seed - 3.14) * 8 };
    }
    // bloom
    const petals = 6;
    const ang = u * Math.PI * 2 + t * 0.16;
    const r = minDim * (0.14 + 0.3 * Math.abs(Math.cos(petals * ang * 0.5 + t * 0.3))) + (p.seed2 - 0.5) * 45;
    return { x: cx + Math.cos(ang) * r * 1.18, y: cy + Math.sin(ang) * r * 0.92 };
  }

  function triggerRipple(x = W * 0.5, y = H * 0.44, strength = 1.0) {
    beatPulse = Math.min(1.4, beatPulse + 0.85 * strength);
    ripples.push({ x, y, r: 18, maxR: Math.min(W, H) * 0.55, alpha: 0.45 * strength });
    if (ripples.length > 5) ripples.shift();
    for (const p of particles) {
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 360) {
        const push = (1 - d / 360) * 6.5 * strength;
        p.vx += (dx / d) * push;
        p.vy += (dy / d) * push;
      }
    }
  }

  let frames = 0;
  let lastFpsTs = performance.now();
  const fpsEl = document.getElementById('fpsCounter');

  function animate(now) {
    if (!ctx) return;
    const t = now * 0.001;
    beatPulse *= 0.93;

    ctx.clearRect(0, 0, W, H);

    // Draw smooth concentric liquid beat ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.r += 4.2;
      rp.alpha *= 0.965;
      if (rp.alpha < 0.01 || rp.r > rp.maxR) {
        ripples.splice(i, 1);
        continue;
      }
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(98, 232, 255, ${rp.alpha.toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Crisp pinpoint cosmic starlight particles
    const swell = 1 + beatPulse * 0.09;
    for (let i = 0; i < COUNT; i++) {
      const p = particles[i];
      const tgt = computeTarget(p, i, t, currentUniverse);
      const tx = W * 0.5 + (tgt.x - W * 0.5) * swell;
      const ty = H * 0.44 + (tgt.y - H * 0.44) * swell;

      p.vx = (p.vx + (tx - p.x) * 0.022) * 0.86;
      p.vy = (p.vy + (ty - p.y) * 0.022) * 0.86;

      if (pointer.active) {
        const dx = p.x - pointer.x;
        const dy = p.y - pointer.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 4 && dist < 170) {
          const f = (1 - dist / 170) * 1.5;
          p.vx += (-dy / dist) * f * 0.9 + (dx / dist) * f * 0.4;
          p.vy += (dx / dist) * f * 0.9 + (dy / dist) * f * 0.4;
        }
      }

      p.x += p.vx;
      p.y += p.vy;

      const [r, g, b] = p.col;
      const twinkle = 0.78 + 0.22 * Math.sin(t * 2.4 + p.seed * 5);
      const a = Math.min(1, p.alpha * twinkle * (1 + beatPulse * 0.25));
      const sz = p.size * (1 + beatPulse * 0.18);

      // Soft aura + pinpoint core
      ctx.fillStyle = `rgba(${r},${g},${b},${(a * 0.28).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, sz * 2.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, sz * 0.75, 0, Math.PI * 2);
      ctx.fill();

      // Subtle 4-point diamond hero starlight flare
      if (p.heroFlare) {
        const len = sz * 5.2;
        ctx.strokeStyle = `rgba(${r},${g},${b},${(a * 0.55).toFixed(3)})`;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(p.x - len, p.y); ctx.lineTo(p.x + len, p.y);
        ctx.moveTo(p.x, p.y - len); ctx.lineTo(p.x, p.y + len);
        ctx.stroke();
      }
    }

    frames++;
    if (now - lastFpsTs >= 700) {
      const fps = Math.min(120, Math.round((frames * 1000) / (now - lastFpsTs)));
      if (fpsEl) fpsEl.textContent = `${fps} FPS · STARLIGHT`;
      frames = 0;
      lastFpsTs = now;
    }

    requestAnimationFrame(animate);
  }

  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('pointermove', (e) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.active = true;

    // Gentle 3D tilt on Hero Dual Device Showcase
    const stage = document.getElementById('deviceStage');
    if (stage && window.innerWidth > 900) {
      const nx = (e.clientX / W - 0.5) * 6;
      const ny = (e.clientY / H - 0.5) * -4;
      const mac = stage.querySelector('.mac-frame');
      const iphone = stage.querySelector('.iphone-frame');
      if (mac) mac.style.transform = `rotateY(${nx.toFixed(2)}deg) rotateX(${ny.toFixed(2)}deg)`;
      if (iphone) iphone.style.transform = `translate3d(${(-nx * 2.2).toFixed(1)}px, ${(ny * 1.8).toFixed(1)}px, 30px) rotateY(${(nx * 1.3).toFixed(2)}deg)`;
    }
  });
  window.addEventListener('click', (e) => {
    if (e.target.closest('a, button, input')) return;
    triggerRipple(e.clientX, e.clientY, 0.9);
  });
  requestAnimationFrame(animate);

  // ==================== 2. PLAYGROUND CONTROLS (UNIVERSE + LIQUID GLASS) ====================
  const LYRIC_LINES = [
    ['每一记鼓点都化作漫天通透星芒', 'Every beat blooms into 89,000 luminous starlight particles'],
    ['网易云 · QQ · 酷狗，三平台曲库合一', 'NetEase, QQ Music & KuGou unified in one zero-config engine'],
    ['清透、标准、雾面，液态玻璃随心折射', 'Clear, Standard & Tinted Apple Liquid Glass in real time'],
    ['整张专辑与自建歌单，手机直连即刻开听', 'Full-album playback & custom playlists directly on your phone'],
  ];
  let lyricIdx = 0;
  setInterval(() => {
    lyricIdx = (lyricIdx + 1) % LYRIC_LINES.length;
    const act = document.getElementById('lyricActive');
    const sub = document.getElementById('lyricSub');
    if (act) act.textContent = LYRIC_LINES[lyricIdx][0];
    if (sub) sub.textContent = LYRIC_LINES[lyricIdx][1];
  }, 4200);

  document.getElementById('universePills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.ctrl-pill');
    if (!btn) return;
    currentUniverse = btn.dataset.universe;
    document.querySelectorAll('#universePills .ctrl-pill').forEach((b) => b.classList.toggle('active', b === btn));
    triggerRipple(W * 0.5, H * 0.44, 1.15);
    showToast(`粒子宇宙已切换：${btn.textContent.trim()}`);
  });

  document.getElementById('btnTriggerBeat')?.addEventListener('click', () => {
    triggerRipple(W * 0.5, H * 0.44, 1.35);
  });

  const strengthRange = document.getElementById('strengthRange');
  const opacityRange = document.getElementById('opacityRange');
  const strengthOut = document.getElementById('strengthOut');
  const opacityOut = document.getElementById('opacityOut');

  function applyLiquidGlass(strength, opacity, mode) {
    const s = Math.max(15, Math.min(100, Number(strength)));
    const o = Math.max(10, Math.min(85, Number(opacity)));
    const blurPx = Math.round(10 + s * 0.34);
    const satPct = Math.round(125 + s * 1.1);
    const bgAlpha = (0.14 + (o / 100) * 0.72).toFixed(3);
    const hoverAlpha = Math.min(0.92, Number(bgAlpha) + 0.08).toFixed(3);
    const borderAlpha = (0.14 + (s / 100) * 0.24).toFixed(3);
    const hiAlpha = (0.16 + (s / 100) * 0.36).toFixed(3);

    const root = document.documentElement.style;
    root.setProperty('--glass-blur', `${blurPx}px`);
    root.setProperty('--glass-sat', `${satPct}%`);
    root.setProperty('--glass-bg', `rgba(14, 21, 44, ${bgAlpha})`);
    root.setProperty('--glass-bg-hover', `rgba(22, 32, 64, ${hoverAlpha})`);
    root.setProperty('--glass-border', `rgba(255, 255, 255, ${borderAlpha})`);
    root.setProperty('--glass-highlight', `rgba(255, 255, 255, ${hiAlpha})`);

    if (strengthRange) strengthRange.value = String(s);
    if (opacityRange) opacityRange.value = String(o);
    if (strengthOut) strengthOut.textContent = `${s}%`;
    if (opacityOut) opacityOut.textContent = `${o}%`;

    if (mode) {
      document.querySelectorAll('#glassPresets .ctrl-pill').forEach((b) => {
        b.classList.toggle('active', b.dataset.mode === mode);
      });
    }
  }

  document.getElementById('glassPresets')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.ctrl-pill');
    if (!btn) return;
    const map = {
      clear: { s: 42, o: 16, name: '清透 Clear' },
      balanced: { s: 58, o: 38, name: '标准 Standard' },
      tinted: { s: 88, o: 68, name: '雾面 Tinted' },
    };
    const cfg = map[btn.dataset.mode];
    if (cfg) {
      applyLiquidGlass(cfg.s, cfg.o, btn.dataset.mode);
      showToast(`液态玻璃风格已切换：${cfg.name}`);
    }
  });
  strengthRange?.addEventListener('input', () => applyLiquidGlass(strengthRange.value, opacityRange.value, 'custom'));
  opacityRange?.addEventListener('input', () => applyLiquidGlass(strengthRange.value, opacityRange.value, 'custom'));

  // ==================== 3. DOWNLOAD ACCELERATION MIRRORS & SMART OS DETECTION ====================
  const DOWNLOAD_ROUTES = {
    ghproxy: { label: '🇨🇳 国内加速 1（gh-proxy）', prefix: 'https://gh-proxy.com/' },
    edgeone: { label: '🇨🇳 腾讯 EdgeOne 节点', prefix: 'https://edgeone.gh-proxy.com/' },
    hk: { label: '🇭🇰 香港高速节点', prefix: 'https://hk.gh-proxy.com/' },
    ghfast: { label: '⚡ 备用加速（ghfast）', prefix: 'https://ghfast.top/' },
    ddlc: { label: '⚡ 备用加速 2（ddlc）', prefix: 'https://gh.ddlc.top/' },
    direct: { label: '🌐 GitHub 官方原源', prefix: '' },
  };

  function isLikelyMainlandChina() {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      const lang = (navigator.language || '').toLowerCase();
      return /shanghai|chongqing|harbin|urumqi|beijing/i.test(tz) || lang === 'zh-cn';
    } catch {
      return true;
    }
  }

  let activeRouteKey = (() => {
    try {
      const saved = localStorage.getItem('aether_site_dl_route');
      if (saved && DOWNLOAD_ROUTES[saved]) return saved;
    } catch {}
    return isLikelyMainlandChina() ? 'ghproxy' : 'direct';
  })();
  let currentVersionTag = FALLBACK_VERSION;

  // Store canonical raw GitHub URLs on all asset buttons once
  document.querySelectorAll('[data-asset]').forEach((el) => {
    if (!el.dataset.rawUrl) el.dataset.rawUrl = el.getAttribute('href') || '';
  });

  function buildRouteUrl(rawUrl, routeKey = activeRouteKey) {
    const cfg = DOWNLOAD_ROUTES[routeKey] || DOWNLOAD_ROUTES.direct;
    return cfg.prefix ? `${cfg.prefix}${rawUrl}` : rawUrl;
  }

  function detectOS() {
    const ua = navigator.userAgent || '';
    const plat = navigator.platform || '';
    if (/iPhone|iPad|iPod/i.test(ua) || (/Mac/i.test(plat) && navigator.maxTouchPoints > 1)) return 'ios';
    if (/HarmonyOS|HMSCore/i.test(ua)) return 'android';
    if (/Android/i.test(ua)) return 'android';
    if (/Mac/i.test(ua) || /Mac/i.test(plat)) return 'macos';
    if (/Win/i.test(ua) || /Win/i.test(plat)) return 'windows';
    return 'windows';
  }

  const userOS = detectOS();
  const osRecCard = document.querySelector(`.dl-card[data-os="${userOS}"]`);
  if (osRecCard) {
    osRecCard.classList.add('recommended');
    const badge = osRecCard.querySelector('.dl-rec-badge');
    if (badge) badge.hidden = false;
  }

  const smartBtn = document.getElementById('smartDownloadBtn');
  const smartLabel = document.getElementById('smartDownloadLabel');
  const osPrimaryAsset = {
    windows: { sel: '[data-asset="win-setup"]', label: '免费下载 Windows x64 安装版' },
    macos: { sel: '[data-asset="mac-arm64-dmg"]', label: '免费下载 macOS (M1–M4) DMG' },
    android: { sel: '[data-asset="android-apk"]', label: '下载 Android & 鸿蒙直装 APK' },
    ios: { sel: '[data-asset="ios-ipa"]', label: '下载 iOS 原生直连 IPA' },
  };

  function syncSmartCta(verTag = currentVersionTag) {
    currentVersionTag = verTag;
    const info = osPrimaryAsset[userOS] || osPrimaryAsset.windows;
    const linkEl = document.querySelector(info.sel);
    if (smartBtn && linkEl) smartBtn.href = linkEl.href;
    const suffix = activeRouteKey === 'direct' ? verTag : `${verTag} · 国内加速`;
    if (smartLabel) smartLabel.textContent = `${info.label} (${suffix})`;
  }

  function applyDownloadRoute(routeKey, { announce = false } = {}) {
    if (!DOWNLOAD_ROUTES[routeKey]) return;
    activeRouteKey = routeKey;
    try { localStorage.setItem('aether_site_dl_route', routeKey); } catch {}
    document.querySelectorAll('[data-asset]').forEach((el) => {
      if (el.dataset.rawUrl) el.href = buildRouteUrl(el.dataset.rawUrl, routeKey);
    });
    document.querySelectorAll('#routePills .ctrl-pill').forEach((b) => {
      b.classList.toggle('active', b.dataset.route === routeKey);
    });
    const stEl = document.getElementById('routeStatusText');
    if (stEl) stEl.textContent = `当前下载线路：${DOWNLOAD_ROUTES[routeKey].label}`;
    syncSmartCta(currentVersionTag);
    if (announce) showToast(`已切换至：${DOWNLOAD_ROUTES[routeKey].label}`);
  }

  document.getElementById('routePills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.ctrl-pill');
    if (btn?.dataset.route) applyDownloadRoute(btn.dataset.route, { announce: true });
  });

  // Real-time browser latency probe across all mirror routes
  document.getElementById('btnPingRoutes')?.addEventListener('click', async () => {
    const btn = document.getElementById('btnPingRoutes');
    if (btn) btn.textContent = '测速中...';
    const probeTarget = 'https://raw.githubusercontent.com/xianmo1/aether-pulse-player/main/package.json';
    const results = [];
    await Promise.all(
      Object.entries(DOWNLOAD_ROUTES).map(async ([key, cfg]) => {
        const pill = document.querySelector(`#routePills .ctrl-pill[data-route="${key}"]`);
        const t0 = performance.now();
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 5000);
        try {
          await fetch(`${cfg.prefix}${probeTarget}?_t=${Date.now()}`, { mode: 'no-cors', cache: 'no-store', signal: ctrl.signal });
          clearTimeout(timer);
          const ms = Math.round(performance.now() - t0);
          results.push({ key, ms });
          if (pill) {
            pill.querySelector('.ms-tag')?.remove();
            const sp = document.createElement('span');
            sp.className = 'ms-tag';
            sp.textContent = `${ms}ms`;
            pill.appendChild(sp);
          }
        } catch {
          clearTimeout(timer);
          if (pill) {
            pill.querySelector('.ms-tag')?.remove();
            const sp = document.createElement('span');
            sp.className = 'ms-tag';
            sp.style.color = '#fda4af';
            sp.textContent = '超时';
            pill.appendChild(sp);
          }
        }
      })
    );
    if (btn) btn.textContent = '重新测速';
    results.sort((a, b) => a.ms - b.ms);
    if (results.length > 0) {
      applyDownloadRoute(results[0].key);
      showToast(`✅ 已自动切换至最快节点：${DOWNLOAD_ROUTES[results[0].key].label} (${results[0].ms}ms)`);
    } else {
      showToast('测速未收到响应，请手动切换线路或检查网络');
    }
  });

  applyDownloadRoute(activeRouteKey);

  function switchGuide(key) {
    document.querySelectorAll('#guideTabs .guide-tab').forEach((t) => t.classList.toggle('active', t.dataset.guide === key));
    document.querySelectorAll('.guide-pane').forEach((p) => p.classList.toggle('active', p.dataset.pane === key));
  }
  switchGuide(userOS);

  document.getElementById('guideTabs')?.addEventListener('click', (e) => {
    const tab = e.target.closest('.guide-tab');
    if (tab) switchGuide(tab.dataset.guide);
  });
  document.querySelectorAll('[data-jump-guide]').forEach((a) => {
    a.addEventListener('click', () => switchGuide(a.dataset.jumpGuide));
  });

  document.querySelectorAll('.copy-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const text = btn.dataset.copy || '';
      try {
        await navigator.clipboard.writeText(text);
        showToast('✅ 命令已复制到剪贴板');
      } catch {
        showToast('请手动选中并复制上方命令');
      }
    });
  });

  // ==================== 4. AUTO-SYNC LATEST GITHUB RELEASE LINKS ====================
  fetch(`https://api.github.com/repos/${REPO}/releases/latest`)
    .then((r) => (r.ok ? r.json() : null))
    .then((rel) => {
      if (!rel?.tag_name || !Array.isArray(rel.assets) || rel.assets.length === 0) return;
      const tag = rel.tag_name;
      const navVer = document.getElementById('navVersion');
      const dlTag = document.getElementById('dlVersionTag');
      if (navVer) navVer.textContent = tag;
      if (dlTag) dlTag.textContent = tag;

      const findAsset = (re) => rel.assets.find((a) => re.test(a.name));
      const mappings = [
        ['win-setup', /Setup-.*\.exe$/i],
        ['win-portable', /Portable-.*\.exe$/i],
        ['mac-arm64-dmg', /mac-arm64\.dmg$/i],
        ['mac-arm64-zip', /mac-arm64\.zip$/i],
        ['mac-x64-dmg', /mac-x64\.dmg$/i],
        ['android-apk', /Android-HarmonyOS-.*\.apk$/i],
        ['ios-ipa', /iOS-.*\.ipa$/i],
        ['harmony-zip', /HarmonyOS-NEXT-Project-.*\.zip$/i],
      ];
      for (const [key, re] of mappings) {
        const asset = findAsset(re);
        const el = document.querySelector(`[data-asset="${key}"]`);
        if (asset?.browser_download_url && el) {
          el.dataset.rawUrl = asset.browser_download_url;
          el.href = buildRouteUrl(asset.browser_download_url, activeRouteKey);
        }
      }
      syncSmartCta(tag);
    })
    .catch(() => {
      // keep verified v1.2.0 fallback links
    });
})();
