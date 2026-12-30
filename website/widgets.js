// Aether Pulse Website 2.0 — Interactive Widgets
// 1. Breathing Particle Typography Stats (89K+ / 473 / 6 — particles spell numbers & scatter on hover!)
// 2. Download Ceremony Overlay (Particles morph into Platform Icon -> Star-Trail Arc -> "欢迎来到星云")
// 3. v1.7 9:16 Lyric Video Community Wall (Real exported GIF + 4 live real-time Canvas 9:16 demos)
// 4. Synced Changelog Timeline (v1.7.0..v1.0.0) & Interactive FAQ Accordion

// Cross-browser rounded-rect helper (avoids Safari <16 / older WebView ctx.roundRect TypeError)
function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

// ==================== 1. BREATHING PARTICLE STATS ====================
export class BreathingParticleStat {
  constructor(canvas, { text, accent = '#52dbff', accent2 = '#9473ff' }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.text = text;
    this.accent = accent;
    this.accent2 = accent2;
    this.W = 280;
    this.H = 124;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.particles = [];
    this.mouse = { x: -999, y: -999, inside: false };
    this.time = Math.random() * 10;
    this.visible = true;

    this._buildTextParticles();
    this._bindEvents();
  }

  _buildTextParticles() {
    const W = this.W;
    const H = this.H;
    this.canvas.width = Math.round(W * this.dpr);
    this.canvas.height = Math.round(H * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    const octx = off.getContext('2d');
    octx.clearRect(0, 0, W, H);
    octx.fillStyle = '#ffffff';
    octx.font = '800 66px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif';
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';
    octx.fillText(this.text, W / 2, H / 2 + 2);

    const img = octx.getImageData(0, 0, W, H).data;
    const step = 3;
    this.particles = [];
    for (let y = 0; y < H; y += step) {
      for (let x = 0; x < W; x += step) {
        const a = img[(y * W + x) * 4 + 3];
        if (a > 110) {
          this.particles.push({
            tx: x,
            ty: y,
            x: x + (Math.random() - 0.5) * 90,
            y: y + (Math.random() - 0.5) * 60,
            vx: 0,
            vy: 0,
            sz: 1.2 + Math.random() * 1.15,
            phase: Math.random() * Math.PI * 2,
            mix: x / W,
          });
        }
      }
    }
  }

  _bindEvents() {
    const updatePos = (clientX, clientY) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.x = ((clientX - rect.left) / Math.max(1, rect.width)) * this.W;
      this.mouse.y = ((clientY - rect.top) / Math.max(1, rect.height)) * this.H;
      this.mouse.inside = true;
    };
    this.canvas.addEventListener('pointermove', (e) => updatePos(e.clientX, e.clientY));
    this.canvas.addEventListener('pointerenter', (e) => updatePos(e.clientX, e.clientY));
    this.canvas.addEventListener('pointerleave', () => {
      this.mouse.inside = false;
      this.mouse.x = -999;
      this.mouse.y = -999;
    });
    this.canvas.addEventListener('pointerdown', (e) => {
      updatePos(e.clientX, e.clientY);
      // Scatter burst on click!
      for (const p of this.particles) {
        const dx = p.x - this.mouse.x;
        const dy = p.y - this.mouse.y;
        const d = Math.max(6, Math.hypot(dx, dy));
        const force = Math.min(14, 180 / d);
        p.vx += (dx / d) * force + (Math.random() - 0.5) * 3;
        p.vy += (dy / d) * force + (Math.random() - 0.5) * 3;
      }
    });
  }

  setColors(hexA, hexB) {
    this.accent = hexA;
    this.accent2 = hexB;
  }

  render(dt, beat = 0) {
    if (!this.visible) return;
    this.time += dt;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.W, this.H);

    const mx = this.mouse.x;
    const my = this.mouse.y;
    const repelR = 54;

