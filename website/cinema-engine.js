// Aether Pulse Cinema Engine — Scroll-Scrubbed 3D Starlight + 12-Blade Optical Glass Shutter Iris
// Smooth 60/120 FPS procedural cinema renderer (zero external video bloat, zero CORS, instant scrub!)
export class CinemaEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.isMobile = window.innerWidth <= 768;
    this.count = this.isMobile ? 480 : 1280;

    this.W = window.innerWidth;
    this.H = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Smoothly scrubbed timeline state (0.0 -> 1.0 across the 4-Act Pinned Stage)
    this.targetProgress = 0;
    this.progress = 0;
    this.velocity = 0;
    this.manualUniverse = null; // null = scroll-driven choreography; string = playground override
    this.beatPulse = 0;
    this.ripples = [];
    this.pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
    this.fps = 60;
    this._frames = 0;
    this._fpsLast = performance.now();
    this.onFps = null;

    const palette = [
      [74, 238, 255],
      [152, 118, 255],
      [255, 102, 192],
      [230, 246, 255],
    ];

    this.particles = Array.from({ length: this.count }, (_, i) => {
      const u = i / this.count;
      return {
        u,
        a: Math.random() * Math.PI * 2,
        r: Math.pow(Math.random(), 0.65),
        z: Math.random() * 2 - 1,
        seed: Math.random() * Math.PI * 2,
        seed2: Math.random(),
        size: i % 23 === 0 ? 2.6 + Math.random() * 1.4 : 0.85 + Math.random() * 1.3,
        flare: i % 37 === 0,
        col: palette[i % palette.length],
        px: 0,
        py: 0,
      };
    });

    this.resize();
  }

  resize() {
    this.W = window.innerWidth;
    this.H = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  setScrollProgress(p) {
    this.targetProgress = Math.max(0, Math.min(1, p));
  }

  setPointer(nx, ny) {
    this.pointer.tx = nx;
    this.pointer.ty = ny;
  }

  setManualUniverse(mode) {
    this.manualUniverse = mode;
    this.triggerBeat(1.2);
  }

  triggerBeat(strength = 1.0, x = null, y = null) {
    this.beatPulse = Math.min(1.5, this.beatPulse + 0.9 * strength);
    const rx = x ?? this.W * this.getSubjectCenterX(this.progress);
    const ry = y ?? this.H * 0.5;
    this.ripples.push({ x: rx, y: ry, r: 22, maxR: Math.max(this.W, this.H) * 0.58, alpha: 0.48 * strength });
    if (this.ripples.length > 6) this.ripples.shift();
  }

  // Choreographed horizontal camera shift matching the Douyin asymmetric split scenes:
  // Act 1 (0..0.24): centered behind giant title
  // Act 2 (0.24..0.52): glides LEFT (0.30) while Act 2 headline + typewriter enter RIGHT
  // Act 3 (0.52..0.76): glides RIGHT (0.70) while Act 3 headline + typewriter enter LEFT
  // Act 4 (0.76..1.00): returns CENTER (0.50) as the optical shutter opens wide!
  getSubjectCenterX(p) {
    if (this.isMobile) return 0.5;
    const smooth = (a, b, x) => {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const toLeft = smooth(0.18, 0.30, p);
    const toRight = smooth(0.46, 0.58, p);
    const toCenter = smooth(0.74, 0.86, p);
    let cx = 0.5 - 0.21 * toLeft + 0.42 * toRight - 0.21 * toCenter;
    return cx;
  }

  // Smoothly draw the 12-Blade Mechanical Liquid-Glass Optical Shutter Iris ("ONLY A SHUTTER")
  drawOpticalIris(ctx, cx, cy, minDim, p, t) {
    // Fade iris cleanly once past pinned cinema hero (still keep faint atmospheric ring below)
    const aperture = (() => {
      // Act 1: half-closed mysterious iris (0.26) -> Act 2: sculpted glass lens (0.42) ->
      // Act 3: rhythmic pulse (0.52) -> Act 4: dramatic wide-open zoom-through (1.35)
      if (p < 0.25) return 0.24 + (p / 0.25) * 0.14;
      if (p < 0.55) return 0.38 + ((p - 0.25) / 0.30) * 0.14;
      if (p < 0.78) return 0.52 + ((p - 0.55) / 0.23) * 0.14;
      const openT = (p - 0.78) / 0.22;
      return 0.66 + openT * openT * 1.15;
    })();

    const baseR = minDim * (this.isMobile ? 0.34 : 0.33) * (1 + p * 0.42 + this.beatPulse * 0.045);
    const innerR = baseR * Math.min(0.92, 0.26 + aperture * 0.42);
    const spin = p * Math.PI * 2.1 + t * 0.16;
    const irisAlpha = p > 0.94 ? Math.max(0, 1 - (p - 0.94) / 0.06) : 1;
    if (irisAlpha <= 0.01) return;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = irisAlpha;

    // 1. Deep volumetric sapphire-violet core halo behind the shutter
    const coreGlow = ctx.createRadialGradient(0, 0, innerR * 0.1, 0, 0, baseR * 1.65);
    coreGlow.addColorStop(0, `rgba(120, 244, 255, ${(0.36 + this.beatPulse * 0.16).toFixed(3)})`);
    coreGlow.addColorStop(0.28, `rgba(124, 92, 255, ${(0.24 + p * 0.1).toFixed(3)})`);
    coreGlow.addColorStop(0.58, 'rgba(255, 86, 178, 0.09)');
    coreGlow.addColorStop(1, 'rgba(4, 6, 16, 0)');
    ctx.fillStyle = coreGlow;
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 1.65, 0, Math.PI * 2);
    ctx.fill();

    // 2. Sculpted outer optical telemetry rings (precision cinema camera lens feel)
    const ringCount = 3;
    for (let k = 0; k < ringCount; k++) {
      const rr = baseR * (1.02 + k * 0.13);
      ctx.save();
      ctx.rotate(spin * (k % 2 === 0 ? 0.45 : -0.35) + k * 1.1);
      ctx.strokeStyle = k === 0
        ? 'rgba(130, 236, 255, 0.34)'
        : k === 1
          ? 'rgba(176, 146, 255, 0.22)'
          : 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = k === 0 ? 1.5 : 1.0;
      ctx.setLineDash(k === 1 ? [10, 14] : k === 2 ? [2, 12] : []);
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. 12 Translucent Refractive Mechanical Shutter Blades
    const blades = 12;
    ctx.save();
    ctx.rotate(spin * 0.55);
    const bladeTilt = 0.58 - Math.min(0.45, aperture * 0.28);
    for (let i = 0; i < blades; i++) {
      const ang = (i / blades) * Math.PI * 2;
      ctx.save();
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(innerR, 0);
      ctx.quadraticCurveTo(
        (innerR + baseR) * 0.52,
        baseR * bladeTilt * 0.62,
        baseR * Math.cos(0.42),
        baseR * Math.sin(0.42)
      );
      ctx.arc(0, 0, baseR, 0.42, 0.02, true);
      ctx.closePath();

      const bladeGrad = ctx.createLinearGradient(innerR, 0, baseR, baseR * 0.35);
      bladeGrad.addColorStop(0, 'rgba(32, 46, 86, 0.58)');
      bladeGrad.addColorStop(0.55, 'rgba(16, 22, 44, 0.72)');
      bladeGrad.addColorStop(1, 'rgba(8, 12, 26, 0.86)');
      ctx.fillStyle = bladeGrad;
      ctx.fill();

      // Fresnel cyan/white metallic blade edge highlight
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(116, 236, 255, 0.36)' : 'rgba(198, 166, 255, 0.28)';
      ctx.lineWidth = 1.0;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // 4. Inner Luminous Glass Aperture Ring + Anamorphic Cinema Lens Flare
    const rimGrad = ctx.createRadialGradient(0, 0, innerR * 0.78, 0, 0, innerR * 1.18);
    rimGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    rimGrad.addColorStop(0.55, 'rgba(110, 242, 255, 0.55)');
    rimGrad.addColorStop(0.8, 'rgba(182, 134, 255, 0.32)');
    rimGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = rimGrad;
    ctx.beginPath();
    ctx.arc(0, 0, innerR * 1.18, 0, Math.PI * 2);
    ctx.fill();

    // Horizontal cinema anamorphic light streak across the opening core (softens in Act 4 to keep climax subtitle crystal-clear)
    const flareAtten = p > 0.72 ? Math.max(0.24, 1 - (p - 0.72) * 2.8) : 1;
    const flareW = baseR * (1.7 + aperture * 0.95 + this.beatPulse * 0.45);
    const flareH = Math.max(2, 4.5 - p * 1.5);
    const flareGrad = ctx.createLinearGradient(-flareW, 0, flareW, 0);
    flareGrad.addColorStop(0, 'rgba(56, 232, 255, 0)');
    flareGrad.addColorStop(0.32, `rgba(92, 224, 255, ${(0.14 * flareAtten).toFixed(3)})`);
    flareGrad.addColorStop(0.5, `rgba(255, 255, 255, ${((0.64 + this.beatPulse * 0.2) * flareAtten).toFixed(3)})`);
    flareGrad.addColorStop(0.68, `rgba(184, 130, 255, ${(0.16 * flareAtten).toFixed(3)})`);
    flareGrad.addColorStop(1, 'rgba(255, 94, 184, 0)');
    ctx.fillStyle = flareGrad;
    ctx.fillRect(-flareW, -flareH * 0.5, flareW * 2, flareH);

    // Center diamond starlight core
    const starR = 14 + this.beatPulse * 12 + (p > 0.75 ? (p - 0.75) * 48 : 0);
    const starGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, starR);
    starGrad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    starGrad.addColorStop(0.4, 'rgba(120, 242, 255, 0.65)');
    starGrad.addColorStop(1, 'rgba(120, 242, 255, 0)');
    ctx.fillStyle = starGrad;
    ctx.beginPath();
    ctx.arc(0, 0, starR, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // Compute 3D target coordinates (x, y, z) for each particle given scroll progress OR playground override
  getParticle3D(pt, i, t, p) {
    const mode = this.manualUniverse;
    if (mode === 'helix' || (!mode && p >= 0.48 && p < 0.74)) {
      // 3D Fluid Double Helix (Act 3)
      const strand = i % 2 === 0 ? 1 : -1;
      const phase = pt.u * Math.PI * 5.5 + t * 0.85 + p * 6.0;
      const rad = 0.24 + pt.seed2 * 0.08;
      return {
        x: Math.cos(phase) * rad * strand + (pt.seed2 - 0.5) * 0.08,
        y: (pt.u - 0.5) * 1.45,
        z: Math.sin(phase) * rad * strand,
      };
    }
    if (mode === 'galaxy' || (!mode && p >= 0.22 && p < 0.48)) {
      // Sculpted 3-Arm Spiral Galaxy (Act 2)
      const arm = i % 3;
      const dist = Math.pow(pt.r, 0.8) * 0.82;
      const theta = arm * ((Math.PI * 2) / 3) + dist * 5.2 - t * 0.42 - p * 4.2 + (pt.seed - 3.14) * 0.22;
      const tilt = 0.58;
      return {
        x: Math.cos(theta) * dist,
        y: Math.sin(theta) * dist * tilt + (pt.z * 0.07),
        z: Math.sin(theta) * dist * 0.65,
      };
    }
    if (mode === 'warp' || (!mode && p >= 0.74)) {
      // Hyperspace Cinema Tunnel Burst (Act 4)
      const zDepth = ((pt.seed2 + t * 0.24 + p * 2.4) % 1);
      const rad = (0.14 + pt.r * 0.95) * (0.4 + zDepth * 1.25);
      const ang = pt.a + p * 2.6;
      return {
        x: Math.cos(ang) * rad,
        y: Math.sin(ang) * rad * 0.78,
        z: (zDepth - 0.5) * 1.6,
      };
    }
    if (mode === 'aurora') {
      const x = (pt.u - 0.5) * 1.85;
      const y = Math.sin(pt.u * 7.0 + t * 0.9 + (i % 3)) * 0.34 + (pt.seed2 - 0.5) * 0.22;
      return { x, y, z: Math.cos(pt.u * 5.0 - t * 0.6) * 0.35 };
    }
    if (mode === 'lens') {
      const rr = 0.22 + (i % 5) * 0.11;
      const ang = pt.a + t * (i % 2 === 0 ? 0.35 : -0.28);
      return { x: Math.cos(ang) * rr, y: Math.sin(ang) * rr * 0.88, z: Math.sin(ang * 2) * 0.22 };
    }
    if (mode === 'wings') {
      const s = pt.u * Math.PI * 2;
      const f = Math.exp(Math.cos(s)) - 2 * Math.cos(4 * s);
      return {
        x: Math.sin(s) * f * 0.24,
        y: -Math.cos(s) * f * 0.22,
        z: Math.sin(s * 2 + t * 1.5) * 0.25,
      };
    }
    if (mode === 'bloom') {
      const ang = pt.u * Math.PI * 2 + t * 0.18;
      const rr = 0.16 + 0.55 * Math.abs(Math.cos(3 * ang + t * 0.3)) + (pt.seed2 - 0.5) * 0.12;
      return { x: Math.cos(ang) * rr, y: Math.sin(ang) * rr * 0.85, z: Math.sin(ang * 3) * 0.25 };
    }

    // Default Act 1 (0..0.22) or 'ring': Tilted Orbital Accretion Halo around the Optical Iris
    const ang = pt.a + t * 0.24 + p * 3.8;
    const rr = 0.34 + pt.r * 0.58 + Math.sin(pt.seed * 3 + t * 0.6) * 0.06;
    return {
      x: Math.cos(ang) * rr * 1.18,
      y: Math.sin(ang) * rr * 0.52 + pt.z * 0.14,
      z: Math.sin(ang) * rr * 0.72,
    };
  }

  render(now) {
    const ctx = this.ctx;
    const t = now * 0.001;

    // Ultra-smooth inertia scrub (Apple-grade damped scroll follow)
    const prevP = this.progress;
    this.progress += (this.targetProgress - this.progress) * 0.085;
    this.velocity = this.velocity * 0.84 + Math.abs(this.progress - prevP) * 28;
    this.beatPulse *= 0.92;

    this.pointer.x += (this.pointer.tx - this.pointer.x) * 0.06;
    this.pointer.y += (this.pointer.ty - this.pointer.y) * 0.06;

    const W = this.W;
    const H = this.H;
    const minDim = Math.min(W, H);
    const p = this.progress;

    // Clean cosmic obsidian frame clear
    ctx.clearRect(0, 0, W, H);

    // Subject center with choreographed horizontal shift + gentle mouse parallax
    const parX = (this.pointer.x - 0.5) * (this.isMobile ? 16 : 54);
    const parY = (this.pointer.y - 0.5) * (this.isMobile ? 12 : 34);
    const cx = W * this.getSubjectCenterX(p) + parX;
    const cy = H * 0.5 + parY;

    // 1. Concentric audio/click ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.r += 5.0;
      rp.alpha *= 0.962;
      if (rp.alpha < 0.01 || rp.r > rp.maxR) {
        this.ripples.splice(i, 1);
        continue;
      }
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(104, 236, 255, ${rp.alpha.toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // 2. 3D Starlight Particle Field (projected with camera FOV & scroll-velocity warp streaks!)
    const scale = minDim * (0.64 + this.beatPulse * 0.06);
    const rotY = (this.pointer.x - 0.5) * 0.42 + p * 0.9;
    const rotX = (this.pointer.y - 0.5) * 0.28;
    const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
    const cosX = Math.cos(rotX), sinX = Math.sin(rotX);
    const warpStreak = Math.min(18, this.velocity * 22);

    for (let i = 0; i < this.count; i++) {
      const pt = this.particles[i];
      const pos = this.getParticle3D(pt, i, t, p);

      // 3D rotation
      const x1 = pos.x * cosY - pos.z * sinY;
      const z1 = pos.x * sinY + pos.z * cosY;
      const y2 = pos.y * cosX - z1 * sinX;
      const z2 = pos.y * sinX + z1 * cosX;

      const persp = 1.85 / Math.max(0.45, 2.15 - z2);
      const sx = cx + x1 * scale * persp;
      const sy = cy + y2 * scale * persp;

      // Smooth screen-space interpolation for buttery morphing between acts
      if (pt.px === 0 && pt.py === 0) {
        pt.px = sx;
        pt.py = sy;
      } else {
        pt.px += (sx - pt.px) * 0.14;
        pt.py += (sy - pt.py) * 0.14;
      }

      if (pt.px < -30 || pt.px > W + 30 || pt.py < -30 || pt.py > H + 30) continue;

      const [r, g, b] = pt.col;
      const twinkle = 0.72 + 0.28 * Math.sin(t * 2.5 + pt.seed * 4);
      const depthAlpha = Math.max(0.18, Math.min(1, 0.5 + z2 * 0.42));
      const a = Math.min(1, depthAlpha * twinkle * (1 + this.beatPulse * 0.25));
      const sz = pt.size * persp * (0.85 + this.beatPulse * 0.16);

      // Scroll-velocity cinema warp streak
      if (warpStreak > 1.2) {
        const dx = pt.px - cx;
        const dy = pt.py - cy;
        const d = Math.hypot(dx, dy) || 1;
        ctx.strokeStyle = `rgba(${r},${g},${b},${(a * 0.45).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.7, sz * 0.7);
        ctx.beginPath();
        ctx.moveTo(pt.px, pt.py);
        ctx.lineTo(pt.px - (dx / d) * warpStreak * persp, pt.py - (dy / d) * warpStreak * persp);
        ctx.stroke();
      }

      // Soft luminous halo + sharp diamond pinpoint core
      ctx.fillStyle = `rgba(${r},${g},${b},${(a * 0.24).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(pt.px, pt.py, sz * 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(pt.px, pt.py, sz * 0.72, 0, Math.PI * 2);
      ctx.fill();

      if (pt.flare) {
        const len = sz * 5.6;
        ctx.strokeStyle = `rgba(${r},${g},${b},${(a * 0.55).toFixed(3)})`;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(pt.px - len, pt.py); ctx.lineTo(pt.px + len, pt.py);
        ctx.moveTo(pt.px, pt.py - len); ctx.lineTo(pt.px, pt.py + len);
        ctx.stroke();
      }
    }

    // 3. Draw the 12-Blade Mechanical Optical Glass Iris in the foreground of the starfield
    this.drawOpticalIris(ctx, cx, cy, minDim, p, t);

    // FPS telemetry
    this._frames++;
    if (now - this._fpsLast >= 650) {
      this.fps = Math.min(120, Math.round((this._frames * 1000) / (now - this._fpsLast)));
      this._frames = 0;
      this._fpsLast = now;
      this.onFps?.(this.fps);
    }
  }
}
