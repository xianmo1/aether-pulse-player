// Aether Pulse — Canvas2D Liquid-Glass Refraction & Fluid Silk Overlay
// Zero harsh flicker / zero lightning strobe: smooth water-ripple rings, buoyant glass pearls,
// continuous fluid ribbon wave horizon, smooth organic orbital harmonic wave, and studio Lissajous Goniometer
import { renderGoniometerOverlay } from './goniometer.js';

export class KineticOverlay {
  constructor(canvas, { maxDpr = 2, mobileLight = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.maxDpr = maxDpr;
    this.mobileLight = Boolean(mobileLight);
    this.pearls = [];
    this.ripples = [];
    this.ribbons = [];
    this.starbursts = [];
    this.smoothBins = new Float32Array(64);
    this.colors = ['#52dbff', '#9473ff', '#f28fe0'];
    this.showHorizon = true;
    this.showHalo = false;
    this.showMeteors = false;
    this.showGoniometer = false;
    this.stereoFrames = null;
    this.haloAnchor = null;
    this.time = 0;
    this.nextPearlIn = 0.25;
    this._orbitalPts = 72;
    this._orbitalX = new Float32Array(72);
    this._orbitalY = new Float32Array(72);
    this._horizonSegs = 54;
    this._horizonX = new Float32Array(55);
    this._horizonY = new Float32Array(55);
    this._horizonGrad = null;
    this._horizonGradKey = '';
    this._pearlSprites = new Map();
    this._canvasDirty = true;
    this.resize();
  }

  resize() {
    if (!this.ctx || !this.canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr || 2);
    this.dpr = dpr;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.max(1, Math.floor(this.width * dpr));
    this.canvas.height = Math.max(1, Math.floor(this.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._horizonGrad = null;
    this._horizonGradKey = '';
    this._canvasDirty = true;
  }

  setColors(hexList) {
    if (Array.isArray(hexList) && hexList.length >= 3) {
      this.colors = hexList;
      this._horizonGrad = null;
      this._horizonGradKey = '';
      this._pearlSprites.clear();
    }
  }

  _getPearlSprite(color) {
    if (typeof document === 'undefined') return null;
    let sprite = this._pearlSprites.get(color);
    if (sprite) return sprite;
    const sz = 32;
    const c = document.createElement('canvas');
    c.width = sz;
    c.height = sz;
    const sctx = c.getContext?.('2d');
    if (!sctx) return null;
    const half = sz * 0.5;
    const g = sctx.createRadialGradient(half, half, 0, half, half, half);
    g.addColorStop(0, 'rgba(255,255,255,0.75)');
    g.addColorStop(0.42, color);
    g.addColorStop(1, 'rgba(255,255,255,0.0)');
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, sz, sz);
    if (this._pearlSprites.size >= 12) {
      const oldest = this._pearlSprites.keys().next().value;
      if (oldest !== undefined) this._pearlSprites.delete(oldest);
    }
    this._pearlSprites.set(color, c);
    return c;
  }

  setHaloAnchor(anchor) {
    this.haloAnchor = anchor;
  }

  spawnRipple(x, y, { maxRadius = 380, color = null, lineWidth = 2.0, alpha = 0.52 } = {}) {
    this.ripples.push({
      x,
      y,
      radius: 26,
      maxRadius,
      progress: 0,
      speed: 0.62,
      baseAlpha: alpha,
      lineWidth,
      color: color || this.colors[Math.floor(Math.random() * this.colors.length)],
    });
    if (this.ripples.length > 12) this.ripples.shift();
  }

  spawnPearls(x, y, count = 8, { speed = 85, upward = true } = {}) {
    for (let i = 0; i < count; i++) {
      const angle = upward
        ? -Math.PI * 0.5 + (Math.random() - 0.5) * 1.8
        : Math.random() * Math.PI * 2;
      const spd = (0.25 + Math.random() * 0.7) * speed;
      this.pearls.push({
        x: x + (Math.random() - 0.5) * 24,
        y: y + (Math.random() - 0.5) * 24,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - (upward ? 14 : 0),
        age: 0,
        maxAge: 1.4 + Math.random() * 1.3,
        radius: 1.3 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
        color: this.colors[Math.floor(Math.random() * this.colors.length)],
      });
    }
    if (this.pearls.length > 90) {
      this.pearls.splice(0, this.pearls.length - 90);
    }
  }

  spawnTrail(x, y, vx = 0, vy = 0) {
    if (!this.showMeteors) return;
    this.pearls.push({
      x: x + (Math.random() - 0.5) * 10,
      y: y + (Math.random() - 0.5) * 10,
      vx: vx * 0.06 + (Math.random() - 0.5) * 20,
      vy: vy * 0.06 - 12 - Math.random() * 18,
      age: 0,
      maxAge: 0.9 + Math.random() * 0.6,
      radius: 1.2 + Math.random() * 1.8,
      phase: Math.random() * Math.PI * 2,
      color: this.colors[Math.floor(Math.random() * this.colors.length)],
    });
    if (this.pearls.length > 90) this.pearls.shift();
  }

  emitLyricStardust(rect, count = 18) {
    if (!rect || rect.width <= 0) return;
    for (let i = 0; i < count; i++) {
      const rx = rect.left + Math.random() * rect.width;
      const ry = rect.top + Math.random() * rect.height;
      this.pearls.push({
        x: rx,
        y: ry,
        vx: (Math.random() - 0.5) * 26,
        vy: -18 - Math.random() * 44,
        age: 0,
        maxAge: 1.6 + Math.random() * 1.4,
        radius: 1.8 + Math.random() * 4.0,
        phase: Math.random() * Math.PI * 2,
        color: this.colors[i % this.colors.length],
      });
    }
    if (this.pearls.length > 90) {
      this.pearls.splice(0, this.pearls.length - 90);
    }
  }

  // Subtle, luxury liquid-glass beat response: single serene ripple + minimal delicate glints
  onBeat(intensity = 1.0, centerX = null, centerY = null) {
    const cx = centerX ?? (this.haloAnchor ? this.haloAnchor.x : this.width * 0.5);
    const cy = centerY ?? (this.haloAnchor ? this.haloAnchor.y : this.height * 0.48);

    this.spawnRipple(cx, cy, {
      maxRadius: 210 + intensity * 160,
      lineWidth: 1.35,
      alpha: 0.24,
      color: this.colors[0],
    });
    if (this.showMeteors) {
      this.spawnPearls(cx, cy, Math.round(4 + intensity * 4), {
        speed: 65 + intensity * 45,
        upward: false,
      });
    }
  }

  onSnare(intensity = 0.7) {
    if (!this.showMeteors) return;
    const cx = this.haloAnchor ? this.haloAnchor.x : this.width * 0.5;
    const cy = this.haloAnchor ? this.haloAnchor.y : this.height * 0.48;
    this.spawnPearls(cx, cy, Math.round(3 + intensity * 3), {
      speed: 55,
      upward: true,
    });
  }

  // v1.7.5 Prismatic 8-Point Starburst Flare on click or singularity release
  triggerStarburst(x, y, power = 1.2) {
    const safePower = Math.max(0.6, Math.min(2.6, Number(power) || 1.2));
    this.starbursts.push({
      x,
      y,
      age: 0,
      maxAge: 0.75 + safePower * 0.22,
      maxRadius: 95 + safePower * 105,
      power: safePower,
      rot: Math.random() * Math.PI * 0.25,
      colorA: this.colors[0],
      colorB: this.colors[2] || this.colors[1],
    });
    if (this.starbursts.length > 8) this.starbursts.shift();
    this.spawnRipple(x, y, {
      maxRadius: 180 + safePower * 145,
      lineWidth: 2.2,
      alpha: 0.48,
      color: this.colors[0],
    });
    this.spawnPearls(x, y, Math.round(10 + safePower * 10), {
      speed: 110 + safePower * 85,
      upward: false,
    });
  }

  // Continuous closed organic fluid spline wave breathing gracefully around the embedded cover
  renderFluidOrbitalWave(ctx, audio) {
    if (!this.showHalo) return;
    const cx = this.haloAnchor ? this.haloAnchor.x : this.width * 0.5;
    const cy = this.haloAnchor ? this.haloAnchor.y : this.height * 0.48;
    const baseR = this.haloAnchor
      ? this.haloAnchor.radius
      : Math.min(this.width, this.height) * 0.25;

    const bass = audio?.bass || 0;
    const beat = audio?.beatPulse || 0;

    ctx.save();
    ctx.translate(cx, cy);

    // Draw 2 soft layered organic fluid glass contour waves (zero per-frame heap allocation)
    const pts = this._orbitalPts;
    const ox = this._orbitalX;
    const oy = this._orbitalY;
    for (let layer = 0; layer < 2; layer++) {
      const phaseShift = layer * 1.6;
      const rBase = baseR * (layer === 0 ? 1.02 : 1.10) * (1.0 + bass * 0.055 + beat * 0.055);
      for (let i = 0; i < pts; i++) {
        const a = (i / pts) * Math.PI * 2;
        const mirror = i < pts / 2 ? i : pts - i;
        const bin = Math.min(54, Math.floor((mirror / (pts / 2)) * 44));
        const val = this.smoothBins[bin] || 0;
        const organic =
          Math.sin(a * 4.0 + this.time * (layer === 0 ? 1.1 : -0.85) + phaseShift) * (6 + bass * 10) +
          val * (layer === 0 ? 34 : 24);
        const r = rBase + organic;
        ox[i] = Math.cos(a) * r;
        oy[i] = Math.sin(a) * r;
      }

      ctx.beginPath();
      for (let i = 0; i < pts; i++) {
        const ni = (i + 1) % pts;
        const mx = (ox[i] + ox[ni]) * 0.5;
        const my = (oy[i] + oy[ni]) * 0.5;
        if (i === 0) ctx.moveTo(mx, my);
        else ctx.quadraticCurveTo(ox[i], oy[i], mx, my);
      }
      ctx.closePath();

      const grad = ctx.createLinearGradient(-rBase, -rBase, rBase, rBase);
      grad.addColorStop(0, this.colors[0]);
      grad.addColorStop(0.5, this.colors[1]);
      grad.addColorStop(1, this.colors[2]);

      ctx.strokeStyle = grad;
      ctx.lineWidth = layer === 0 ? 2.2 : 1.3;
      ctx.globalAlpha = layer === 0 ? 0.52 + bass * 0.25 : 0.28 + bass * 0.18;
      if (!this.mobileLight) {
        ctx.shadowBlur = 16;
        ctx.shadowColor = this.colors[layer === 0 ? 0 : 2];
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Silky continuous multi-layer liquid glass audio wave along bottom horizon (zero-GC typed buffers + cached gradient!)
  renderLiquidHorizon(ctx) {
    if (!this.showHorizon) return;
    const baseY = this.height - 102;
    const spanW = Math.min(this.width * 0.78, 1020);
    const startX = (this.width - spanW) * 0.5;
    const segs = this._horizonSegs;
    const step = spanW / segs;
    const hx = this._horizonX;
    const hy = this._horizonY;

    const gradKey = `${this.width}x${this.height}:${this.colors[0]}:${this.colors[1]}:${this.colors[2]}`;
    if (!this._horizonGrad || this._horizonGradKey !== gradKey) {
      const fillGrad = ctx.createLinearGradient(startX, baseY - 70, startX + spanW, baseY);
      fillGrad.addColorStop(0, this.colors[0]);
      fillGrad.addColorStop(0.5, this.colors[1]);
      fillGrad.addColorStop(1, this.colors[2]);
      this._horizonGrad = fillGrad;
      this._horizonGradKey = gradKey;
    }
    const fillGrad = this._horizonGrad;

    ctx.save();
    for (let layer = 0; layer < 2; layer++) {
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const envelope = Math.sin(t * Math.PI); // Smooth tapered ends
        const distMid = Math.abs(t - 0.5) * 2.0;
        const bin = Math.min(56, Math.floor(distMid * 42));
        const val = this.smoothBins[bin] || 0;
        const flow =
          Math.sin(t * 9.0 + this.time * (layer === 0 ? 1.8 : -1.35) + layer * 2.1) * 5.5;
        const h = (val * (layer === 0 ? 64 : 42) + 8 + flow) * Math.pow(envelope, 1.35);
        hx[i] = startX + i * step;
        hy[i] = baseY - Math.max(0, h);
      }

      ctx.beginPath();
      ctx.moveTo(hx[0], baseY);
      ctx.lineTo(hx[0], hy[0]);
      for (let i = 0; i < segs; i++) {
        const mx = (hx[i] + hx[i + 1]) * 0.5;
        const my = (hy[i] + hy[i + 1]) * 0.5;
        ctx.quadraticCurveTo(hx[i], hy[i], mx, my);
      }
      ctx.lineTo(hx[segs], baseY);
      ctx.closePath();

      ctx.fillStyle = fillGrad;
      ctx.globalAlpha = layer === 0 ? 0.16 : 0.10;
      ctx.shadowBlur = 0;
      ctx.fill();

      // Glossy top meniscus line of the liquid wave
      ctx.beginPath();
      ctx.moveTo(hx[0], hy[0]);
      for (let i = 0; i < segs; i++) {
        const mx = (hx[i] + hx[i + 1]) * 0.5;
        const my = (hy[i] + hy[i + 1]) * 0.5;
        ctx.quadraticCurveTo(hx[i], hy[i], mx, my);
      }
      ctx.strokeStyle = fillGrad;
      ctx.lineWidth = layer === 0 ? 2.0 : 1.2;
      ctx.globalAlpha = layer === 0 ? 0.65 : 0.36;
      if (!this.mobileLight) {
        ctx.shadowBlur = 14;
        ctx.shadowColor = this.colors[layer === 0 ? 0 : 2];
      }
      ctx.stroke();

      // v1.9.0 Subtle inverted harmonic reflection + crest starlight pearls on primary ribbon
      if (layer === 0 && !this.mobileLight) {
        ctx.beginPath();
        ctx.moveTo(hx[0], baseY + (baseY - hy[0]) * 0.24);
        for (let i = 0; i < segs; i++) {
          const y0 = baseY + (baseY - hy[i]) * 0.24;
          const y1 = baseY + (baseY - hy[i + 1]) * 0.24;
          const mx = (hx[i] + hx[i + 1]) * 0.5;
          ctx.quadraticCurveTo(hx[i], y0, mx, (y0 + y1) * 0.5);
        }
        ctx.strokeStyle = fillGrad;
        ctx.lineWidth = 1.0;
        ctx.globalAlpha = 0.22;
        ctx.shadowBlur = 6;
        ctx.stroke();

        // Luminous harmonic crest beads on spectral peaks
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.58;
        for (let i = 4; i < segs - 3; i += 6) {
          const lift = baseY - hy[i];
          if (lift > 22) {
            ctx.beginPath();
            ctx.arc(hx[i], hy[i] - 3, Math.min(2.6, 1.1 + lift * 0.02), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
    ctx.restore();
  }

  render(dt, audio) {
    const ctx = this.ctx;
    if (!ctx) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.time += safeDt;

    const hasActiveWork =
      this.showHorizon ||
      this.showHalo ||
      this.showMeteors ||
      (this.showGoniometer && Boolean(this.stereoFrames)) ||
      this.ripples.length > 0 ||
      this.pearls.length > 0 ||
      this.starbursts.length > 0;
    if (!hasActiveWork) {
      if (this._canvasDirty) {
        ctx.clearRect(0, 0, this.width, this.height);
        this._canvasDirty = false;
      }
      return;
    }
    this._canvasDirty = true;

    // Smooth spectrum bins so waves glide like thick liquid crystal
    if (audio?.bins64) {
      for (let i = 0; i < 64; i++) {
        this.smoothBins[i] += (audio.bins64[i] - this.smoothBins[i]) * Math.min(1, safeDt * 10);
      }
    }

    ctx.clearRect(0, 0, this.width, this.height);
    ctx.globalCompositeOperation = 'screen';

    // Gentle buoyant ambient liquid-glass dewdrop pearls
    if (this.showMeteors) {
      this.nextPearlIn -= safeDt * (1.0 + (audio?.energy || 0) * 1.4);
      if (this.nextPearlIn <= 0) {
        this.spawnPearls(Math.random() * this.width, this.height - 95, 1, {
          speed: 35 + Math.random() * 35,
          upward: true,
        });
        this.nextPearlIn = 0.22 + Math.random() * 0.35;
      }
    }

    // 1. Organic Fluid Orbital Halo Wave
    this.renderFluidOrbitalWave(ctx, audio);

    // 2. Smooth Refractive Water-Ripple Rings
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.progress += safeDt * r.speed;
      if (r.progress >= 1.0) {
        this.ripples.splice(i, 1);
        continue;
      }
      const ease = 1.0 - Math.pow(1.0 - r.progress, 3);
      const curR = 24 + (r.maxRadius - 24) * ease;
      const alpha = Math.sin(r.progress * Math.PI) * r.baseAlpha;

      ctx.save();
      ctx.beginPath();
      ctx.arc(r.x, r.y, curR, 0, Math.PI * 2);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = r.lineWidth * (1.0 - r.progress * 0.55);
      if (!this.mobileLight) {
        ctx.shadowBlur = 16;
        ctx.shadowColor = r.color;
      }
      ctx.stroke();
      ctx.restore();
    }

    // 3. Translucent Liquid Glass Dewdrop Pearls (with glossy specular crescent!)
    for (let i = this.pearls.length - 1; i >= 0; i--) {
      const p = this.pearls[i];
      p.age += safeDt;
      if (p.age >= p.maxAge) {
        this.pearls.splice(i, 1);
        continue;
      }
      const lifeRatio = p.age / p.maxAge;
      const alpha = Math.sin(lifeRatio * Math.PI) * 0.72;
      p.vx *= Math.pow(0.45, safeDt);
      p.vy *= Math.pow(0.55, safeDt);
      p.x += (p.vx + Math.sin(this.time * 1.8 + p.phase) * 14) * safeDt;
      p.y += (p.vy - 18) * safeDt;

      const rad = p.radius * (0.75 + 0.35 * Math.sin(lifeRatio * Math.PI));
      const drawR = rad * 1.8;
      const sprite = this._getPearlSprite(p.color);
      if (sprite && typeof ctx.drawImage === 'function') {
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprite, p.x - drawR, p.y - drawR, drawR * 2, drawR * 2);
      } else {
        ctx.save();
        ctx.globalAlpha = alpha;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, drawR);
        g.addColorStop(0, 'rgba(255,255,255,0.75)');
        g.addColorStop(0.42, p.color);
        g.addColorStop(1, 'rgba(255,255,255,0.0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, drawR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;

    // 4. Prismatic 8-Point Starburst Flares (v1.7.5)
    for (let i = this.starbursts.length - 1; i >= 0; i--) {
      const sb = this.starbursts[i];
      sb.age += safeDt;
      if (sb.age >= sb.maxAge) {
        this.starbursts.splice(i, 1);
        continue;
      }
      const p = sb.age / sb.maxAge;
      const ease = 1 - Math.pow(1 - p, 3);
      const alpha = Math.pow(1 - p, 1.55) * 0.92;
      const r = sb.maxRadius * (0.18 + ease * 0.82);

      ctx.save();
      ctx.translate(sb.x, sb.y);
      ctx.rotate(sb.rot + p * 0.35);
      ctx.globalAlpha = alpha;
      // Draw 8 tapered prismatic star rays (4 long cardinal + 4 shorter diagonal)
      for (let k = 0; k < 8; k++) {
        const ang = (k * Math.PI) / 4;
        const rayLen = k % 2 === 0 ? r : r * 0.58;
        const rayW = (k % 2 === 0 ? 4.2 : 2.6) * (1 - p * 0.55);
        ctx.save();
        ctx.rotate(ang);
        const grad = ctx.createLinearGradient(0, 0, rayLen, 0);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.35, k % 2 === 0 ? sb.colorA : sb.colorB);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, -rayW);
        ctx.lineTo(rayLen, 0);
        ctx.lineTo(0, rayW);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      // Hot diamond core glow
      const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.26);
      cg.addColorStop(0, 'rgba(255,255,255,0.95)');
      cg.addColorStop(0.45, sb.colorA);
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5. Silky Liquid Horizon Wave
    this.renderLiquidHorizon(ctx);

    ctx.globalCompositeOperation = 'source-over';

    // 6. Optional Studio Lissajous Stereo Phase Goniometer (v2.6.5)
    if (this.showGoniometer && this.stereoFrames) {
      const r = this.width < 520 ? 48 : 62;
      renderGoniometerOverlay(ctx, this.stereoFrames.left, this.stereoFrames.right, {
        cx: this.width - r - 28,
        cy: this.height - r - 148,
        radius: r,
        colorA: this.colors[0],
        colorB: this.colors[2] || this.colors[1],
      });
    }
  }
}