    for (const p of this.particles) {
      // Gentle breathing oscillation around home position
      const breathX = Math.sin(this.time * 1.9 + p.phase) * (1.2 + beat * 2.2);
      const breathY = Math.cos(this.time * 1.6 + p.phase) * (1.2 + beat * 2.2);
      const hx = p.tx + breathX;
      const hy = p.ty + breathY;

      if (this.mouse.inside) {
        const dx = p.x - mx;
        const dy = p.y - my;
        const d2 = dx * dx + dy * dy;
        if (d2 < repelR * repelR && d2 > 0.1) {
          const d = Math.sqrt(d2);
          const push = (1 - d / repelR) * 5.6;
          p.vx += (dx / d) * push;
          p.vy += (dy / d) * push;
        }
      }

      // Elastic spring back to glyph target
      p.vx += (hx - p.x) * 0.10;
      p.vy += (hy - p.y) * 0.10;
      p.vx *= 0.80;
      p.vy *= 0.80;
      p.x += p.vx;
      p.y += p.vy;

      const speed = Math.min(1, Math.hypot(p.vx, p.vy) / 5);
      ctx.fillStyle = p.mix < 0.5 ? this.accent : this.accent2;
      ctx.globalAlpha = 0.68 + 0.30 * Math.sin(this.time * 2.6 + p.phase) * 0.5 + speed * 0.3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.sz * (1 + speed * 0.45 + beat * 0.18), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

// ==================== 2. DOWNLOAD CEREMONY CONTROLLER ====================
function samplePlatformShape(platform, W, H, count = 680) {
  const off = document.createElement('canvas');
  off.width = W;
  off.height = H;
  const ctx = off.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  const cx = W / 2;
  const cy = H / 2 - 14;
  const s = Math.min(W, H) * 0.22;

  if (platform === 'windows') {
    const gap = s * 0.14;
    const cell = s * 0.86;
    ctx.fillRect(cx - cell - gap / 2, cy - cell - gap / 2, cell, cell);
    ctx.fillRect(cx + gap / 2, cy - cell - gap / 2, cell, cell);
    ctx.fillRect(cx - cell - gap / 2, cy + gap / 2, cell, cell);
    ctx.fillRect(cx + gap / 2, cy + gap / 2, cell, cell);
  } else if (platform === 'macos' || platform === 'ios') {
    // Sleek iconic apple silhouette
    ctx.beginPath();
    ctx.arc(cx - s * 0.28, cy + s * 0.08, s * 0.56, 0, Math.PI * 2);
    ctx.arc(cx + s * 0.28, cy + s * 0.08, s * 0.56, 0, Math.PI * 2);
    ctx.fill();
    // Leaf
    ctx.beginPath();
    ctx.ellipse(cx + s * 0.14, cy - s * 0.68, s * 0.26, s * 0.13, -0.7, 0, Math.PI * 2);
    ctx.fill();
    // Classic bite cutout
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(cx + s * 0.82, cy + s * 0.02, s * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  } else if (platform === 'android') {
    // Android dome head + antennas
    ctx.beginPath();
    ctx.arc(cx, cy + s * 0.25, s * 0.78, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = s * 0.14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.36, cy - s * 0.32);
    ctx.lineTo(cx - s * 0.62, cy - s * 0.76);
    ctx.moveTo(cx + s * 0.36, cy - s * 0.32);
    ctx.lineTo(cx + s * 0.62, cy - s * 0.76);
    ctx.stroke();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(cx - s * 0.30, cy - s * 0.06, s * 0.10, 0, Math.PI * 2);
    ctx.arc(cx + s * 0.30, cy - s * 0.06, s * 0.10, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  } else if (platform === 'linux') {
    // Crisp terminal prompt >_
    ctx.lineWidth = s * 0.18;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.65, cy - s * 0.45);
    ctx.lineTo(cx - s * 0.05, cy);
    ctx.lineTo(cx - s * 0.65, cy + s * 0.45);
    ctx.moveTo(cx + s * 0.08, cy + s * 0.42);
    ctx.lineTo(cx + s * 0.72, cy + s * 0.42);
    ctx.stroke();
  } else {
    // HarmonyOS luminous double halo
    ctx.lineWidth = s * 0.18;
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.68, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = s * 0.10;
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.36, 0, Math.PI * 2);
    ctx.stroke();
  }

  return sampleOpaquePixels(off, count);
}

function sampleBannerText(text, W, H, count = 680) {
  const off = document.createElement('canvas');
  off.width = W;
  off.height = H;
  const ctx = off.getContext('2d');
  ctx.fillStyle = '#ffffff';
  const fontSize = Math.max(36, Math.min(68, Math.floor(W / 8.5)));
  ctx.font = `800 ${fontSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, W / 2, H / 2 - 12);
  return sampleOpaquePixels(off, count);
}

function sampleOpaquePixels(off, count) {
  const W = off.width;
  const H = off.height;
  const data = off.getContext('2d').getImageData(0, 0, W, H).data;
  const coords = [];
  const step = 3;
  for (let y = 0; y < H; y += step) {
    for (let x = 0; x < W; x += step) {
      if (data[(y * W + x) * 4 + 3] > 120) coords.push([x, y]);
    }
  }
  const out = [];
  if (!coords.length) {
    for (let i = 0; i < count; i++) out.push([W / 2, H / 2]);
    return out;
  }
  for (let i = 0; i < count; i++) {
    out.push(coords[Math.floor((i / count) * coords.length)]);
  }
  return out;
}

export class DownloadCeremony {
  constructor(overlayEl) {
    this.overlay = overlayEl;
    this.canvas = overlayEl?.querySelector('#ceremonyCanvas');
    this.ctx = this.canvas?.getContext('2d');
    this.titleEl = overlayEl?.querySelector('#ceremonyTitle');
    this.subEl = overlayEl?.querySelector('#ceremonySub');
    this.shaEl = overlayEl?.querySelector('#ceremonySha');
    this.tipEl = overlayEl?.querySelector('#ceremonyTip');
    this.directLink = overlayEl?.querySelector('#ceremonyDirectLink');
    this.closeBtn = overlayEl?.querySelector('#btnCloseCeremony');

    this.raf = null;
    this.active = false;
    this.particles = [];
    this.W = 680;
    this.H = 340;
    this.phase = 'gather'; // gather -> trail -> welcome
    this.elapsed = 0;
    this.palette = ['#52dbff', '#9473ff', '#f580db'];

    this.closeBtn?.addEventListener('click', () => this.close());
    this.overlay?.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });
  }

  setPalette(hexArr) {
    if (Array.isArray(hexArr) && hexArr.length >= 3) this.palette = hexArr;
  }

  launch({ platform = 'windows', label = '', url = '', routeLabel = '', sha256 = '', tip = '' }) {
    if (!this.overlay || !this.canvas || !this.ctx) {
      if (url) window.open(url, '_blank', 'noopener');
      return;
    }

    this._returnFocusEl =
      document.activeElement instanceof HTMLElement && document.activeElement !== document.body
        ? document.activeElement
        : null;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rectW = Math.min(680, Math.max(300, window.innerWidth - 56));
    const rectH = Math.min(340, Math.max(220, Math.round(rectW * 0.5)));
    this.W = rectW;
    this.H = rectH;
    this.canvas.width = Math.round(rectW * dpr);
    this.canvas.height = Math.round(rectH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const N = 640;
    this.iconTargets = samplePlatformShape(platform, rectW, rectH, N);
    this.welcomeTargets = sampleBannerText('欢迎来到星云', rectW, rectH, N);

    this.particles = Array.from({ length: N }, (_, i) => {
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.max(rectW, rectH) * (0.45 + Math.random() * 0.4);
      return {
        x: rectW / 2 + Math.cos(ang) * rad,
        y: rectH / 2 + Math.sin(ang) * rad,
        vx: 0,
        vy: 0,
        sz: 1.3 + Math.random() * 1.6,
        col: this.palette[i % this.palette.length],
        phase: Math.random() * Math.PI * 2,
      };
    });

    if (this.titleEl) this.titleEl.textContent = `星轨启程 · ${label || 'Aether Pulse'}`;
    if (this.subEl) this.subEl.textContent = `正在通过「${routeLabel || '高速节点'}」为您拉起官方下载...`;
    if (this.shaEl) {
      this.shaEl.textContent = sha256 ? `SHA-256: ${sha256.slice(0, 24)}…` : '已附带官方 SHA256SUMS.txt 完整性校验';
    }
    if (this.tipEl) this.tipEl.textContent = tip || '下载完成后直接安装即可畅享液态玻璃与 89K+ 星芒声场。';
    if (this.directLink && url) {
      this.directLink.href = url;
    }

    this.overlay.classList.add('open');
    this.overlay.setAttribute('aria-hidden', 'false');
    this.active = true;
    void this.overlay.offsetHeight;
    this.closeBtn?.focus?.();
    if (document.activeElement !== this.closeBtn) {
      setTimeout(() => {
        if (this.active) this.closeBtn?.focus?.();
      }, 20);
    }
    this.elapsed = 0;
    this.downloadTriggered = false;
    this._welcomeAnnounced = false;
    this.downloadUrl = url;

    cancelAnimationFrame(this.raf);
    const reducedMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    if (reducedMotion) {
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        const [tx, ty] = this.welcomeTargets[i];
        p.x = tx;
        p.y = ty;
        p.vx = 0;
        p.vy = 0;
      }
      this.elapsed = 1.65;
      this._render(0);
      return;
    }
    let last = performance.now();
    const step = (now) => {
      if (!this.active) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this._render(dt);
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  _render(dt) {
    this.elapsed += dt;
    const ctx = this.ctx;
    const W = this.W;
    const H = this.H;

    ctx.fillStyle = 'rgba(6, 10, 24, 0.26)';
    ctx.fillRect(0, 0, W, H);

    // Timeline:
    // 0.0s .. 1.6s: Particles converge into platform icon + Star-Trail progress arc sweeps 0 -> 100%
    // 1.35s: Trigger actual browser download smoothly
    // 1.65s+: Explosive starlight morph into "欢迎来到星云"!
    const progress = Math.min(1, this.elapsed / 1.55);
    const isWelcome = this.elapsed >= 1.65;

    if (!this.downloadTriggered && this.elapsed >= 0.95 && this.downloadUrl) {
      this.downloadTriggered = true;
      const a = document.createElement('a');
      a.href = this.downloadUrl;
      a.rel = 'noopener';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => a.remove(), 1200);
    }

    if (isWelcome && this.subEl && !this._welcomeAnnounced) {
      this._welcomeAnnounced = true;
      this.subEl.textContent = '下载已启动 · 欢迎来到星云（若浏览器未自动弹窗，点击下方备用直链）';
    }

    const targets = isWelcome ? this.welcomeTargets : this.iconTargets;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const [tx, ty] = targets[i];
      const wobble = isWelcome ? 0.6 : 1.0;
      const gx = tx + Math.sin(this.elapsed * 3.2 + p.phase) * wobble;
      const gy = ty + Math.cos(this.elapsed * 2.8 + p.phase) * wobble;
      const stiffness = isWelcome ? 0.11 : 0.13;
      p.vx = (p.vx + (gx - p.x) * stiffness) * 0.78;
      p.vy = (p.vy + (gy - p.y) * stiffness) * 0.78;
      p.x += p.vx;
      p.y += p.vy;

      ctx.fillStyle = p.col;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.sz, 0, Math.PI * 2);
      ctx.fill();
    }

    // Star-Trail Progress Bar at bottom of canvas
    const barW = W * 0.68;
    const barX = (W - barW) / 2;
    const barY = H - 28;
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(barX, barY);
    ctx.lineTo(barX + barW, barY);
    ctx.stroke();

    const grad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
    grad.addColorStop(0, this.palette[0]);
    grad.addColorStop(0.5, this.palette[1]);
    grad.addColorStop(1, this.palette[2]);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(barX, barY);
    ctx.lineTo(barX + barW * progress, barY);
    ctx.stroke();

    // Glowing comet head at tip of star trail
    const headX = barX + barW * progress;
    const rg = ctx.createRadialGradient(headX, barY, 1, headX, barY, 14);
    rg.addColorStop(0, '#ffffff');
    rg.addColorStop(0.35, this.palette[0]);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(headX, barY, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  close(restoreFocus = true) {
    this.active = false;
    this._welcomeAnnounced = false;
    cancelAnimationFrame(this.raf);
    this.overlay?.classList.remove('open');
    this.overlay?.setAttribute('aria-hidden', 'true');
    const target = this._returnFocusEl;
    this._returnFocusEl = null;
    if (restoreFocus && target?.isConnected) {
      target.focus?.();
    }
  }
}

// ==================== 3. v1.7.0 9:16 LYRIC VIDEO SHOWCASE WALL ====================
export const WALL_DEMOS = [
  {
    id: 'wall-prism',
    worldIndex: 1,
    presetLabel: '琉璃暖金 · 1080×1920',
    title: '液态地平线',
    artist: '用户作品 · 9:16 歌词短视频',
    colors: ['#ffbd61', '#f5709e', '#758fff'],
    lines: ['琥珀色的余晖漫过玻璃边缘', '离线缓存把偏爱藏进发光的盒子', '点下导出即刻生成竖屏大片'],
    mode: 'rings',
  },
  {
    id: 'wall-aurora',
    worldIndex: 2,
    presetLabel: '翡翠声海 · 1080×1920',
    title: '棱镜脉冲',
    artist: '用户作品 · 30fps 实况音轨',
    colors: ['#38f5cc', '#4dadff', '#c27aff'],
    lines: ['极光穿过棱镜折成翡翠频谱', '每一记鼓点都在重塑星轨', 'Aether Pulse · 让好看被看见'],
    mode: 'wave',
  },
  {
    id: 'wall-crimson',
    worldIndex: 3,
    presetLabel: '玫瑰花雨 · 720×1280',
    title: '玫瑰蚀光',
    artist: '用户作品 · 无水印纯净模式',
    colors: ['#ff618f', '#fa9e5c', '#a36bff'],
    lines: ['玫瑰星云点亮暗夜舞台', '换一张封面就换整片宇宙', '一键生成液态玻璃金句卡片'],
    mode: 'petals',
  },
  {
    id: 'wall-polar',
    worldIndex: 4,
    presetLabel: '流体双螺旋 · 1080×1920',
    title: '冰川极光',
    artist: '用户作品 · 冬日飘雪主题',
    colors: ['#85e0ff', '#5c94ff', '#e0f0ff'],
    lines: ['冰川星光随冬日细雪飘落', '清透玻璃让粒子毫无遮挡呼吸', '按下 W 键即刻进入壁纸模式'],
    mode: 'helix',
  },
];

export function initVideoWall(container, onSelectWorld) {
  if (!container) return { tick: () => {} };
  const canvases = [];
  const visibleSet = new Set();

  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) visibleSet.add(e.target);
        else visibleSet.delete(e.target);
      }
    },
    { threshold: 0.08 }
  );

  WALL_DEMOS.forEach((demo) => {
    const card = document.createElement('article');
    card.className = 'wall-card glass-surface';
    card.dataset.worldIndex = String(demo.worldIndex);
    card.innerHTML = `
      <div class="wall-stage">
        <canvas width="240" height="426" aria-label="${demo.title} 9:16 歌词视频预览"></canvas>
        <span class="wall-pill">${demo.presetLabel}</span>
        <span class="wall-live-tag">LIVE 9:16</span>
      </div>
      <div class="wall-meta">
        <strong>${demo.title}</strong>
        <span>${demo.artist}</span>
        <button type="button" class="wall-try-btn">加载同款配色到主舞台 ↗</button>
      </div>
    `;
    const canvas = card.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const bgGrad = ctx.createLinearGradient(0, 0, 240, 426);
    bgGrad.addColorStop(0, '#070b1a');
    bgGrad.addColorStop(0.5, demo.colors[0] + '26');
    bgGrad.addColorStop(1, '#050814');
    const pts = Array.from({ length: 76 }, (_, i) => ({
      a: (i / 76) * Math.PI * 2,
      r: 22 + (i % 13) * 7.5,
      y: ((i * 37) % 426),
      sp: 0.5 + (i % 5) * 0.25,
      c: demo.colors[i % 3],
    }));
    canvases.push({ canvas, ctx, bgGrad, demo, pts });
    io.observe(canvas);

    card.addEventListener('click', () => {
      onSelectWorld?.(demo.worldIndex, demo);
    });
    container.appendChild(card);
  });

  let t = 0;
  return {
    tick(dt, beat = 0) {
      t += dt;
      for (const item of canvases) {
        if (!visibleSet.has(item.canvas)) continue;
        const { ctx, bgGrad, demo, pts } = item;
        const W = 240, H = 426;
        // Cached obsidian gradient backdrop (zero per-frame CanvasGradient allocation)
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);

        // Animated particles by preset mode
        for (const p of pts) {
          let px, py;
          if (demo.mode === 'helix') {
            const ph = p.a + t * 1.4;
            px = W / 2 + Math.sin(ph) * 68;
            py = ((p.y + t * 44 * p.sp) % H);
          } else if (demo.mode === 'petals') {
            px = (W / 2 + Math.sin(t * 0.9 + p.a * 2) * 98 + W) % W;
            py = ((p.y + t * 38 * p.sp) % H);
          } else if (demo.mode === 'wave') {
            const xNorm = p.a / (Math.PI * 2);
            px = xNorm * W;
            py = H * 0.38 + Math.sin(xNorm * 8 + t * 2.4 + p.sp) * (36 + beat * 18) + (p.r - 55);
          } else {
            const ang = p.a + t * 0.55 * (p.sp > 1 ? 1 : -1);
            const rr = p.r * (1 + beat * 0.14);
            px = W / 2 + Math.cos(ang) * rr;
            py = H * 0.34 + Math.sin(ang) * rr * 0.72;
          }
          ctx.fillStyle = p.c;
          ctx.globalAlpha = 0.72;
          ctx.beginPath();
          ctx.arc(px, py, 1.8 + beat * 1.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Recessed cover orb
        const cx = W / 2, cy = 142;
        const og = ctx.createRadialGradient(cx, cy, 4, cx, cy, 52);
        og.addColorStop(0, '#ffffff');
        og.addColorStop(0.35, demo.colors[0]);
        og.addColorStop(0.8, demo.colors[1] + 'aa');
        og.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = og;
        ctx.beginPath();
        ctx.arc(cx, cy, 52 + beat * 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255,255,255,0.34)';
        ctx.lineWidth = 1.5;
        drawRoundedRectPath(ctx, cx - 56, cy - 56, 112, 112, 22);
        ctx.stroke();

        // Mini reactive EQ bars
        for (let i = 0; i < 16; i++) {
          const bh = 6 + Math.abs(Math.sin(t * 4.2 + i * 0.55)) * (22 + beat * 16);
          ctx.fillStyle = i < 8 ? demo.colors[0] : demo.colors[2];
          ctx.fillRect(42 + i * 10, 232 - bh / 2, 5, bh);
        }

        // Floating karaoke lyrics card
        ctx.fillStyle = 'rgba(10, 16, 34, 0.56)';
        drawRoundedRectPath(ctx, 14, 272, W - 28, 108, 16);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.stroke();

        const seg = (t * 0.35) % demo.lines.length;
        const idx = Math.floor(seg);
        const sweep = seg - idx;
        ctx.textAlign = 'center';
        ctx.font = '600 11px -apple-system, "PingFang SC", sans-serif';
        ctx.fillStyle = 'rgba(210,226,255,0.44)';
        ctx.fillText(demo.lines[(idx + 2) % demo.lines.length], W / 2, 300);

        ctx.font = '700 13px -apple-system, "PingFang SC", sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(demo.lines[idx], W / 2, 328);

        ctx.font = '600 11px -apple-system, "PingFang SC", sans-serif';
        ctx.fillStyle = 'rgba(210,226,255,0.42)';
        ctx.fillText(demo.lines[(idx + 1) % demo.lines.length], W / 2, 354);

        // Karaoke progress bar
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(36, 368, W - 72, 2.5);
        ctx.fillStyle = demo.colors[0];
        ctx.fillRect(36, 368, (W - 72) * sweep, 2.5);
      }
    },
  };
}

// ==================== 4. SYNCED CHANGELOG & FAQ DATA ====================
export const CHANGELOG_ENTRIES = [
  {
    version: 'v2.10.0',
    date: '2026-12-30',
    tag: 'Apple 液态玻璃 UI 全面革新 · 全栈无障碍 · 弱网与横屏加固',
    title: '完成 36 步 UI 革新与全端验收：两层液态玻璃、键盘/ARIA/高对比/44pt 触控、离线韧性、中文输入法与横屏安全区全覆盖',
    highlights: [
      '统一 Apple HIG 10/14/22/999px 四档圆角、2 层功能性液态玻璃、1:1 不裁脸封面、收纳顶栏与形态抽屉，全站消除嵌套玻璃与首屏布局抖动（CLS 0.5046→0.0362）',
      '补齐键盘焦点环、ARIA 语义、对比度、减弱动效/透明、强制高对比、200% 缩放重排、44pt 触控、共享 resilience.js 离线重试、中文 IME 组词防护及四边安全区/软键盘守卫，163 套件 / 473 项测试全绿',
    ],
  },
  {
    version: 'v2.9.49',
    date: '2026-12-28',
    tag: '离线缓存防挂死 · 推荐互质步长 · 安卓代理防 SSRF',
    title: '离线缓存流式全链路超时与原子落盘 · 每日推荐修复 7 的倍数曲库重复抽签 · 安卓代理防重定向 SSRF',
    highlights: [
      'server/offline-cache.mjs 将超时守护覆盖完整音频流读取并提前拦截超 5MB 封面，统一唯一临时文件原子落盘消除并发 rename 竞态；local-recommend.mjs 引入互质步长修复 7/14/21 首本地曲库抽重同一首歌，并大小写归并歌手',
      'android LocalMediaProxy.java 为 handleNativeHttp 补齐 5 跳手动防 SSRF 重定向校验（覆盖 IPv6 ULA/fe80/::ffff 与跨站剔除 Cookie）及 16KB/64 头上限，测试达 155 套件 / 443 项全绿',
    ],
  },
  {
    version: 'v2.9.48',
    date: '2026-12-28',
    tag: '视频导出防跨域崩溃 · 专辑日期与二维码加固 · 440 测试',
    title: '歌词视频导出彻底免疫跨域封面污染与录制卡死 · 网易云专辑非法日期防崩 · 分享链与 QR 缓存加固',
    highlights: [
      'public/js/visual-studio.js 为三大视频模板启用跨域安全检测并缓存 1×1 探针消除每秒 30 次画布创建，同时捕获 captureStream / recorder.start 异常防 isRecording 永久卡死与轨道泄漏',
      'server/providers/netease.mjs 修复异常 publishTime 触发 RangeError 崩溃；qqmusic.mjs 本地清理超时/失效扫码会话；share-link.js 拦截非 http(s) 基准地址并缓存 QR RS 多项式，全量测试达 154 套件 / 440 项全绿',
    ],
  },
  {
    version: 'v2.9.47',
    date: '2026-12-28',
    tag: 'M4A 标签重大修复 · LUFS 防溢出 · iOS 编译提速',
    title: '彻底修复本地 M4A/MP4 标签全量丢失 · LUFS/真峰值防 NaN/Infinity · iOS 切至 Apple Silicon 云编译',
    highlights: [
      'server/local-library.mjs 修复 parseMp4Atoms 用 ascii 解码截断 0xA9 高位导致所有本地 .m4a 无法提取歌名/歌手/专辑的深层缺陷（改为 latin1），并修复文件名回退截断 Jay-Z/Lo-Fi 等连字符歌手',
      'public/js/lufs-meter.js 隔离 PCM NaN/Infinity 尖峰并消除每帧 toFixed 字符串分配；.github/workflows/release.yml 将 iOS 云编译迁移至 macos-15 Apple Silicon 消除排队取消，测试达 153 套件 / 437 项全绿',
    ],
  },
  {
    version: 'v2.9.46',
    date: '2026-12-28',
    tag: '实体与进位修复 · 备份安全 · 防解压炸弹',
    title: '酷我歌手实体与 LRC 60秒进位修复 · 备份封面白名单 · 酷狗 KRC 防 zlib 解压炸弹与棱镜零分配',
    highlights: [
      'server/providers/kuwo.mjs 修复 decodeArtist 先拆分 & 导致 B\'z 等含引号歌手名乱码的缺陷，并以整数厘秒重写 LRC 时间戳杜绝 [00:60.00] 非法进位；server/store.mjs 为备份导入增加封面协议白名单与数组载荷拦截',
      'server/providers/kugou.mjs 校验 krc1 魔数并对 zlib.inflateSync 实施 2MB 解压上限防内存炸弹；public/js/prism-postfx.js 消除 60FPS toFixed 字符串分配，测试达 152 套件 / 434 项全绿',
    ],
  },
  {
    version: 'v2.9.45',
    date: '2026-12-28',
    tag: '熔断防雪崩 · 拼贴修复 · 更新零未捕获异常',
    title: '音源熔断器防并发退避升级与时钟回拨 · 2×2 封面拼贴修复代理 URL 塌缩 · 更新超时防未捕获拒绝',
    highlights: [
      'server/circuit-breaker.mjs 防止并发在途超时重复升级熔断冷却至 5 分钟并免疫系统时钟回拨；public/js/mosaic-cover.js 保留 /api/cover?url= 与 /api/local/cover?id= 区分键并拦截非法协议，修复代理/本地歌单无法拼出 2×2 四宫格封面的缺陷',
      'server/updater-core.mjs 消除镜像超时切换后 reader.read() 延迟中止触发的 unhandledRejection 风险并兼容 Windows 反斜杠校验清单，官网拖入本地音频支持 –/— 破折号拆分，测试达 151 套件 / 431 项全绿',
    ],
  },
  {
    version: 'v2.9.44',
    date: '2026-12-28',
    tag: '150 套件里程碑 · 会话恢复 · 歌词与智能策展加固',
    title: '突破 150 大测试套件（428 项全绿）· 大队列居中恢复与封面白名单 · QRC 括号保留与双语二分对齐',
    highlights: [
      'public/js/session-resume.js 拦截非法封面协议、为超过 120 首的大队列围绕当前播放曲居中持久化并在反序列化跳过失效项时精准重映射索引',
      'public/js/lyrics-engine.js 修复 QRC 歌词含括号丢失左括号的缺陷，将双语翻译对齐提速为 O(N log M) 二分查找并消除 PiP 每帧重复写入 textContent；smart-curator.js 修复未来时间戳异常加权与 O(N) 歌手交错，达成 150 套件 / 428 项测试全绿里程碑',
    ],
  },
  {
    version: 'v2.9.43',
    date: '2026-12-28',
    tag: '双屏零 GC · 调性查找表 · 425 项测试全绿',
    title: '双屏同步零字符串分配与首帧修复 · 实时调性 LUT 缓存 · 节拍点测回拨与听歌统计去重',
    highlights: [
      'public/js/stage-sync-bridge.js 消除 30Hz 双屏同步每秒 690 次 toFixed 字符串分配，修复 nowMs<33 首帧漏发并在 close() 解绑 onmessage；key-estimator.js 缓存 FFT 音高查找表、支持缓冲区复用并拦截 NaN 污染',
      'public/js/eq-profiles.js 修复 TapTempoTracker.tap(0) 回退与时钟回拨污染；listening-stats.js 归并大小写歌手并排除“未知歌手”占位，测试达 149 套件 / 425 项全绿',
    ],
  },
  {
    version: 'v2.9.42',
    date: '2026-12-28',
    tag: '尾白防误切 · 导播零 GC · 422 项测试全绿',
    title: '跳过尾白修复 NaN 开播误切 · 智能乐段导播零分配 · 听歌人格歌手归并与超短音频 DJ 淡入夹紧',
    highlights: [
      'public/js/silence-trimmer.js 拦截音频缓冲前 currentTime=NaN/负值绕过 75% 安全窗口导致的误切歌，并消除 60FPS 字符串分配；stage-choreographer.js 复用稳态输出对象并修复 nowMs=0 冷却判断',
      'public/js/taste-card.js 大小写归一化去重歌手并排除“未知歌手”占位；dj-transition.js 收紧超短音频淡入淡出时长不越界，自动化测试升至 148 套件 / 422 项全绿',
    ],
  },
  {
    version: 'v2.9.41',
    date: '2026-12-28',
    tag: '体检分桶加速 · 队列筛选修复 · 场景/书签加固',
    title: '队列健康体检分桶提速 50×+ · 修复未知 pf: 筛选全量放行 · 场景码与书签边界加固',
    highlights: [
      'public/js/playlist-health.js 将模糊去重体检由 O(N²) 全量扫描重构为标题前缀+歌手分桶检索，1,500+ 首大歌单瞬时完成零卡顿',
      'queue-filter.js 修复未知平台标签（如 pf:spotify）未激活筛选的缺陷；scene-presets.js 拦截数组载荷并修复 density=0 误回退；track-bookmarks.js 拦截 NaN 时间戳并刷新近点更新 LRU，测试达 147 套件 / 419 项全绿',
    ],
  },
  {
    version: 'v2.9.40',
    date: '2026-12-28',
    tag: '歌单导入加固 · 字幕格式净化 · 打轴防 NaN',
    title: 'M3U/JSON 歌单封面协议白名单与连字符歌手修复 · LRC/SRT 导出净化 · 歌词打轴防 NaN 崩溃',
    highlights: [
      'public/js/playlist-io.js 严格白名单过滤导入封面协议（拦截 javascript:/data:text/html）与音源平台并限幅 2000 首，优先按带空格分隔符拆分连字符歌手（如 Jay-Z / Ne-Yo）避免误切',
      'public/js/lyric-exporter.js 净化 LRC 内嵌换行与 SRT 空白行/--> 箭号确保剪映/Premiere 零报错导入；lyric-syncer.js 拦截 NaN 索引与时间戳崩溃，测试升至 146 套件 / 416 项全绿',
    ],
  },
  {
    version: 'v2.9.39',
    date: '2026-12-28',
    tag: '145 套件里程碑 · 音频零 GC · TLS 发前验签',
    title: 'AudioEngine 对数频段 LUT 缓存与完整 dispose · 局域网 TLS 载荷发送前指纹校验 · 网页录屏安全终止',
    highlights: [
      'public/js/audio-engine.js 预缓存 64 段对数 FFT 索引表消除每秒 7,680 次 Math.pow() 与每帧对象分配，补齐 AudioEngine.dispose() 并接入 pagehide 释放 AudioContext',
      'server/lan-sync.mjs 提前在 secureConnect 阶段校验 TLS SHA-256 指纹（不匹配前零字节发送备份载荷）并拦截非法指纹长度异常；website/main.js 为网页录屏补齐 start() 异常捕获与 pagehide 中止，测试达 145 套件 / 413 项全绿',
    ],
  },
  {
    version: 'v2.9.38',
    date: '2026-12-28',
    tag: '人声分离单声道修复 · 官网交互清理 · Swift 版本自动同步',
    title: '人声分离修复单声道 0 值误回退 · 移除样片卡重复深链覆盖与触控蓄力卡死 · 作品墙梯度缓存',
    highlights: [
      'public/js/vocal-isolator.js 修复 spatialSide=0（单声道模式）被 || 1 强行拉回 1 的缺陷；website/main.js 移除样片卡点击回调内重复的深链覆盖块，并在 pointercancel/blur 自动取消蓄力奇点',
      'website/widgets.js 预缓存作品墙背景渐变消除每秒 240 次 CanvasGradient 分配，同步更新局域网 HTTPS TLS FAQ；bump-version.mjs 纳管 iOS Swift 兜底版本号，自动化测试达 144 套件 / 410 项全绿',
    ],
  },
  {
    version: 'v2.9.37',
    date: '2026-12-28',
    tag: '官网合成器零 GC · AutoEQ 防 NaN · 测速并发锁',
    title: '官网合成器鼓点缓冲预分配与麦克风竞态回收 · AutoEQ NaN 崩溃修复 · 节点测速并发防覆盖',
    highlights: [
      'website/audio-synth.js 预分配军鼓/踩镲噪声缓冲消除每秒 8 次 AudioBuffer 分配，新增 _micToken 拦截麦克风授权竞态，并在 dispose() 关闭 AudioContext、复用 60FPS 指标对象',
      'public/js/headphone-autoeq.js 修复 NaN 强度导致 5 段 EQ 全部变 NaN 的隐患；audio-meter.js 消除热循环字符串分配；官网测速加并发锁且动态同步 SHA256SUMS 链接，测试达 143 套件 / 407 项全绿',
    ],
  },
  {
    version: 'v2.9.36',
    date: '2026-12-27',
    tag: '缓存并发安全 · 5K/6K 原子落盘 · 空间音频零 GC',
    title: 'TTL 缓存 clear() 世代号防脏写 · 窗口状态原子写入与 5K/6K 副屏保留 · 悬浮词 IPC 释放',
    highlights: [
      'server/ttl-cache.mjs 新增单调 _generation 世代号，彻底阻止 clear() 前发起的在途请求回填脏数据或误删新请求；electron/window-state.mjs 改为 .tmp 原子重命名落盘并支持 5K/6K 副屏完整尺寸',
      'public/js/spatial-audio.js 修复 depth=0/airDamping=0 误回退并消除 60FPS 字符串分配；桌面悬浮词在 pagehide 释放 IPC 监听并显示单行模式视觉状态，自动化测试升至 142 套件 / 404 项全绿',
    ],
  },
  {
    version: 'v2.9.35',
    date: '2026-12-27',
    tag: '400+ 项测试里程碑 · iOS/安卓双端真机加固',
    title: 'iOS 冷启动零端口直连自举 · Android 12–16 纯黑无标题栏与单行封面栏 · A-B 区间与智能打散升级',
    highlights: [
      'iOS 端 mobile-direct-engine.js 冷启动即时自举 WKScriptMessageHandler 零端口桥接，并为移动端自定义网关增加 4.5s 自动回退直连，彻底杜绝 WKWebView 检索异常；新增 Android values-v31 纯黑 NoActionBar 主题并收紧 360px/375px 封面按钮单行排布',
      'playback-tools.js 新增 setRange() 与短音频安全夹紧、LyricOffsetManager 真 LRU 保鲜；queue-ops.js 按主歌手打散合唱曲目并拦截 NaN 拖拽索引，全自动测试正式突破 141 套件 / 401 项全绿里程碑',
    ],
  },
  {
    version: 'v2.9.34',
    date: '2026-12-27',
    tag: '140 套件里程碑 · WebGPU 异步诊断与跨平台备源修复',
    title: 'WebGPU 异步 WGSL 编译校验与驱动防卡死超时 · 跨平台备源去重保留无损字段 · 热力图空态修复',
    highlights: [
      'webgpu-probe.js 遵循 W3C 规范补齐 shaderModule.getCompilationInfo() 异步编译错误校验，并为 requestAdapter/requestDevice 加上 3.5s 超时防卡死；track-matcher.js 修复无 uid 备源重复追加并保留 hash/mediaMid 供 QQ/酷狗无缝换源',
      'listening-heatmap.js 空历史峰值改显 -- 消除误报 00:00，palette-studio.js 兼容 #5df 三位十六进制简写；官网同步 v2.9.31 全 6 端实测 SHA-256（140 套件 / 396 测试全绿）',
    ],
  },
  {
    version: 'v2.9.33',
    date: '2026-12-27',
    tag: 'WebGL2 显存即时回收与交互物理修复',
    title: '关闭流体拖尾即时释放 4K 双屏 FBO 显存 · 修复光标左/上边缘回中跳变 · 切标签唤醒不误降档',
    highlights: [
      'particle-engine.js 关闭流体拖尾时立即释放双帧缓冲 RGBA8 纹理显存（4K/Retina 可省约 32MB），新增完整 dispose() 在 pagehide 时释放全部着色器/VAO/VBO/纹理',
      'pointer-gravity.js 修复 normX/Y=0 边缘坐标误跳回中心并补齐 cancelCharge()；mood-palette.js 取消启动首 2.4s 换色冻结并零字符串分配；perf-governor.js 节流态清零计数防切回误降档（139 套件 / 393 测试全绿）',
    ],
  },
  {
    version: 'v2.9.32',
    date: '2026-12-27',
    tag: '390 测试里程碑 · 移动端离线重试与隐私脱敏加固',
    title: '修复移动端 IndexedDB 失败锁死与切高音质缓存旧读 · 更新器并发防覆盖 · 崩溃报告脱敏补齐',
    highlights: [
      'offline-cache-client.js 在 IndexedDB 瞬时打开失败时重置 dbPromise 允许自愈重试，重存更高音质时主动失效旧 Blob URL，补齐 m4a/ogg/wav 与 ytlrc 识别；updater-ui.js 防止启动自动检测覆盖进行中的下载进度条',
      'crash-diagnostics.js 修复 Windows Electron 堆栈正斜杠路径 file:///C:/Users/<用户名> 脱敏遗漏，并补充 p_skey/KugooID/Authorization/?fp= 密钥屏蔽；官网同步 v2.9.30 全 6 端实测 SHA-256（138 套件 / 390 测试全绿）',
    ],
  },
  {
    version: 'v2.9.31',
    date: '2026-12-27',
    tag: '中文分享卡片完整二维码与 16:9 水印修复',
    title: '分享卡片二维码完整携带中文歌名/金句/当前粒子宇宙与 BPM · 跨域封面导出不失败 · 16:9 水印比例修复',
    highlights: [
      'visual-studio.js 与 share-link.js 充分利用 V15 二维码容量（maxUrlChars=440），扫码直达完整还原中文歌名、歌手、精选歌词、当前 3D 粒子宇宙与 BPM 节拍，并在绘制前 1×1 探针防跨域污染确保保存/复制 PNG 永不报错',
      '修复 16:9 宽屏视频导出水印按宽缩放过大遮挡频谱条的问题与 dispose() 后置 onstop ObjectURL 泄漏；官网同步 v2.9.27 全 6 端实测 SHA-256（137 套件 / 387 测试全绿）',
    ],
  },
  {
    version: 'v2.9.30',
    date: '2026-12-27',
    tag: '安全纵深加固与更新回滚保护',
    title: 'IPv4 映射 IPv6 SSRF 防护 · Windows 壁纸跳链修复 · macOS/Linux 自更新原子回滚与备份参数校验',
    highlights: [
      'server/index.mjs 补齐 [::ffff:7f00:1]/CGNAT/尾点 localhost 等 SSRF 拦截；Windows 外部跳转改用无 cmd.exe 解析的 rundll32，彻底修复壁纸跳链被 & 截断的问题',
      'electron/updater.mjs 全量改用 POSIX 单引号转义并为 macOS .app 替换增加失败回滚；store.mjs 备份导入严格校验数值/EQ 范围且禁止外部备份开启本机 opt-in 崩溃诊断（136 套件 / 384 测试全绿）',
    ],
  },
  {
    version: 'v2.9.29',
    date: '2026-12-27',
    tag: '135 套件里程碑 · 本地 MP3 中文解码与离线缓存原子加固',
    title: '彻底解决本地 MP3 ID3v2 中文乱码 · 修复离线缓存并发误删临时文件 · MIDI 竞态与官网导航双语',
    highlights: [
      'local-library.mjs 修复 ID3v2 encoding=0 强转 latin1 导致大量中文 MP3 曲名/歌手乱码的问题，依次以 UTF-8 -> GB18030 -> Latin-1 无损解码并兼容 Linux/macOS 大写 .LRC 歌词',
      'offline-cache.mjs 统一音频/封面/歌词原子 .tmp 落盘并防止并发清理误删 .part，补齐 ytlrc 缓存与无 Content-Length 流上限；修复 MIDI note=0 跳变并同步 v2.9.26 全 6 端实测 SHA-256（135 套件 / 381 测试全绿）',
    ],
  },
  {
    version: 'v2.9.28',
    date: '2026-12-27',
    tag: '视觉核心防污染、运镜丝滑与零渐变分配',
    title: '修复跨域封面永久污染点阵画布 · 消除环绕运镜切模式猛甩与边缘回中 · 60FPS 珠光精灵缓存',
    highlights: [
      'particle-morph-sampler.js 在跨域封面触发画布污染时立即替换全新离屏画布，彻底修复封面 3D RGB 点阵（9）触发 SecurityError 后整场失效的顽疾',
      'camera-rig.js 切换运镜模式自动将偏航角折回 [-π,π] 并修复 mouseX/Y=0 边缘回中跳变；kinetic-overlay.js 限制歌词星尘上限并预缓存 32×32 珠光精灵省去每秒数千次径向渐变分配（134 套件 / 378 测试全绿）',
    ],
  },
  {
    version: 'v2.9.27',
    date: '2026-12-27',
    tag: '全五音源安全解析与扫码重定向校验',
    title: '全 5 大服务端音源零裸 .json() 迁移 · 酷狗 KRC 解压防崩 · QQ 扫码重定向 HTTPS 域名白名单',
    highlights: [
      'kugou.mjs（15 处）、qqmusic.mjs（6 处）与 netease.mjs 全面切换至 parseJsonResponseSafe()，上游返回 JSONP/HTML 风控页不再抛出未捕获解析异常；修复酷狗损坏 KRC 抛出 Z_DATA_ERROR 与网易云 WEAPI 降级丢失 ytlrc 译文',
      'QQ 扫码登录新增 MAX_QR_SESSIONS=50 内存上限与 isTrustedQQRedirectUrl() 严格限定 HTTPS qq.com/gtimg.cn 重定向域；官网同步 v2.9.24 全 6 端实测 SHA-256（133 套件 / 375 测试全绿）',
    ],
  },
  {
    version: 'v2.9.26',
    date: '2026-12-27',
    tag: '二维码扩容至 V15 与生命周期零泄漏',
    title: '离线二维码支持 V1–V15（520B）修复 TLS 同步/中文分享卡码溢出 · pagehide 全量清理与 KRC 防崩溃',
    highlights: [
      'qrcode-mini.js 完整实现 ISO/IEC 18004 V1–V15 多块 RS 纠错与 18-bit BCH 版本信息（容量 131B -> 520B），彻底修复 TLS 局域网同步与中文歌词分享卡片二维码超长回退',
      'app.js 页面退出彻底释放麦克风/白噪音/脑波/定时轮询与画中画窗口并加防重入锁；mobile-crypto.js 修复损坏 KRC 流未捕获拒绝；官网同步 v2.9.23 全 6 端实测 SHA-256（132 套件 / 372 测试全绿）',
    ],
  },
  {
    version: 'v2.9.25',
    date: '2026-12-27',
    tag: '音频遥测零分配与微波形标记',
    title: 'LUFS K 加权查找表缓存 · 60FPS 相位仪零对象分配 · 微波形 A 点即时竖标与渐变缓存',
    highlights: [
      'lufs-meter.js 将 512 频段 K 加权功率系数缓存为 Float32Array 查找表（消除每秒 1 万余次对数与字符串分配）；goniometer.js 在 60FPS 循环内联 M/S 旋转消除每秒 1.5 万个临时对象',
      '微波形进度条在仅打下 A 点尚未设 B 点时即刻显示青色竖标提示，并按宽高与主题色缓存 LinearGradient 避免每帧重建（131 套件 / 369 测试全绿）',
    ],
  },
  {
    version: 'v2.9.24',
    date: '2026-12-27',
    tag: '130 套件里程碑 · 安卓锁屏与小组件防串图',
    title: 'Android/鸿蒙锁屏与 4×2 桌面小组件封面防串图原子落盘 · RFC 5280 TLS 与移动端缓存修复',
    highlights: [
      'Android/鸿蒙 MediaPlaybackService 与 MusicWidgetProvider 同步引入 desiredCoverUrl 世代校验，快切不串图、弱网失败可自动重试、切换无封面本地曲目自动清空旧封面，小组件封面改用 .tmp 原子落盘防 Launcher 并发读花图',
      '补齐 lan-tls.mjs RFC 5280 空整数与 >=2050 广义时间编码并统一 MobileTtlCache 短 TTL 边界；官网同步 v2.9.21 全 6 端实测 SHA-256（130 套件 / 366 测试全绿）',
    ],
  },
  {
    version: 'v2.9.23',
    date: '2026-12-27',
    tag: '分享卡片双语与深链修复',
    title: '修复分享深链黑洞形态串位 · share.html 中英双语宇宙/BPM 徽章与微信内置浏览器复制兜底',
    highlights: [
      '修复 share-deeplink.js 中 blackhole 误映射至星系形态 #4 导致分享落地页回跳形态错位的问题，22 个官网形态全部严格一对一闭环往返',
      'share.html 全面支持 25 宇宙中英双语徽章与 BPM 显示，新增 execCommand 复制降级兼容微信/抖音内置浏览器；同步补全中英双语命令面板提示（129 套件 / 363 测试全绿）',
    ],
  },
  {
    version: 'v2.9.22',
    date: '2026-12-27',
    tag: '360 项测试里程碑 · 零后台空转',
    title: '白噪音/双耳节拍静音彻底回收防耗电 · 麦克风授权竞态防泄漏 · 补全 25 宇宙与 Ctrl+K 快捷键表',
    highlights: [
      '关闭细雨/星风/黑胶/壁炉白噪音后 260ms 淡出并彻底停止释放循环音频节点，双耳节拍断开声道合并器并消除快速切换增益冲突；麦克风权限弹窗期间取消可即时停止迟到音轨杜绝红点常亮',
      '补齐 ? 快捷键速查表缺失的 21–25 宇宙（Y/R/V/F/M）与 Ctrl/⌘+K 面板，会话恢复自动过滤失效 blob: 封面；官网同步 v2.9.19 全 6 端实测 SHA-256（128 套件 / 360 测试全绿）',
    ],
  },
  {
    version: 'v2.9.21',
    date: '2026-12-27',
    tag: '音频睡眠安全与歌词全兼容',
    title: 'AudioEngine 音量 NaN/睡眠渐隐恢复与封面取色超时 · 兼容 [mm:ss:xx] 冒号歌词/ytlrc 译文 · 切纯音清空悬浮词',
    highlights: [
      'AudioEngine 修复暂停态取消睡眠定时导致音量卡死静音的问题、拦断 NaN 音量输入，并为封面取色新增 8s 超时与引用清理防卡死泄漏',
      '播放器与官网同步兼容 [01:23:45] 冒号格式 LRC 与网易云 ytlrc 逐字译文；切至纯音乐时强制刷新桌面悬浮词杜绝残留上一句，并彻底释放关闭后的 PiP DOM 引用（127 套件 / 356 测试全绿）',
    ],
  },
  {
    version: 'v2.9.20',
    date: '2026-12-27',
    tag: '命令面板与歌单体检修复',
    title: '修复 Ctrl+K 场景英文原名与双语歌词搜索 · 消除本地曲目体检误报重复与热标/提示音清理',
    highlights: [
      '修复 Spotlight 快速命令面板（Ctrl+K/⌘K）因漏读 SCENE_PRESETS.label 导致 5 套一键场景显示英文 ID 且搜不到中文名的问题，并同步按钮文案至 25 粒子宇宙',
      '修复曲内双语歌词搜索漏检 trans 译文字段与无 ID 本地曲目在队列健康体检中被误判为重复曲目；热标书签超上限不再返回幽灵成功态，番茄钟和弦播完即时释放 AudioNode（126 套件 / 353 测试全绿）',
    ],
  },
  {
    version: 'v2.9.19',
    date: '2026-12-27',
    tag: '125 套件 350 测试里程碑',
    title: '酷我安全 JSON 与 Referer 修复 · 局域网同步安全/OOM 防护 · 熔断器单探针防惊群',
    highlights: [
      'server/providers/kuwo.mjs 全面迁移至 parseJsonResponseSafe 杜绝 WAF HTML 导致 SyntaxError，修复 getKuwoLyric 失效的 Referer 头并完成全栈文案合规扫清',
      '局域网同步严格校验 IPv4 [0..255] 网段、限制客户端响应 5MB 防 OOM 并消除 Host 注入风险；三态熔断器 HALF_OPEN 严格限流单探针防并发惊群，官网同步 v2.9.18 全 6 端实测 SHA-256（125 套件 / 350 测试全绿）',
    ],
  },
  {
    version: 'v2.9.18',
    date: '2026-12-27',
    tag: 'iOS/安卓真机检索与浮层精修',
    title: 'iOS 原生桥接防二次误报与搜索竞态守护 · 音质浮层零遮挡与双语 LRC/SRT 译文导出修复',
    highlights: [
      'iOS 原生直连桥接幂等冷启注入并杜绝 URLSession 报错后二次跌落回环代理触发 WebKit 异常；搜索新增请求序号防竞态并在全音源异常时直出原因与一键重试；音质弹窗全端锚定在播放栏上方不再遮挡进度条与时长，移动端 Toast 改用 max-content 防异常折行',
      '修复双语 .lrc/.srt 导出静默丢失译文与密集字幕重叠、pf:local 漏筛桌面本地曲库及歌词打轴手改后导出乱序；官网同步 v2.9.17 全 6 端实测 SHA-256（124 套件 / 346 测试全绿）',
    ],
  },
  {
    version: 'v2.9.17',
    date: '2026-12-27',
    tag: '波形循环显亮与安全脱敏',
    title: '点亮微波形进度条 A-B 循环区间高亮 · Web MIDI 拔插防泄漏 · 崩溃诊断密钥全量脱敏',
    highlights: [
      '补齐 ABLoopController.getState() 点亮液态玻璃微波形进度条的 A-B 区间高亮带并修正曲尾 A 点越界裁剪；Web MIDI 控制器拔出 USB 时自动解绑事件并修正设备计数',
      'opt-in 崩溃诊断脱敏升级至全量拦截 JSON cookie/token、Bearer 鉴权头与 32 位局域网同步令牌；官网同步 v2.9.14 全 6 端实测 SHA-256 与 342 项测试粒子数字（123 套件 / 342 测试全绿）',
    ],
  },
  {
    version: 'v2.9.16',
    date: '2026-12-27',
    tag: '官网 GPU 降耗与跨版本兼容',
    title: '官网 WebGL2 零闭包与按需地形上传 · 清除全站 Safari <16 roundRect 兼容雷区 · 双屏副舞台零 GC 释放',
    highlights: [
      '官网 89K+ 粒子舞台渲染通道提升为原型方法消除每秒 120–240 次闭包分配，28Hz 声波地形纹理仅在形态 #6 激活时上传，显著降低其余 20 种官网形态的手机/桌面 GPU 带宽',
      '彻底清除官网 9:16 作品墙残余的 ctx.roundRect 调用（修复旧版 Safari/鸿蒙 WebView 60FPS 抛错白屏）并固化全站禁测；双屏副舞台复用 64 槽 Float32Array 零分配并在 pagehide 优雅关闭频道（122 套件 / 339 测试全绿）',
    ],
  },
  {
    version: 'v2.9.15',
    date: '2026-12-27',
    tag: 'GPU 渲染提速与私人 FM 混排',
    title: 'WebGL2 主循环零闭包分配与按需纹理上传 · 每日推荐/私人 FM 歌手轮播混排 · 官网同步 v2.9.11 校验',
    highlights: [
      '粒子主渲染循环剥离每帧闭包分配，并将 28Hz 声波地形 gl.texSubImage2D 改为仅在声波地形宇宙激活时上传，为其余 24 个粒子宇宙节省冗余 GPU 带宽与 GC 压力',
      '本地每日推荐与私人 FM 升级为多歌手轮询交错混排（告别同一歌手连续 5 首扎堆），并同步全 6 端 v2.9.11 实测 SHA-256 与 README/横幅里程碑徽章（121 套件 / 336 测试全绿）',
    ],
  },
  {
    version: 'v2.9.14',
    date: '2026-12-27',
    tag: '三端原生桥接深度加固',
    title: 'Android 代理零 FD 泄漏与跨协议跳转 · iOS 锁屏封面防串图 · 鸿蒙 NEXT 支持 TLS 局域网同步',
    highlights: [
      'Android/鸿蒙原生代理替换 DiscardOldestPolicy 为关闭 Socket 的拒绝策略彻底杜绝快进/加载封面时的文件描述符泄漏；新增 URL 特殊字符安全编码、headersSent 断流防双写与 http/https 跨协议安全重定向',
      'iOS 锁屏与灵动岛封面异步回调新增曲目比对锁防止快切时旧图覆盖新歌，无封面曲目自动清除残留旧图；鸿蒙 NEXT 原生桥接支持 https:// TLS 局域网同步与 HEAD 请求（120 套件里程碑 / 333 测试全绿）',
    ],
  },
  {
    version: 'v2.9.13',
    date: '2026-12-27',
    tag: '官网省电与备份清洗加固',
    title: '官网 9:16 直录零泄漏与真后台休眠省电 · 备份导入清洗与原子写盘保护 · 官网演示歌词焕新',
    highlights: [
      '修复官网 10 秒 9:16 视频直录未释放捕获流轨道、缺省异常恢复及老版 Safari roundRect 兼容问题；官网主循环新增真 visibilitychange 暂停/唤醒（后台 0% 渲染唤醒）与 pagehide 资源全量释放，并更新官网首屏演示歌词告别过时 v1.7 文案',
      '服务端存储原子落盘改用唯一临时文件名与失败自动清理防残留 .tmp，备份导入统一清洗失效 blob: 封面与冗余字段并保留无损哈希，避免空 ID 本地曲目合并冲突（119 套件 / 330 测试全绿）',
    ],
  },
  {
    version: 'v2.9.12',
    date: '2026-12-27',
    tag: '歌词解析与无损歌单闭环',
    title: '单文件双语 LRC 合并与 [offset] 偏移支持 · M3U8/JSON 导出保留无损哈希 · 悬浮歌词体验打磨',
    highlights: [
      '修复单文件双语 .lrc 同时间戳两行导致二分查找跳过外语原词的痛点，主播放器与官网均新增标准 [offset:±ms] 全局偏移解析并修复切歌首帧弹簧跳动',
      'M3U8 与便携 JSON 歌单导入导出完整保留酷狗/QQ 无损与 Hi-Res 哈希字段（备份恢复不再降级 128k）并剔除失效 blob: 封面；桌面悬浮歌词新增无译文自动居中与快捷键，同步 v2.9.9 全 6 端实测 SHA-256（118 套件 / 328 测试全绿）',
    ],
  },
  {
    version: 'v2.9.11',
    date: '2026-12-27',
    tag: '全栈容错与防卡死升级',
    title: '上游音源统一安全 JSON 防护 · 手机直连桥接超时与 5MB 存储防爆 · Electron 退出销毁防护',
    highlights: [
      '新增共用 parseJsonResponseSafe 容错解析层接入网易云/QQ/酷狗/Audius，优雅拦截上游 WAF 网页与空响应并支持网易云自建 API 音质阶梯自动降级',
      '手机直连引擎为 iOS/鸿蒙原生桥接与本地代理补齐强制超时中断（杜绝系统挂起导致永久转圈），并对手机端收藏/历史落盘清洗防爆 5MB localStorage；修复 Electron 退出关闭悬浮歌词时的销毁异常与 macOS 重复网关启动（117 套件 / 326 测试全绿）',
    ],
  },
  {
    version: 'v2.9.10',
    date: '2026-12-27',
    tag: '网关安全与 PWA 离线加固',
    title: '网关路径与持久化清洗加固 · 官网 PWA 离线防毒化与带参命中 · iPadOS 更新识别与文档同步',
    highlights: [
      '本地网关静态服务加固同前缀目录越界校验并补齐 HEAD / Content-Length，收藏与播放历史写入前统一经 sanitizeTrackForStorage 清洗（保留酷狗/QQ 无损哈希同时剔除失效 blob: 与冗余字段）',
      '官网 PWA Service Worker 禁止缓存 4xx/5xx 错误响应并启用 ignoreSearch 匹配带版本号资源确保彻底离线可用；修复 iPadOS 13+ 误判 macOS 安装包问题，同步 v2.9.7 全 6 端实测 SHA-256 与 README/横幅徽章（116 套件 / 323 测试全绿）',
    ],
  },
  {
    version: 'v2.9.9',
    date: '2026-12-27',
    tag: '播放稳态与渲染自愈',
    title: '消除快切进度错跳与越界 · 视频导出捕获轨零泄漏与跨域防崩 · 官网 WebGL2 上下文丢失自动重建',
    highlights: [
      '音频引擎新增 loadedmetadata 延迟跳转清理器与 clampSeekTime 安全边界裁剪，彻底消除快速切歌/换音质时上一首进度跳到新歌以及贴近尾端误触发结束的问题',
      '视觉工坊视频导出结束/出错自动释放 30fps 捕获轨道与数十 MB 分片缓冲并在 pagehide 回收 Blob URL，同时防护跨域封面导致的导出崩溃；官网 89K+ WebGL2 粒子舞台新增 webglcontextrestored 自动重建管线，锁屏切回不再黑屏（115 套件 / 318 测试全绿）',
    ],
  },
  {
    version: 'v2.9.8',
    date: '2026-12-27',
    tag: '更新器容错与防漏加固',
    title: '修复桌面更新取消失效与节点卡死 · 手机离线缓存 Blob 内存 LRU 管控 · 全站死 DOM 钩子修复',
    highlights: [
      '修复桌面软件内更新点击「取消下载」仍继续重试后续镜像的缺陷，新增 30 秒单块数据流停滞看门狗自动切换国内高速节点、移除误嵌的 Linux 死代码分支并自动清理过期 .part/extract 临时残余',
      '手机端 IndexedDB 离线缓存新增 12 槽位 Blob URL 有界 LRU 回收与 pagehide 全量释放；修复安卓/鸿蒙返回键关闭弹窗及壁纸直达账号页的 2 处失效 DOM ID 并固化全站 DOM 完整性测试，同步 v2.9.6 全 6 端实测 SHA-256（114 套件 / 314 测试全绿）',
    ],
  },
  {
    version: 'v2.9.7',
    date: '2026-12-27',
    tag: '关键崩溃与编码修复',
    title: '修复分享卡片生成 ReferenceError 崩溃 · 本地 GBK/UTF-16 歌词零乱码 · 离线缓存孤儿文件清理',
    highlights: [
      '修复 visual-studio.js 生成分享卡片 PNG 时因未定义 title/artist/cardTheme 抛出的 ReferenceError 崩溃，并还原暗夜黑胶/暖金信笺文字配色',
      '本地曲库新增零依赖 GB18030/GBK 与 UTF-16 自动解码（彻底解决 Windows/酷狗本地 .lrc 与 ID3v1 中文乱码）+ 符号链接防死循环；离线缓存新增孤儿/中断残留文件清道夫与封面抓取 12s 超时保护（111 套件 / 306 测试全绿）',
    ],
  },
  {
    version: 'v2.9.6',
    date: '2026-12-27',
    tag: '渲染提速与双语补全',
    title: 'Canvas2D 零 GC 60FPS 降耗 · 队列/歌词工坊全量英文适配 · 官网全平台安装包体积动态同步',
    highlights: [
      '液态地平线与环绕声波层改用预分配 Float32Array 缓冲区与缓存渐变（消除每秒 6,600 次临时对象分配），移动端自动跳过高耗 shadowBlur 并增加静默帧跳过，进一步降低发热掉帧',
      '补全队列工具栏与歌词工坊全部 13 处英文界面翻译并固化中英词条 100% 一致性测试；官网展开下载抽屉全部 6 端体积实时对齐 version.json，测试增至 303 项（109 套件）全绿',
    ],
  },
  {
    version: 'v2.9.5',
    date: '2026-12-27',
    tag: '300 项测试里程碑',
    title: '分享落地页 404 修复与社交预览 · 损坏配置隔离备份 · 自建歌单 2×2 拼图封面 · 300 项测试全绿',
    highlights: [
      '修复官网 share.html 失效图标（./assets/icon.png -> ./assets/app-icon.png）并补齐 OpenGraph 社交卡片预览与切后台休眠省电；官网同步全 6 端 v2.9.4 实测 SHA-256',
      '服务端 session.json 损坏自动隔离备份（.corrupt-*.bak 防意外断电覆盖丢失歌单）；全局 /api/* 响应挂载安全 JSON 解析器；自建歌单自动生成 2×2 液态玻璃专辑拼图封面，自动化测试突破 300 项（108 套件）全绿',
    ],
  },
  {
    version: 'v2.9.4',
    date: '2026-12-27',
    tag: '性能与音质保真',
    title: '手机直连引擎 TTL 缓存 · 歌词 60FPS 脏检查降耗 85% · 收藏无损字段保真 · 24h 听歌热力图',
    highlights: [
      '手机端免服务器引擎新增有界 TTL LRU 与并发合并缓存（mobile-cache.js），重复搜歌/切榜/拉词 <1ms 秒开省流量；3D 歌词引擎新增离屏脏标记剪枝，大幅降低手机 60FPS 发热与耗电',
      '修复收藏与最近播放丢失酷狗 sqHash/hiresHash 与 QQ mediaMid 导致回听降级 128k 的问题；本机听歌统计（?）新增纯本地 24 小时节律热力图与最长连续听歌天数',
    ],
  },
  {
    version: 'v2.9.3',
    date: '2026-12-27',
    tag: '断点续听与自愈',
    title: '重启断点续听队列 · WebGL2/iOS 音频上下文自愈 · 桌面多屏窗口记忆与崩溃自恢',
    highlights: [
      '零云端播放会话续听（session-resume.js）：重启应用自动恢复上次播放队列（最多 120 首）、循环模式、音量与精确播放秒数，默认静音就绪、点击播放无缝续听',
      '修复 WebGL2 上下文丢失恢复后残影 FBO 黑屏与 iOS 通话/蓝牙打断后 AudioContext interrupted 静音问题；桌面端新增多显示器安全窗口坐标记忆与渲染进程崩溃 4 秒冷却自动恢复',
    ],
  },
  {
    version: 'v2.9.2',
    date: '2026-12-27',
    tag: '稳定性与转化',
    title: '切歌竞态彻底消除 · 本地 FLAC 内存零泄漏 · 网关 HEAD 代理/延迟遥测 · 官网同步 v2.9.1',
    highlights: [
      '新增 playback-guard.js 单调世代锁：快速连切曲目时旧异步请求自动作废，彻底消除串歌/错词/错配色竞态；并追踪回收本地拖入音频 Blob URL 防止长时听歌内存堆积',
      '服务端 /api/proxy/audio 补齐 HEAD 探测与 502 优雅降级，/api/health 暴露分路由 p50/p95 延迟与错误率环状遥测；官网同步全 6 端 v2.9.1 实测 SHA-256 并新增一键复制校验值与分系统安装提示',
    ],
  },
  {
    version: 'v2.9.1',
    date: '2026-12-27',
    tag: '真机专项修复',
    title: 'iOS / 安卓 / 鸿蒙真机底层与 360px/390px 像素级移动端布局精修',
    highlights: [
      '彻底修复 iOS「检索异常: The string did not match the expected pattern.」：原生桥接提前至 capacitorDidLoad()、转义 U+2028/U+2029 并统一搜索/榜单/专辑/歌单安全 JSON 解析',
      '消除安卓/鸿蒙白色标题栏与冷启动安全区丢失（values-v29 暗色全面屏 + onPageLoaded/onPageEnd 注入），并在 360×800 / 390×844 像素级实测全绿修复音质弹窗遮挡、搜索框右溢、底栏遮挡与封面四键折行',
    ],
  },
  {
    version: 'v2.9.0',
    date: '2026-12-27',
    tag: '百套件里程碑',
    title: '第 25 种星云宇宙「九曜星曼陀罗」· 100 大测试套件 275 项全绿 · v2.8.0 全端同步',
    highlights: [
      '89,000+ GPU 粒子化作东方天象圣境「九曜星曼陀罗」（快捷键 M / 官网巡游 #21）：九瓣玫瑰几何晶核随鼓点绽放、九曜行星宝石环逆向绕转、十八重彩窗光环随频谱呼吸与螺旋星尘柱',
      '同步最新全 6 端 v2.8.0 实测 SHA-256 与 V2.9 动态横幅/分享卡片，全项目正式突破 100 大自动化测试套件与 275 项测试 100% 全绿里程碑',
    ],
  },
  {
    version: 'v2.8.3',
    date: '2026-12-27',
    tag: '队列健康体检',
    title: '零云端歌单与队列健康体检仪（🩺 体检：重复率/元数据/音源均衡评分 · 99 套件）',
    highlights: [
      '队列页新增「🩺 体检」零云端诊断引擎（playlist-health.js）：毫秒级扫描精确与跨平台模糊重复曲目、缺封面/缺时长元数据、歌手与多平台音源分布并生成 0–100 健康分',
      '新增 playlist-health.test.mjs 单元测试，全项目达 269 项自动化测试（99 大套件 100% 全绿）',
    ],
  },
  {
    version: 'v2.8.2',
    date: '2026-12-27',
    tag: '音色倾斜 EQ',
    title: '录音室巴克桑德尔单旋钮音色倾斜均衡器（温暖复古 ↔ 空气通透 · 98 套件）',
    highlights: [
      '母带链路新增经典 Baxandall 单滑杆音色倾斜均衡器（340Hz 低架与 2100Hz 高架 ±6dB 零和对称联动）：一指平滑切换模拟温暖感与水晶空气感，点击数值一键归零',
      '新增 master-tone.test.mjs 声学对称性单元测试，全项目突破 266 项自动化测试（98 大套件 100% 全绿）',
    ],
  },
  {
    version: 'v2.8.1',
    date: '2026-12-27',
    tag: '悬浮歌词',
    title: '桌面悬浮歌词升级：4 套高对比配色（含纯白暗底胶囊）+ 字号记忆 + 精简单行切换',
    highlights: [
      '桌面端透明悬浮歌词条新增「🎨 配色切换」（跟随封面 / 纯白高对比 / 琥珀暖金 / 翡翠极光）与「译」精简单行开关，自动记忆字号（0.70x–1.65x）与偏好，白底办公文档上同样清晰锐利',
      '新增 desktop-lyrics-prefs.test.mjs 单元测试，全项目突破 263 项测试（97 大套件 100% 全绿）',
    ],
  },
  {
    version: 'v2.8.0',
    date: '2026-12-27',
    tag: '2.8 重大里程碑',
    title: '第 24 种星云宇宙「琉璃光瀑」· 官网 20 形态达成 · 260 项测试全绿里程碑',
    highlights: [
      '89,000+ GPU 粒子化作液态光学喷泉「琉璃光瀑」（快捷键 F / 官网巡游 #20）：高压水晶光柱随鼓点直冲穹顶，八道真实抛物线液态光弧倾泻激起同心涟漪与彩虹水雾',
      '全栈刷新 README V2.8 动态横幅与 Open Graph 分享卡片，全项目自动化测试正式达成 260 项（96 大套件 100% 全绿）里程碑',
    ],
  },
  {
    version: 'v2.7.4',
    date: '2026-12-27',
    tag: '对数助眠 & 同步',
    title: '45 秒人耳等响对数助眠渐隐曲线 + 全 6 端 v2.7.0 实测 SHA-256 同步 · 95 大测试套件',
    highlights: [
      '睡眠定时升级为 45 秒韦伯-费希纳等响 S 型对数渐隐（sleep-fader.js），告别突兀切停，睡前音乐与星云视觉平滑沉入静谧星夜',
      '同步最新全 6 端 v2.7.0 重大里程碑（23 宇宙量子磁通环 + Spotlight ⌘K + 立体声相位仪）实测 SHA-256 至官网下载中心，全项目达 255 项测试（95 大套件全绿）',
    ],
  },
  {
    version: 'v2.7.3',
    date: '2026-12-27',
    tag: '250+ 测试里程碑',
    title: '本机最近搜索历史胶囊 + 一键热搜发现条 · 正式突破 250 项自动化测试',
    highlights: [
      '搜索面板顶部新增 12 条有界本机 LRU 最近搜索历史胶囊（单击复搜、右键单删、一键清空）与首次免输入热搜发现标签，手机端与桌面端检索更顺手',
      '新增 search-history.test.mjs 单元测试，全项目正式突破 252 项自动化测试（94 大套件 100% 全绿）',
    ],
  },
  {
    version: 'v2.7.2',
    date: '2026-12-27',
    tag: '熔断器 & 书签',
    title: '多音源三态熔断器（防卡死自愈）+ 曲目时间轴热标书签（📌 标亮点）',
    highlights: [
      '服务端跨平台检索接入零依赖三态熔断器（server/circuit-breaker.mjs）：单一音源连续失败 3 次自动 0ms 快速熔断并指数退避（45s→300s），避免拖慢其余 4 路健康音源并支持到期自动探活自愈',
      '播放器新增「📌 标亮点」曲目时间轴热标书签（自动截取当前歌词命名、单击直跳、右键删除），全项目自动化测试突破 249 项（93 大套件 100% 全绿）',
    ],
  },
  {
    version: 'v2.7.1',
    date: '2026-12-27',
    tag: '网关缓存',
    title: '零依赖网关有界 TTL LRU 缓存 + 并发请求合并（搜索与歌词复访 <2ms 秒开）',
    highlights: [
      '服务端音乐网关新增有界 TTL LRU 缓存与并发请求合并引擎（server/ttl-cache.mjs）：重复跨平台搜索与歌词拉取毫秒级响应（X-Aether-Cache），彻底消除并发雪崩并降低上游限流风险，/api/health 实时暴露命中率',
      '新增 ttl-cache.test.mjs 单元测试，全项目自动化测试突破 243 项（91 大套件 100% 全绿）',
    ],
  },
  {
    version: 'v2.7.0',
    date: '2026-12-27',
    tag: '2.7 重大里程碑',
    title: '第 23 种星云宇宙「量子磁通环」+ 90 大测试套件 / 240 项全绿里程碑',
    highlights: [
      '89,000+ GPU 粒子化作超导托卡马克「量子磁通环」（快捷键 V / 官网巡游 #19）：螺旋磁约束等离子环、12 组随频谱呼吸的 D 形超导线圈、底鼓驱动极向喷流与外层偶极磁力弧',
      '全栈刷新 README V2.7 动态横幅与 Open Graph 分享卡片，全项目自动化测试正式达成 240 项与 90 大套件 100% 全绿里程碑',
    ],
  },
  {
    version: 'v2.6.5',
    date: '2026-12-27',
    tag: '立体声相位仪',
    title: '录音室利萨如立体声相位示波器（Goniometer）与实时相位相关度 Φ 仪',
    highlights: [
      '侧边「歌词与画面」新增「相位仪」开关（goniometer.js）：实时采集真立体声 L/R 波形绘制 45° Mid/Side 利萨如矢量云与皮尔逊相位相关度条（Φ -1.0~+1.0），直观观测 Mid/Side 声场宽度与声道平衡变化',
      '新增 goniometer.test.mjs 立体声相关度与矢量投影单测，全项目达 236 项自动化测试（89 大套件 100% 全绿）',
    ],
  },
  {
    version: 'v2.6.4',
    date: '2026-12-27',
    tag: 'DJ 编排 & 同步',
    title: '全 6 端 v2.6.0 实测 SHA-256 同步 + 零云端 DJ 能量曲线队列编排（暖场→高潮→舒缓）',
    highlights: [
      '同步最新全 6 端 v2.6.0 重大里程碑实测 SHA-256 校验码与包体积至官网下载中心（含 22 宇宙、渲染主循环热修、LUFS 遥测与全绿 iOS IPA）',
      '队列页新增「🎛 DJ 编排」零云端能量弧排序（支持 Live 暖场→高潮→舒缓曲线与深夜渐静双模式切换，无缝接入 20 步撤销栈），全项目达 233 项测试（88 大套件全绿）',
    ],
  },
  {
    version: 'v2.6.3',
    date: '2026-12-27',
    tag: '声道平衡 & DAC',
    title: '发烧级左右声道平衡（防削波余弦衰减）+ USB DAC/蓝牙输出设备切换 · 230 项测试里程碑',
    highlights: [
      '音频母带链路新增零削波余弦左右声道平衡滑杆（-100% L ↔ 居中 C ↔ +100% R，点击标签一键归中）与 Web Audio 输出设备切换（支持直切 USB DAC / 耳机 / 蓝牙音箱）',
      '新增 audio-balance.test.mjs 单元测试，全项目自动化测试正式突破 230 项（87 大套件 100% 全绿）',
    ],
  },
  {
    version: 'v2.6.2',
    date: '2026-12-27',
    tag: '命令面板',
    title: 'Apple Spotlight 液态玻璃命令面板（Ctrl/⌘+K 中英模糊直达全部 22 宇宙与工坊）',
    highlights: [
      '顶部栏新增「⌘K」与全局 Ctrl+K / Cmd+K 液态玻璃命令面板（command-palette.js）：支持中英文模糊检索并一键直达 22 种粒子宇宙、5 套一键场景、5 段 EQ、5 档空间声场及 12 项创作/同步/遥测工具',
      '新增 command-palette.test.mjs 模糊排序与键盘交互单测，全项目自动化测试突破 227 项（86 大套件 100% 全绿）',
    ],
  },
  {
    version: 'v2.6.1',
    date: '2026-12-27',
    tag: '队列搜索',
    title: '播放队列多语法实时筛选（歌名/平台/时长/排除词）· 85 大测试套件达成',
    highlights: [
      '播放队列页新增实时多语法筛选框（queue-filter.js）：无损支持歌名/歌手/专辑模糊匹配、平台过滤（pf:qq / pf:ncm / pf:local / pf:free）、时长过滤（<4m / >5m）与排除词（-live），并实时汇总匹配首数与总时长',
      '新增 queue-filter.test.mjs 单元测试，全项目自动化测试突破 224 项（85 大套件 100% 全绿）',
    ],
  },
  {
    version: 'v2.6.0',
    date: '2026-12-27',
    tag: '2.6 重大里程碑',
    title: '第 22 种星云宇宙「琉璃珊瑚海」+ 221 项测试全绿 + 全站 V2.6 视觉焕新',
    highlights: [
      '89,000+ GPU 粒子化作深海荧光「琉璃珊瑚海」（快捷键 R / 官网巡游 #18）：水波焦散礁床、7 扇随频谱舒展摇曳的海扇珊瑚、5 簇随底鼓绽放的发光海葵与螺旋上升浮游星泡',
      '同步更新 README V2.6 动态 SVG 视觉横幅与 Open Graph 分享卡片，全项目自动化测试突破 221 项（84 大套件 100% 全绿）',
    ],
  },
  {
    version: 'v2.5.6',
    date: '2026-12-27',
    tag: 'SHA-256 同步',
    title: '全 6 端 v2.5.3 实测 SHA-256 同步（iOS 全绿回归）+ 官网一键「🔗 分享宇宙」互动卡片闭环',
    highlights: [
      '同步最新全 6 端（含修复 Xcode 16.4 构建的 iOS 零端口原生 HTTP 桥 IPA 与签名版 Android/鸿蒙 APK）实测 SHA-256 校验码与包体积至官网下载中心',
      '官网 2.0 首屏控制台新增「🔗 分享宇宙」一键生成含当前 89K+ 粒子形态、实时星云色板与歌词金句的 share.html 互动卡片链接，全项目突破 218 项测试（83 大套件 100% 全绿）',
    ],
  },
  {
    version: 'v2.5.5',
    date: '2026-12-27',
    tag: '关键热修 & LUFS',
    title: '关键渲染主循环作用域热修 + ITU-R BS.1770 K 加权 LUFS 与 4× 真实峰值遥测',
    highlights: [
      '深度静态作用域审计捕获并修复了 breathingCoach / audioMeter 误声明于 bindEvents() 内部导致 frame(now) 渲染循环异常中断的严重隐患，并固化 app-scope-guard 永久回归防线',
      '遥测 HUD（快捷键 I）升级 ITU-R BS.1770 K 加权实时 LUFS（瞬时/短期/门限积分）与 4× Catmull-Rom 采样间真实峰值（dBTP）监测，全项目突破 216 项自动化测试（82 大套件 100% 全绿）',
    ],
  },
  {
    version: 'v2.5.4',
    date: '2026-12-27',
    tag: '歌词工坊',
    title: '交互式歌词打轴工坊（Space 实时打轴）+ LRC/SRT 导出与 MIDI 关键缺陷修复',
    highlights: [
      '侧边栏新增「⏱ 歌词打轴」交互式工坊（lyric-syncer.js）：支持粘贴纯文本歌词、随播放按空格逐行精准打轴、撤销与 ±0.15s 全局微调，并可一键应用至 3D 粒子舞台或导出标准 .lrc',
      '代码审计修复 LRC/SRT 字幕导出与 MIDI 硬件爆发时 4 处潜在单例调用缺陷并加入静态回归防线，全项目突破 210 项自动化测试（81 大套件 100% 全绿）',
    ],
  },
  {
    version: 'v2.5.3',
    date: '2026-12-27',
    tag: '80 套件里程碑',
    title: '零云端「星云听歌人格档案」年度报告卡片 · 80 大测试套件里程碑',
    highlights: [
      '「? 统计」升级本机年度听歌人格引擎（taste-card.js）：纯设备端推导 4 类听歌人格（深夜星海漫游者 / 单曲循环收藏家 / 全能跨平台猎手 / 液态玻璃策展人）与曲风多元度并支持一键复制分享',
      '新增 taste-card.test.mjs 单元测试，全项目正式突破 207 项自动化测试与 80 大套件 100% 全绿',
    ],
  },
  {
    version: 'v2.5.2',
    date: '2026-12-27',
    tag: '队列增强',
    title: '播放队列 20 步撤销快照栈 + 一键复制 Markdown 曲目清单',
    highlights: [
      '队列面板新增「↩ 撤销」与「📋 复制清单」：智能打乱或跨平台去重前自动留存不可变快照一键无损回退，并支持一键导出带时长与来源平台的标准 Markdown 歌单',
      '新增 queue-history.test.mjs 不可变快照与格式化测试（205 项自动化测试 / 79 套件全绿）',
    ],
  },
  {
    version: 'v2.5.1',
    date: '2026-12-27',
    tag: '声场矩阵',
    title: '录音室级 Mid-Side 立体声声场宽度矩阵与单声道相位校验',
    highlights: [
      '新增 stereo-width.js 等功率 2×2 Mid/Side 声像矩阵（单声道 / 原声直通 / 宽银幕 +32% / 星云拓宽 +60%），单耳佩戴可一键切单声道，拓宽声场自动恒功率防削波',
      '新增 stereo-width.test.mjs 矩阵功率守恒单元测试（203 项自动化测试 / 78 套件全绿）',
    ],
  },
  {
    version: 'v2.5.0',
    date: '2026-12-27',
    tag: '2.5 里程碑',
    title: '2.5 里程碑 · 第 21 个 GPU 粒子宇宙「琉璃生命树」+ 突破 200 项自动化测试（77 套件全绿）',
    highlights: [
      '全新 21 号 GPU 宇宙「琉璃生命树（快捷键 Y / 官网 #17）」：螺旋棱晶树干与展根、6 脉对称拱形分枝、随底鼓绽放的 7 团发光花冠与漫天飘浮星火萤光',
      '全站自动化测试正式迈过 200 项大关（77 大套件 100% 全绿），同步焕新 V2.5 动效头图、OG 卡片与中英双语/深链映射',
    ],
  },
  {
    version: 'v2.4.4',
    date: '2026-12-27',
    tag: '体验精修',
    title: '液态玻璃波形进度条（含 A-B 区间高亮）+ 全站键盘无障碍焦点环与 ARIA 语义',
    highlights: [
      '底部进度槽升级为嵌入式液态玻璃声波波形条（waveform-peaks.js），实时映射当前主题渐变已播/未播波峰并可视化高亮 A-B 精听循环区间',
      '播放器与官网全面补齐 :focus-visible 发光焦点环、进度条 slider 语义与 Toast aria-live 播报（195 项自动化测试 / 76 套件全绿）',
    ],
  },
  {
    version: 'v2.4.3',
    date: '2026-12-27',
    tag: '智能歌单',
    title: '零云端本机智能情境歌单策展（高频循环/尘封宝藏/深夜静听/跨库漫游）· 75 套件里程碑',
    highlights: [
      '「我的」曲库新增 4 套一键本机智能情境歌单（高频循环 / 尘封宝藏 / 深夜静听 / 跨库漫游），纯设备端聚合收藏、播放历史、自建歌单与本地无损曲库并按歌手打散去重',
      '新增 smart-curator.test.mjs 单元测试覆盖时段推荐与多源排名，全站突破 192 项自动化测试（75 大套件 100% 全绿）',
    ],
  },
  {
    version: 'v2.4.2',
    date: '2026-12-27',
    tag: '发烧音频',
    title: '发烧级智能尾白静音跳过（Smart Trailing-Silence Trimmer）',
    highlights: [
      '音效栏新增「跳过尾白」开关：仅在长曲最后 18 秒且进度 ≥75% 后监测持续 1.8 秒低于 -50 dBFS 的纯静音尾白，平滑衔接下一首且绝不误切曲中轻声段落',
      '新增 silence-trimmer.test.mjs 边界保护与单次触发测试（189 项自动化测试 / 74 套件全绿）',
    ],
  },
  {
    version: 'v2.4.1',
    date: '2026-12-27',
    tag: '深链闭环',
    title: '分享卡片 → 89K+ 实时舞台深链闭环与 PWA 离线预缓存',
    highlights: [
      '扫码打开好友分享卡片并点击「在线试玩」后，自动将好友的专属星云配色与粒子宇宙形态深链同步到官网主舞台并触发欢迎星芒爆发',
      '官网 Service Worker 预缓存 share.html 与 share-deeplink.js，新增 20 宇宙映射与色值转换测试（186 项自动化测试 / 73 套件全绿）',
    ],
  },
  {
    version: 'v2.4.0',
    date: '2026-12-27',
    tag: '全球增长里程碑',
    title: '2.4 全球增长里程碑 · README 动效矢量头图与徽章 + 英文导览 + 抖音B站预设 + 二维码落地页',
    highlights: [
      '圆满交付 D 批次增长全家桶：新增零外链 SMIL 动效矢量头图 docs/hero-banner.svg、全套 Shields 徽章与中英双语 README 导览，焕新 V2.4 OG 社交分享头图',
      '集齐中英双语界面、分享卡片互动落地页 share.html 与抖音/B站一键导出预设，全站突破 183 项自动化测试（72 大套件 100% 全绿）',
    ],
  },
  {
    version: 'v2.3.3',
    date: '2026-12-27',
    tag: '创作者预设',
    title: '歌词视频一键发抖音 / B站 / 小红书 / 朋友圈导出预设与爆款文案复制',
    highlights: [
      '创作工坊新增一键平台预设（抖音 9:16 1080P / B站 16:9 30s 宽银幕 / 小红书黑胶 / 朋友圈 1:1），自动配置分辨率、模板、安全区与 <50MB 码率预算',
      '支持一键复制当前曲目金句与平台热门标签（#AetherPulse / #音乐可视化 等）直接发稿，全站达 181 项自动化测试（71 套件全绿）',
    ],
  },
  {
    version: 'v2.3.2',
    date: '2026-12-27',
    tag: '分享落地页',
    title: '分享卡片二维码专属互动落地页（website/share.html）· 70 大测试套件里程碑',
    highlights: [
      '导出的液态玻璃分享卡片二维码现直达专属互动落地页 share.html，扫码即现同款歌名/金句/主题星芒流光卡片（支持中英双语切换与一键进入 89K+ 舞台或免费下载 6 端）',
      '新增 public/js/share-link.js 紧凑编解码与 XSS/色值净化，全站突破 178 项自动化测试（70 大套件 100% 全绿）',
    ],
  },
  {
    version: 'v2.3.1',
    date: '2026-12-27',
    tag: '中英双语',
    title: '全栈中英双语界面（English UI）与一键无刷新语言切换',
    highlights: [
      '新增零依赖 public/js/i18n.js 双语引擎，覆盖全播放器导航、20 大粒子宇宙、5 套场景预设、抽屉曲库与音质选单，支持浏览器语言自动识别与顶部 EN/中文 一键无刷新切换',
      '官网 2.0 同步接入顶部 EN/中文 双语切换并新增 i18n.test.mjs 100% 键值一致性守卫测试（175 项自动化测试 / 69 套件全绿）',
    ],
  },
  {
    version: 'v2.3.0',
    date: '2026-12-27',
    tag: '性能与安全里程碑',
    title: '2.3 性能与质量里程碑 · 零依赖局域网同步 TLS 加密 + 11 大解析器 Fuzz 护城河（172 项测试）',
    highlights: [
      '新增 server/lan-tls.mjs 纯 Node ECDSA P-256 自签 X.509 v3 证书引擎与 SHA-256 指纹防中间人校验，支持局域网扫码双向同步端到端 HTTPS 加密传输',
      '新增 parser-fuzz.test.mjs 覆盖歌词/歌单/场景码/ReplayGain/网关/脱敏等 11 大解析器千次对抗 Fuzz 测试，全站突破 172 项自动化测试（68 套件全绿）',
    ],
  },
  {
    version: 'v2.2.8',
    date: '2026-12-27',
    tag: 'WebGPU/极速启动',
    title: 'WebGPU 计算着色器路径探测与优雅回退 + 首帧零阻塞极速启动优化',
    highlights: [
      '新增 webgpu-probe.js 异步探测显卡 WebGPU 算力与 128 线程 WGSL 计算管线原型（高配显卡最高支持 262K 粒子预估），无支持环境零报错优雅回退 WebGL2',
      '重构启动链（boot-profiler.js）：首帧粒子与动态封面在 16ms 内先绘再异步水合歌单/更新探测/WebGPU 探测，大幅压缩冷启动白屏等待（167 项测试 / 66 套件全绿）',
    ],
  },
  {
    version: 'v2.2.7',
    date: '2026-12-27',
    tag: '性能优化',
    title: '自适应实时 FPS 粒子性能分档自动降级与迟滞回升引擎',
    highlights: [
      '新增 perf-governor.js 四档自适应稳帧调度（奇观 → 均衡 → 省电 → 极限稳帧 14K），自动档遇 GPU 持续掉帧时平滑降档防卡顿发烫，满帧后迟滞回升且不突破设备上限',
      '新增 perf-governor.test.mjs 单元测试覆盖硬件分档、防抖冷却与满帧回升逻辑（161 项自动化测试 / 64 套件全绿）',
    ],
  },
  {
    version: 'v2.2.6',
    date: '2026-12-27',
    tag: '移动端专修',
    title: 'iOS 原生直连 HTTP 桥修复搜索异常 + 手机端播放器排版精修 + 跨平台模糊去重',
    highlights: [
      'iOS 新增零端口 WKScriptMessageHandler 原生 URLSession HTTP 桥并自动恢复后台代理，彻底根治 WebKit「The string did not match the expected pattern」检索报错与加载卡死',
      '精修手机端顶部栏/封面单行药丸按钮/音质弹窗避让进度条与防透字/底部安全 Toast 及 Android/鸿蒙暗色 NoActionBar；队列去重升级跨平台模糊匹配并挂载备选镜像源（158 项测试 / 63 套件全绿）',
    ],
  },
  {
    version: 'v2.2.5',
    date: '2026-12-27',
    tag: '发烧音频',
    title: '发烧级 ReplayGain 峰值保护响度归一 + 同步 v2.1.7 全端 SHA-256 校验',
    highlights: [
      '新增 replaygain.js 标准 ReplayGain 增益与峰值标签解析，并在音频输入总线执行 ≤0.99 峰值防削波响度归一，保障本地无损曲库跨专辑听感均衡零破音',
      '同步实测发布的 v2.1.7（含 19 宇宙/BS2B 串音/双耳脑波/手机端陀螺仪）全 6 端官方 SHA-256 校验至官网下载中心，全项目测试达 152 项（61 大套件全绿）',
    ],
  },
  {
    version: 'v2.2.4',
    date: '2026-12-27',
    title: '哈曼目标耳机/扬声器「设备声学补偿 AutoEQ」+ 150 项自动化测试（60 大套件全绿）',
    highlights: [
      'EQ 面板新增 5 套热门设备声学补偿曲线（AirPods Pro 2 / Sony XM4-5 祛闷 / 开放式大耳补潜 / 轻薄本外放 / 车载抗路噪），一键贴合哈曼曲线自然听感',
      '新增 headphone-autoeq.test.mjs 补偿限幅与混合单元测试，全项目正式突破 150 项自动化测试（60 大套件 100% 全绿）',
    ],
  },
  {
    version: 'v2.2.3',
    date: '2026-12-27',
    title: '实时乐理调性识别与 Camelot 和声混音轮（Krumhansl-Schmuckler 12 半音色度分析）',
    highlights: [
      '实时将 Web Audio FFT 频谱映射为 12 半音色度向量并执行 Krumhansl-Schmuckler 大小调相关性识别，在遥测 HUD（快捷键 I）实时显示当前曲目调式与 DJ Camelot 编码（如 KEY Am (8A) / KEY C (8B)）',
      '新增 key-estimator.test.mjs 大小调识别与 440Hz 音高投影测试，全项目自动化测试突破 147 项（59 大套件全绿）',
    ],
  },
  {
    version: 'v2.2.2',
    date: '2026-12-27',
    title: '一键「跳至副歌」高潮锚点智能定位 + 双语歌词关键词检索',
    highlights: [
      '音效歌词栏新增「跳至副歌」按钮（#btnJumpChorus）：自动识别全曲重复高频副歌段（过滤词曲制作人元信息，纯音乐自动落至 35% 黄金段落）并一键跳转，录屏 9:16 歌词大片零等待',
      '新增 lyric-search.test.mjs 副歌锚点与双语检索测试，全项目自动化测试达 145 项（58 大套件全绿）',
    ],
  },
  {
    version: 'v2.2.1',
    date: '2026-12-27',
    title: 'DJ 等功率智能衔接「BPM 契合度平滑过渡引擎」（支持倍拍/半拍识别）',
    highlights: [
      '侧边栏新增「DJ 智衔」开关（#chkDjAutoFade）：实时比对前后两曲 BPM（含倍速/半拍谐波识别），自动规划等功率余弦正弦无声压塌陷切歌时长',
      '新增 dj-transition.test.mjs 节拍契合与等功率守恒测试，全项目自动化测试达 143 项（57 大套件全绿）',
    ],
  },
  {
    version: 'v2.2.0',
    date: '2026-12-27',
    title: 'Aether Pulse 2.2：集齐 20 大星云宇宙（新增星象浑天仪）+ 140 项测试全绿 + v2.1.3 校验同步',
    highlights: [
      '新增第 20 种 GPU 粒子宇宙「星象浑天仪」（四重嵌套三维星刻环 + 十二宫刻度 + 脉动太阳核心，快捷键 O / 官网巡游条「星象浑天仪」），刷新 README 与 V2.2 分享卡片',
      '同步实测发布的 v2.1.3 全 6 端 SHA-256 摘要至官网下载清单，全项目正式突破 140 项自动化测试（56 大套件 100% 全绿）',
    ],
  },
  {
    version: 'v2.1.7',
    date: '2026-12-27',
    title: '第 19 种星云宇宙「星弦竖琴」：24 根实时频谱驻波振动的琉璃音乐会竖琴',
    highlights: [
      '89,000+ GPU 粒子构筑曲线琉璃竖琴拱架与 24 根直连实时 FFT 频段的发光琴弦，每根琴弦按基频+二次谐波驻波方程真实拨动振动（播放器快捷键 E / 官网巡游条「星弦竖琴」）',
      '同步接入智能乐段导播静谧主歌池与全端 19 宇宙一致守卫，全项目自动化测试达 137 项（55 大套件全绿）',
    ],
  },
  {
    version: 'v2.1.6',
    date: '2026-12-27',
    title: '发烧级耳机自然串音「BS2B 护耳声场」（轻柔护耳 / 近场监听 / 温暖黑胶）',
    highlights: [
      '音频链路新增真实声学头影低通滤波（520–700Hz）+ 亚毫秒双耳声程延时（260–350μs）立体声串音矩阵，显著缓解久戴耳机听觉疲劳并还原桌面近场音箱自然结像',
      '新增 crossfeed-dsp.test.mjs 声学延时与能量防削波单元测试，全项目自动化测试突破 135 项（54 大套件全绿）',
    ],
  },
  {
    version: 'v2.1.5',
    date: '2026-12-27',
    title: '第 18 种星云宇宙「星沙漏斗」：双曲面晶莹沙漏 + 倾泻流光沙柱与底鼓星尘锥堆',
    highlights: [
      '89,000+ GPU 粒子聚成上下对称双曲面玻璃沙漏、中央持续向下倾泻的星光沙柱与随鼓点起伏的锥形星沙堆（播放器快捷键 H / 官网巡游条「星沙漏斗」）',
      '同步接入智能乐段导播蓄力池与全端 18 宇宙一致守卫，全项目自动化测试突破 133 项（53 大套件全绿）',
    ],
  },
  {
    version: 'v2.1.4',
    date: '2026-12-27',
    title: '第 17 种星云宇宙「极光幕布」+ 实时 dBFS 峰值电平与三频均衡遥测 + v2.0.8 校验同步',
    highlights: [
      '89,000+ GPU 粒子聚成三重太阳风磁力线极光丝幕随频谱舞动（快捷键 A / 官网巡游条「极光幕布」）；遥测条（快捷键 I）新增 RMS/Peak-Hold dBFS 电平与三频听感均衡分析',
      '同步实测发布的 v2.0.8 全 6 端 SHA-256 校验至官网下载清单，全项目自动化测试突破 131 项（52 大套件全绿）',
    ],
  },
  {
    version: 'v2.1.3',
    date: '2026-12-27',
    title: '零素材立体声「双耳脑波节拍」（α 专注 / θ 冥想 / δ 深眠 / γ 敏锐）',
    highlights: [
      '基于纯 Web Audio 双声道独立正弦载波合成左右耳频差节拍（10Hz α / 6Hz θ / 2.5Hz δ / 40Hz γ），可与任意曲目、细雨星风白噪音及呼吸引导自由叠加',
      '新增 binaural-beats.test.mjs 频差精度与静音保护测试，全项目正式突破 50 大测试套件（127 项单元测试 100% 全绿）',
    ],
  },
  {
    version: 'v2.1.2',
    date: '2026-12-27',
    title: '正念呼吸引导「星云同频」（4-4-4-4 方块 / 4-7-8 助眠 / 5.5s 心率共振）',
    highlights: [
      '侧边栏新增三档正念呼吸引导，以平滑余弦曲线驱动 89,000+ 星云粒子随吸气缓缓舒展、屏息微光凝滞、呼气温柔归海，搭配细雨/星风白噪音打造沉浸冥想助眠空间',
      '新增 breathing-guide.test.mjs 呼吸周期与平滑扩张测试，全项目自动化测试达 125 项（49 大套件全绿）',
    ],
  },
  {
    version: 'v2.1.1',
    date: '2026-12-27',
    title: '第 16 种星云宇宙「星环土星」：26.7° 倾角气态行星 + 卡西尼环缝开普勒双星环与伴星卫',
    highlights: [
      '89,000+ GPU 粒子化作真实 26.7° 轴倾角扁球气态行星、带卡西尼暗缝的开普勒差速内外双星环与 3 颗巡游牧羊星卫（播放器快捷键 G / 官网巡游条「星环土星」）',
      '同步接入智能乐段导播静谧主歌池与全端 16 宇宙一致守卫，全项目自动化测试突破 123 项（48 大套件全绿）',
    ],
  },
  {
    version: 'v2.1.0',
    date: '2026-12-27',
    title: 'Aether Pulse 2.1：15 大星云宇宙（新增莫比乌斯环）+ 官网手机端陀螺仪 + 121 项测试全绿',
    highlights: [
      '新增第 15 种 GPU 粒子宇宙「莫比乌斯环」（(3,5) 编织三维结丝带随低频呼吸扭转，播放器快捷键 K / 官网巡游条「莫比乌斯环」），刷新 README 与 V2.1 分享封面',
      '集齐 15 大粒子宇宙、官网 375/390/430px 手机端自适应降档与陀螺仪流光、Web MIDI 联控、双语 LRC/SRT 导出、低音激励、Slowed/K歌 与双屏副舞台，全项目测试突破 121 项（47 大套件全绿）',
    ],
  },
  {
    version: 'v2.0.9',
    date: '2026-12-27',
    title: '一键导出双语 .LRC / 剪映 .SRT 字幕（烘焙 ±0.25s 校准偏移）+ 副歌金句智能提炼',
    highlights: [
      '歌词面板新增「导出 LRC」与「导出 SRT」按钮，自动烘焙逐曲手动校准后的 ±0.25s 时间轴偏移与双语译文，直接拖入剪映 / CapCut / Premiere 即可制作歌词大片',
      '内置副歌金句智能打分器（自动过滤作词/作曲/编曲元信息），全项目自动化测试达 119 项（46 大套件全绿）',
    ],
  },
  {
    version: 'v2.0.8',
    date: '2026-12-27',
    title: 'Web MIDI 硬件键盘 / 打击垫舞台联控：实时弹奏触发 89K+ 星芒爆发与调制轮操控',
    highlights: [
      '支持接入 USB / 蓝牙 MIDI 键盘与打击垫（#chkMidiStage）：音高映射空间位置、力度控制八芒星爆发与强击三色星云变幻，CC1 调制轮直控粒子密度，支持热插拔',
      '新增 midi-bridge.test.mjs 协议解码与舞台映射单元测试，全项目自动化测试突破 117 项（45 大套件全绿）',
    ],
  },
  {
    version: 'v2.0.7',
    date: '2026-12-27',
    title: '心理声学亚谐波「低音激励」+ 母带软削波防破音 + v2.0.5 全端 SHA-256 同步',
    highlights: [
      '音频链路新增并行 <115Hz 亚谐波管感低音激励（2× 过采样 WaveShaper + 48Hz 去直流）与母带防削波软限幅，让轻薄本外放与入耳耳机也能听出饱满深潜重低音',
      '同步全 6 端实测发布的 v2.0.5 SHA-256 摘要至官网零代理清单，全项目自动化测试达 115 项（44 大套件全绿）',
    ],
  },
  {
    version: 'v2.0.6',
    date: '2026-12-27',
    title: '官网移动端深度重排（375/390/430px 真机逐屏校验）+ 性能分级降档 + 陀螺仪流动',
    highlights: [
      '全面重构手机端响应式排版：首屏舞台、液态玻璃控制条、11 形态横向巡游滑条、作品墙、下载中心与日志 FAQ 全部单列无横向滚动、无文字溢出遮挡，所有交互触摸目标 ≥44px',
      '新增 mobile-stage-utils.js 硬件性能自适应粒子分级（桌面 89K / 移动高帧 28K / 均衡 18K / 流畅 12K）+ 帧率自动降档守护 + 手机陀螺仪液态重力流光（兼容 iOS 13+ 授权与 Android 自动启动）',
    ],
  },
  {
    version: 'v2.0.5',
    date: '2026-12-27',
    title: '第 14 种星云形态「混沌蝶影」：GPU 实时洛伦兹混沌吸引子微分流线双翼',
    highlights: [
      '顶点着色器直接执行洛伦兹混沌微分方程流线推进，89,000+ 星芒化作双翼混沌蝴蝶随副歌鼓点飞舞（播放器快捷键 X / 官网巡游条「混沌蝶影」）',
      '同步接入智能乐段导播副歌 Drop 池、RK4 混沌轨迹单元测试与 14 宇宙全端一致性守卫，全项目测试突破 110 项（42 大套件全绿）',
    ],
  },
  {
    version: 'v2.0.4',
    date: '2026-12-27',
    title: '第 13 种星云形态「星海莲台」：三层 8/12/16 瓣琉璃莲随底鼓物理绽放',
    highlights: [
      '89,000+ GPU 粒子聚成三层同心玻璃莲瓣，低频底鼓驱动花瓣实时由合拢向外徐徐绽放，花蕊升腾流光花粉（播放器快捷键 L / 官网巡游条「星海莲台」按键 9）',
      '同步接入智能乐段导播、AETHER1 场景码与全端 13 宇宙一致性测试守卫，自动化测试达 108 项（41 大套件全绿）',
    ],
  },
  {
    version: 'v2.0.3',
    date: '2026-12-27',
    title: '一键 Slowed+Reverb / 蒸汽波 8D / Nightcore 实时磁带变速变调 DSP',
    highlights: [
      '支持任意在线或本地歌曲一键切换「Slowed+Reverb (0.85x 降调混响)」、「蒸汽波 8D (0.78x 暖磁带低通+8D环绕)」、「Nightcore (1.22x 升调高燃)」，零转码实时呈现',
      '新增 tape-fx.test.mjs 半音音高换算测试，全项目自动化测试突破 106 项（40 大套件全绿）',
    ],
  },
  {
    version: 'v2.0.2',
    date: '2026-12-27',
    title: '零延迟实时「伴奏 K 歌」消人声与「纯人声凸显」分频 DSP 引擎',
    highlights: [
      '基于 Mid/Side 声场矩阵新增 165Hz 低频直通保底分频与 2.2kHz 人声存在感滤波：开启「伴奏 K 歌」可在保留饱满鼓点低音的同时削弱中置原唱，搭配逐字 3D 歌词随时开唱',
      '新增 vocal-isolator.test.mjs 单元测试，全项目自动化测试达 104 项（39 大套件全绿）',
    ],
  },
  {
    version: 'v2.0.1',
    date: '2026-12-27',
    title: '三色星云调色盘工坊 + 色彩学和声随机生成器（三角 / 邻近 / 极光霓虹）',
    highlights: [
      '播放器新增实时三色自定义拾色器与「随机星云色」和声生成（确保深空暗底高亮度可读），官网首屏同步支持一键随机重绘全站三色星云',
      '新增 palette-studio.test.mjs 相对亮度与色域单元测试，全项目自动化测试达 102 项（38 大套件全绿）',
    ],
  },
  {
    version: 'v2.0.0',
    date: '2026-12-27',
    title: 'Aether Pulse 2.0：12 大星云宇宙 + 双屏副舞台实时同步 + 100 项测试全绿',
    highlights: [
      '新增「副屏舞台」多屏协同模式（BroadcastChannel 30Hz 零重复出声同步），支持将纯净 89K+ 粒子与 3D 歌词舞台弹出至第二块屏幕全屏展示',
      '集齐 12 大 GPU 粒子宇宙（含 4D 量子魔方 / 深海星母 / 封面点阵 / 声波地形）、3D/8D 空间音频、四通道白噪音叠音、番茄专注、双屏舞台与官网离线 PWA，自动化测试正式突破 100 项（37 大套件全绿）',
    ],
  },
  {
    version: 'v1.9.8',
    date: '2026-12-27',
    title: '第 12 种星云形态「深海星母」：底鼓脉动伞盖 + 16 条流光触须与浮游星火',
    highlights: [
      '89,000+ GPU 粒子化作深空发光水母：12 棱肋脉动伞盖随底鼓收缩推进，16 条波浪流光触须随频谱舒展摇曳（播放器快捷键 J / 官网巡游条「深海星母」）',
      '同步接入智能乐段导播静谧主歌池、AETHER1 场景码与参数曲面单元测试，全项目自动化测试达 92 项（35 大套件全绿）',
    ],
  },
  {
    version: 'v1.9.7',
    date: '2026-12-27',
    title: '第 11 种星云形态「4D 量子魔方」：真实四维超立方体 XW/YZ 超平面旋转透视投影',
    highlights: [
      '89,000+ GPU 粒子沿四维超立方体 32 条棱实时流动，并在 XW 与 YZ 超平面同步旋转后做四维到三维球极透视投影（播放器快捷键 Q / 官网巡游条「4D 魔方」）',
      '同步接入智能乐段导播、AETHER1 场景码与四维拓扑几何单元测试，全项目自动化测试突破 90 项（34 大套件全绿）',
    ],
  },
  {
    version: 'v1.9.6',
    date: '2026-12-27',
    title: '番茄专注计时器（配空灵水晶和弦提示音）+ v1.9.0 全端校验同步',
    highlights: [
      '侧边栏新增 15/3、25/5、45/10 三档番茄专注计时，可搭配细雨/星风/黑胶白噪音沉浸学习，阶段完成自动响起纯合成水晶和弦提示音并绽放星芒',
      '同步 v1.9.0 里程碑版全 6 端实测 SHA-256 摘要至官网下载中心，全项目自动化测试达 88 项（33 大套件全绿）',
    ],
  },
  {
    version: 'v1.9.5',
    date: '2026-12-27',
    title: '零素材纯算法氛围白噪音叠音台（细雨 / 星风 / 黑胶底噪 / 壁炉微火）',
    highlights: [
      '0 KB 外部音频素材，纯数学实时合成 7 阶粉红噪声细雨、布朗噪声星风、黑胶微爆音与壁炉火声，支持多通道自由叠加陪伴学习/助眠',
      '新增 ambient-mixer.test.mjs 声学频谱倾斜度与脉冲测试，全项目自动化测试达 86 项（32 大套件全绿）',
    ],
  },
  {
    version: 'v1.9.4',
    date: '2026-12-27',
    title: '智能队列管理：下一首插队 + 上下排序 + 去重 + 歌手打散随机重排',
    highlights: [
      '搜索/榜单/专辑/歌单曲目新增「下一首插队」(⏭)，队列页新增单曲上下移、一键去重与歌手打散智能随机（避免同一歌手连播）',
      '新增 queue-ops.test.mjs 队列算法测试，全项目自动化测试达 84 项（31 大套件全绿）',
    ],
  },
  {
    version: 'v1.9.3',
    date: '2026-12-27',
    title: '纯本机听歌统计报告 + 全快捷键速查玻璃浮窗（按 ? 一键唤出）',
    highlights: [
      '零云端上报纯本地统计累计聆听次数、估算时长、红心收藏、活跃时段画像与 Top 5 最常聆听歌手',
      '新增快捷键速查浮窗（按 ? 一键查看全部 12 项形态/运镜/壁纸/遥测/节拍/歌词微调快捷键），自动化测试突破 81 项（30 大套件全绿）',
    ],
  },
  {
    version: 'v1.9.2',
    date: '2026-12-27',
    title: 'A-B 区间精听循环 + 逐曲歌词时间轴 ±0.25s 毫秒级校准',
    highlights: [
      '新增三态「A-B 循环」区间复读（副歌精听、练唱或 9:16 歌词短视频精准录屏利器）',
      '新增逐曲歌词同步微调（±0.25s 步进，快捷键 [ / ]，单曲自动记忆偏移并实时同步 3D 词效与粒子汉字成形），自动化测试达 79 项（29 大套件全绿）',
    ],
  },
  {
    version: 'v1.9.1',
    date: '2026-12-27',
    title: '自定义命名 5 段 EQ 曲线库 + 节拍点测 BPM + 官网全屏粒子剧场模式',
    highlights: [
      '播放器 EQ 面板新增最多 8 组命名自定义曲线保存/一键切换/删除，并新增交互式「节拍点测」(快捷键 T) 实时测算锁定 BPM 并联动粒子爆发',
      '官网首屏新增「全屏剧场」纯净模式（快捷键 F 进入、Esc 退出），一键隐藏网页正文秒变全屏 89K+ 粒子与 3D 歌词舞台（77 项测试全绿）',
    ],
  },
  {
    version: 'v1.9.0',
    date: '2026-12-27',
    title: '8D 环绕立体声像 + 液态玻璃镜像声波丝带 + 全端生态里程碑',
    highlights: [
      '空间音频引擎升级 5 档模式，新增「8D 环绕」双耳平顺声像运镜（StereoPannerNode + 星云大厅混响尾韵），支持随 AETHER1 场景码一键分享',
      '液态声波地平线升级镜像玻璃折射倒影与波峰星光珠，刷新 README 与 V1.9 OG 分享卡片，全 27 大测试套件 74 项自动化测试 100% 通过',
    ],
  },
  {
    version: 'v1.8.8',
    date: '2026-12-27',
    title: '智能乐段导播（主歌/蓄力/副歌爆发自动编排）+ 全平台 SHA-256 同步',
    highlights: [
      '升级自动轮换为「智能导播」（StageChoreographer）：实时比对短/长时能量包络与军鼓滚奏密度，在副歌 Drop 瞬间自动切换高燃形态（星环/声波地形/星翼）+ 鼓点切镜 + 全景星芒爆发',
      '同步最新全 6 端实测 SHA-256 摘要至官网下载中心，并扩充至 74 项自动化单元测试（27 大套件全绿）',
    ],
  },
  {
    version: 'v1.8.7',
    date: '2026-12-27',
    title: '麦克风实时环境声场模式 + 官网可安装离线 PWA 与键盘演奏快捷键',
    highlights: [
      '播放器与官网首屏同步新增「麦克风声场」实时听音模式（仅接入 FFT 分析器不回放防啸叫），支持人声、吉他、音箱外放直接驱动 89K+ 粒子与 3D 声波地形',
      '官网升级为可安装离线 PWA 应用（manifest + Service Worker），支持断网播放本地歌曲与键盘快捷键（Space / 1-6 / M / R），测试扩充至 72 项（26 大套件全绿）',
    ],
  },
  {
    version: 'v1.8.6',
    date: '2026-12-27',
    title: '弹簧阻尼 3D 动力学歌词 + 一键全氛围场景预设与可分享场景码',
    highlights: [
      '升级 FloatingLyricsEngine 为欠阻尼弹簧物理滚动（stepLyricSpring）+ 底鼓 Z 轴纵深微推，换句如 Apple Music 般丝滑回弹，大跨度拖拽进度条即时定格',
      '新增 5 套全氛围一键场景预设（深空影院 / 赛博山脉 / 封面画廊 / 琉璃花禅 / 极简省电）与可复制分享的 AETHER1: 场景配置码（69 项测试全绿）',
    ],
  },
  {
    version: 'v1.8.5',
    date: '2026-12-27',
    title: '官网支持拖入本地歌曲（MP3/FLAC/WAV + .lrc）零上传直驱 89K+ 粒子舞台',
    highlights: [
      '访客可直接将电脑/手机里的任意本地歌曲（可同时附带 .lrc 歌词与专辑图片）拖入官网，零上传纯浏览器 WebAudio FFT 驱动 89K+ 粒子、3D 声波地形、星云大厅混响与 9:16 实况短视频录制',
      '同步最新全平台正式发行包实测 SHA-256 校验摘要至官网下载中心，并扩充至 66 项自动化单元测试（24 大套件全绿）',
    ],
  },
  {
    version: 'v1.8.4',
    date: '2026-12-27',
    title: 'WebGL2 玻璃棱镜色散与柔焦辉光后处理 + 实时性能遥测 HUD',
    highlights: [
      '升级 WebGL2 双帧缓冲最终合成着色器：底鼓敲击时以软拐点触发细微径向光学玻璃色散与四点星芒柔焦辉光（零频闪），播放器与官网主舞台同步生效',
      '播放器新增实时渲染遥测 HUD（快捷键 I 切换），一屏观测真实 FPS、GPU 粒子数、实时 BPM 情绪、形态、运镜与 3D 声场（63 项测试全绿）',
    ],
  },
  {
    version: 'v1.8.3',
    date: '2026-12-27',
    title: '空间音频 3D 声场与纯算法星云大厅混响引擎',
    highlights: [
      '零外部素材纯算法实时合成立体声早期反射与空气高频衰减混响（原声 / 贴耳人声 / 全景剧场 / 星云大厅），内置等能量 Mid/Side 声场展宽矩阵',
      '播放器侧边栏与官网首屏同步上线「空间混响」实时听感开关，并新增空间声场单元测试（61 项测试全绿）',
    ],
  },
  {
    version: 'v1.8.2',
    date: '2026-12-27',
    title: '3D 电影运镜相机编排 + 自定义粒子星云文字雕塑',
    highlights: [
      '新增 CinematicCameraRig 四档电影级 3D 运镜（微风漂移 / 星轨环绕 / 电影推轨 / 鼓点切镜），流畅跟拍粒子宇宙与封面点阵',
      '播放器侧边栏与官网首屏新增自定义星云文字输入框：输入任意名字或祝福语即刻由 89K+ 星芒实时聚字成形（58 项测试全绿）',
    ],
  },
  {
    version: 'v1.8.1',
    date: '2026-12-27',
    title: '官网支持上传/拖拽任意图片生成 3D 点云 + 网页直录 9:16 歌词短视频',
    highlights: [
      '官网首屏新增「上传图片变 3D 点云」与全屏拖拽支持，自动提取照片三原色重绘整座星云舞台',
      '官网作品墙新增免安装 10 秒 9:16 实况音轨歌词短视频录制，并加入官网完整性自动化 CI 守护（56 项测试全绿）',
    ],
  },
  {
    version: 'v1.8.0',
    date: '2026-12-27',
    title: '视觉工坊 v2 · 三比例/三模板歌词视频 · 壁纸锁屏时钟 · 三风格分享卡片',
    highlights: [
      '歌词视频导出升级支持 9:16 竖屏 / 1:1 方形 / 16:9 横屏 MV 与「液态极光 / 旋转黑胶 / 极简电影宽银幕」三套模板（严控 < 50 MB）',
      '分享卡片 PNG 新增「液态极光 / 暗夜黑胶 / 暖金信笺」三套版式与实时 BPM 情绪印记，官网作品墙支持免安装直接导出此刻分享卡 PNG',
      '壁纸模式新增透明毛玻璃锁屏时钟（快捷键 C 切换），累计集成 10 种星云形态、粒子词形、流体拖尾、引力奇点与 BPM 情绪配色（54 项测试全绿）',
    ],
  },
  {
    version: 'v1.7.6',
    date: '2026-12-27',
    title: '情绪配色按 BPM / 调性自适应 · 实时节拍与频谱明暗驱动全站色板',
    highlights: [
      '新增 mood-palette.js 实时鼓点 IOI 核投票测速（62–178 BPM）与频谱明暗大/小调估计，自动匹配 6 套情绪液态玻璃色板',
      '播放器新增「情绪」主题色与实时 BPM 情绪胶囊，官网首屏同步支持按实时节拍动态切换情绪配色（53 项测试全绿）',
    ],
  },
  {
    version: 'v1.7.5',
    date: '2026-12-27',
    title: '鼠标引力漩涡 · 长按蓄力奇点 · 点击八芒星爆发',
    highlights: [
      '新增 PointerGravityField 交互物理：光标划过卷起速度感应引力漩涡、悬停 0.3s 锁环绕行、长按蓄力向心坍缩并在松手瞬间释放 2.5x 超新星爆发',
      '播放器新增八芒棱镜星芒点击爆裂特效（kinetic-overlay.js），与官网 89K+ 舞台全面对齐交互手感（49 项测试全绿）',
    ],
  },
  {
    version: 'v1.7.4',
    date: '2026-12-27',
    title: '引力井鼓点呼吸 · WebGL2 GPU 流体拖尾 · 三层景深散景分层',
    highlights: [
      '新增二阶阻尼弹簧引力井物理（gravity-well.js），低频蓄力向心收缩、底鼓敲击弹性回弹并伴随角动量旋流',
      '播放器与官网同步接入双帧缓冲 Ping-Pong GPU 流体运动拖尾与前景柔焦光斑/中景星芒/远景深空尘埃三层视差景深（47 项测试全绿）',
    ],
  },
  {
    version: 'v1.7.3',
    date: '2026-12-27',
    title: '声波地形形态 · 64×32 滚动频谱纹理实时雕塑 3D 音浪山脉',
    highlights: [
      '新增 AcousticTerrainHistory 实时滚动频谱地形环形缓冲与 WebGL2 R8 顶点高程采样，自带全息等高线高光',
      '播放器新增「声波地形」形态（快捷键 0），官网首屏与巡游条同步支持一键展开 3D 声波山脉（45 项测试全绿）',
    ],
  },
  {
    version: 'v1.7.2',
    date: '2026-12-27',
    title: '封面点阵重构 · 89K+ 星芒粒子实时还原 3D 真彩专辑封面浮雕',
    highlights: [
      '新增专辑封面 RGB 真彩点云采样器与 WebGL2 独立颜色缓冲（aCloudPos / aCloudColor），高光区域沿 Z 轴立体浮雕凸起并随鼓点律动',
      '播放器新增「封面点阵」星云形态（快捷键 9），官网首屏点击任意封面即可实时重构真彩 3D 点云，测试扩充至 43 项',
    ],
  },
  {
    version: 'v1.7.1',
    date: '2026-12-27',
    title: '粒子歌词成形 · 星芒实时聚成歌词汉字轮廓并随换句散开',
    highlights: [
      '新增 GPU 粒子歌词成形引擎（particle-morph-sampler.js + WebGL2 aMorphTarget），32% 粒子聚成当前歌词汉字轮廓并随鼓点微颤，句末爆发为星尘散开',
      '播放器侧边栏与官网首屏同步新增「粒子词形」一键开关，并新增 3 项粒子采样与相位单元测试（41 项测试全绿）',
    ],
  },
  {
    version: 'v1.7.0',
    date: '2026-12-26',
    title: '让好看被看见 · 9:16 歌词视频导出 + 壁纸模式 + 分享卡片 + 本地每日 FM',
    highlights: [
      '9:16 歌词短视频一键导出（720×1280 / 1080×1920，30fps，<50MB，实况音轨 + 逐字浮动歌词，开关水印）',
      '一键全屏壁纸 / 屏保模式（快捷键 W / Esc，30/24fps 低功耗限频 + 锁屏休眠自动暂停恢复）',
      '1080×1520 Apple 液态玻璃分享卡片 PNG（实时预览 / 保存 PNG / 一键复制剪贴板 + 官方扫码下载）',
      '本地优先每日推荐 / 私人 FM（零账号设备端偏好计算）、标准 M3U/M3U8 & JSON 歌单互通、默认关闭脱敏崩溃诊断',
      '自动化测试扩展至 38 项（13 大测试套件），官网同步升级为 89K+ 实时粒子免费试玩版',
    ],
  },
  {
    version: 'v1.6.0',
    date: '2026-12-25',
    tag: '安全加固版',
    title: '发布安全加固 · 局域网同步四项防御 · 全端离线音频缓存',
    highlights: [
      'Android 签名密钥持久化与 CI 强校验（彻底移除硬编码兜底，后续版本固定密钥无损覆盖升级）',
      '局域网同步四项安全加固：128 位随机令牌、去 CORS * 通配头、桌面端导入前确认弹窗、10 次 403 会话级封禁',
      '全端离线音频缓存（桌面端 LRU 文件缓存 + 移动端 IndexedDB，断网依然优先播放）与本地标签解析 Fuzz 加固',
    ],
  },
  {
    version: 'v1.5.0',
    date: '2026-12-24',
    title: '桌面本地曲库扫描 · 局域网扫码双向同步 · Linux AppImage',
    highlights: [
      '纯 Node 零依赖扫描 MP3/FLAC/WAV/M4A/OGG 内嵌封面与同名 .lrc 歌词',
      '同 Wi-Fi 5 分钟临时令牌扫码双向合并歌单、收藏与播放历史（绝不含凭据）',
      '新增 Linux x86_64 AppImage 原生构建与系统密钥环凭据加密',
    ],
  },
  {
    version: 'v1.4.0',
    date: '2026-12-23',
    title: 'SHA-256 校验更新 · 系统级凭据加密 · 5 段 EQ 与原生前台保活',
    highlights: [
      '全平台软件内更新升级 SHA-256 完整性核验与 DPAPI / 钥匙串凭据加密',
      '新增 5 段参数均衡器、倍速播放、切歌淡入淡出、跨音源响度均衡与睡眠定时',
      'Android / 鸿蒙接入原生前台媒体服务与锁屏/蓝牙车机播控',
    ],
  },
  {
    version: 'v1.3.0 – v1.0.0',
    date: '2026-12-14 ~ 12-18',
    title: '从首个 89K+ 粒子舞台到全 6 端直连生态',
    highlights: [
      'Apple 液态玻璃材质、8 种 WebGL2 粒子宇宙、3D 逐字浮动词与桌面穿透悬浮词',
      '手机端零网关直连引擎、横屏沉浸剧场与 Android/鸿蒙 4×2 桌面小组件',
    ],
  },
];

export const FAQ_ITEMS = [
  {
    q: 'Windows 提示 SmartScreen / macOS 提示“无法验证开发者”或“已损坏”怎么办？',
    a: 'Aether Pulse 是个人维护的 MIT 免费开源软件，暂未购买昂贵的商业代码签名证书。所有安装包均由 GitHub Actions 从公开源码自动编译并附带 SHA256SUMS.txt 摘要。Windows 首次安装点「更多信息 → 仍要运行」即可；macOS 拖入应用程序后在终端执行一行 `xattr -cr "/Applications/Aether Pulse.app"` 即可正常打开。',
  },
  {
    q: 'Android / 鸿蒙覆盖升级时提示“签名不一致”怎么处理？',
    a: '从 v1.6.0 起我们已全面启用持久化固定签名密钥，后续 v1.7.0 及未来所有版本均可直接无损覆盖安装。仅当您是从 v1.5.0 及更早测试版升级时，请先在「我的 → 备份」导出 JSON 歌单，卸载旧版一次后安装新版即可永久告别签名冲突。',
  },
  {
    q: '我的网易云 / QQ / 酷狗账号 Cookie 和歌单会上传到服务器吗？',
    a: '绝不会。桌面版使用系统级硬件加密（Windows DPAPI / macOS 钥匙串 / Linux 密钥环）仅保存在您本机，手机直连版仅保存在您手机本地；局域网同步、JSON 备份与 M3U8 导出均严格剥离一切 Cookie 与 Token，且本软件默认关闭崩溃上报，零静默遥测。',
  },
  {
    q: '局域网扫码同步安全吗？可以在咖啡馆公共 Wi-Fi 使用吗？',
    a: '我们为局域网同步实施了多层安全加固：桌面端自动生成零依赖本地自签名 HTTPS TLS 证书并在二维码中附带 SHA-256 指纹核验，16 字节（128 位）随机令牌 5 分钟自动销毁、关闭通配跨域头、同一 IP 连续 10 次错误自动封禁、以及手机推回桌面时强制弹窗核对来源 IP 与歌单数量。为避免公共热点隔离或干扰，仍建议在家庭或可信私有 Wi-Fi 下使用。',
  },
  {
    q: '离线音频缓存占多少空间？断网时怎么听？',
    a: '开启后，完整听过的在线曲目会自动连同封面与歌词缓存在本机（桌面端落盘用户目录、移动端写入 IndexedDB），断网或开启飞行模式后点击即可离线秒播。您可以在「我的 → 离线缓存」自由调整 128 MB ~ 4 GB 容量上限（超出按 LRU 自动淘汰）或一键清空。',
  },
  {
    q: '中国大陆下载慢或打不开 GitHub 怎么办？下载的文件如何验证真伪？',
    a: '官网与客户端内置 5 条中国大陆公益加速节点（gh-proxy.org / EdgeOne / 香港节点等）并支持一键测速优选，无需代理即可满速直下。软件内更新与每个 Release 均附带官方 SHA256SUMS.txt，客户端下载完成后会自动比对 64 位 SHA-256 哈希，若镜像文件异常会自动拦截并切换下一节点。',
  },
];
