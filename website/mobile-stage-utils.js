// Aether Pulse Website 2.0 (v2.0.6) — Adaptive Mobile Performance Tiering & Gyroscope Liquid Flow
// Pure, zero-DOM utilities shared by WebGLStageEngine, main.js, and Node unit tests.

export const MOBILE_PARTICLE_TIERS = {
  ultra: { tier: 'ultra', label: '桌面旗舰档', particleCount: 89000, dprCap: 2.0, fbmOctaves: 4, fluidTrails: true },
  mobile_high: { tier: 'mobile_high', label: '移动高帧档', particleCount: 28000, dprCap: 1.5, fbmOctaves: 3, fluidTrails: false },
  mobile_balanced: { tier: 'mobile_balanced', label: '移动均衡档', particleCount: 18000, dprCap: 1.35, fbmOctaves: 2, fluidTrails: false },
  mobile_eco: { tier: 'mobile_eco', label: '移动流畅档', particleCount: 12000, dprCap: 1.2, fbmOctaves: 2, fluidTrails: false },
  reduced_motion: { tier: 'reduced_motion', label: '护眼省电档', particleCount: 12000, dprCap: 1.25, fbmOctaves: 2, fluidTrails: false },
};

/**
 * Hero particle density & dimming calibration (ui-revolution Batch 5).
 * Lowers visual noise behind Hero headline/CTA while preserving luminous motion.
 */
export const HERO_PARTICLE_DENSITY = Object.freeze({
  ultra: Object.freeze({ densityScale: 0.72, brightnessScale: 0.76, nebulaDimScale: 0.78, pointSizeScale: 0.92 }),
  mobile_high: Object.freeze({ densityScale: 0.48, brightnessScale: 0.56, nebulaDimScale: 0.62, pointSizeScale: 0.84 }),
  mobile_balanced: Object.freeze({ densityScale: 0.50, brightnessScale: 0.56, nebulaDimScale: 0.62, pointSizeScale: 0.84 }),
  mobile_eco: Object.freeze({ densityScale: 0.55, brightnessScale: 0.54, nebulaDimScale: 0.60, pointSizeScale: 0.82 }),
  reduced_motion: Object.freeze({ densityScale: 0.50, brightnessScale: 0.52, nebulaDimScale: 0.60, pointSizeScale: 0.82 }),
});

export function resolveHeroParticleProfile(perfBudget = MOBILE_PARTICLE_TIERS.ultra) {
  const tier = perfBudget?.tier && HERO_PARTICLE_DENSITY[perfBudget.tier] ? perfBudget.tier : 'ultra';
  const rawParticleCount = Math.max(1000, Math.floor(Number(perfBudget?.particleCount) || 89000));
  const cal = HERO_PARTICLE_DENSITY[tier];
  const activeDrawCount = Math.max(2000, Math.round(rawParticleCount * cal.densityScale));
  const reductionPct = Math.round((1 - activeDrawCount / rawParticleCount) * 100);
  return {
    tier,
    rawParticleCount,
    activeDrawCount,
    densityScale: cal.densityScale,
    brightnessScale: cal.brightnessScale,
    nebulaDimScale: cal.nebulaDimScale,
    pointSizeScale: cal.pointSizeScale,
    reductionPct,
  };
}

/**
 * Determine optimal GPU particle budget & shader quality tier based on device viewport & hardware hints.
 */
export function resolveParticleBudget({
  width = 1440,
  height = 900,
  dpr = 1,
  cores = 8,
  deviceMemory = 8,
  reducedMotion = false,
  coarsePointer = false,
} = {}) {
  if (reducedMotion) return { ...MOBILE_PARTICLE_TIERS.reduced_motion };

  const w = Math.max(320, Number(width) || 1440);
  const h = Math.max(320, Number(height) || 900);
  const isMobileViewport = w <= 768 || (coarsePointer && Math.min(w, h) <= 820);
  if (!isMobileViewport) {
    return { ...MOBILE_PARTICLE_TIERS.ultra };
  }

  const safeCores = Number.isFinite(Number(cores)) && Number(cores) > 0 ? Number(cores) : 4;
  const safeMem = Number.isFinite(Number(deviceMemory)) && Number(deviceMemory) > 0 ? Number(deviceMemory) : 4;
  const safeDpr = Math.max(1, Number(dpr) || 2);

  // Entry-level mobile phones or small 375px low-RAM devices -> eco tier (12K)
  if (safeCores <= 2 || safeMem <= 2 || (w <= 380 && safeCores <= 4 && safeMem <= 3)) {
    return { ...MOBILE_PARTICLE_TIERS.mobile_eco };
  }
  // Modern flagship phones (6+ cores & 6+ GB RAM & >= 390px) -> high tier (28K)
  if (safeCores >= 6 && safeMem >= 6 && w >= 390 && safeDpr <= 3.5) {
    return { ...MOBILE_PARTICLE_TIERS.mobile_high };
  }
  // Standard mainstream mobile devices (375px / 390px / 430px) -> balanced tier (18K)
  return { ...MOBILE_PARTICLE_TIERS.mobile_balanced };
}

/**
 * Runtime FPS governor that smoothly reduces draw count on mobile if sustained frame rate dips.
 */
export class MobileFpsGovernor {
  constructor({
    initialCount = 18000,
    minCount = 8000,
    lowFpsThreshold = 34,
    sampleWindowSec = 1.5,
    downshiftRatio = 0.72,
  } = {}) {
    this.maxCount = Math.max(minCount, Math.floor(initialCount));
    this.activeCount = this.maxCount;
    this.minCount = Math.max(4000, Math.floor(minCount));
    this.lowFpsThreshold = lowFpsThreshold;
    this.sampleWindowSec = sampleWindowSec;
    this.downshiftRatio = downshiftRatio;
    this.accumSec = 0;
    this.frames = 0;
    this.downshifts = 0;
  }

  recordFrame(dtSec) {
    const dt = Number(dtSec);
    if (!Number.isFinite(dt) || dt <= 0 || dt > 0.5) return { changed: false, activeCount: this.activeCount, fps: 60 };
    this.accumSec += dt;
    this.frames += 1;
    if (this.accumSec < this.sampleWindowSec) {
      return { changed: false, activeCount: this.activeCount, fps: this.frames / Math.max(0.001, this.accumSec) };
    }
    const fps = this.frames / this.accumSec;
    this.accumSec = 0;
    this.frames = 0;
    if (fps < this.lowFpsThreshold && this.activeCount > this.minCount) {
      const next = Math.max(this.minCount, Math.round((this.activeCount * this.downshiftRatio) / 500) * 500);
      if (next < this.activeCount) {
        this.activeCount = next;
        this.downshifts += 1;
        return { changed: true, activeCount: this.activeCount, fps };
      }
    }
    return { changed: false, activeCount: this.activeCount, fps };
  }
}

/**
 * Map DeviceOrientation (beta/gamma in degrees) to smooth bounded [-1, 1] gyroscope gravity & parallax vector.
 */
export function computeGyroGravityFlow({
  beta = 45,
  gamma = 0,
  neutralBeta = 45,
  neutralGamma = 0,
  orientationAngle = 0,
  deadzoneDeg = 2.5,
  maxTiltDeg = 36,
  sensitivity = 1.0,
} = {}) {
  const b = Number.isFinite(Number(beta)) ? Number(beta) : neutralBeta;
  const g = Number.isFinite(Number(gamma)) ? Number(gamma) : neutralGamma;

  let rawX = g - neutralGamma;
  let rawY = b - neutralBeta;

  // Remap axes cleanly when device is rotated to landscape (90 / -90 / 270 deg)
  const angle = ((Number(orientationAngle) || 0) % 360 + 360) % 360;
  if (angle === 90) {
    const tmp = rawX;
    rawX = rawY;
    rawY = -tmp;
  } else if (angle === 270) {
    const tmp = rawX;
    rawX = -rawY;
    rawY = tmp;
  } else if (angle === 180) {
    rawX = -rawX;
    rawY = -rawY;
  }

  const applyDeadzone = (deg) => {
    const abs = Math.abs(deg);
    if (abs <= deadzoneDeg) return 0;
    const eff = (abs - deadzoneDeg) / Math.max(1, maxTiltDeg - deadzoneDeg);
    return Math.sign(deg) * Math.min(1, eff * sensitivity);
  };

  const gx = applyDeadzone(rawX);
  const gy = applyDeadzone(rawY);
  const tiltMag = Math.min(1, Math.hypot(gx, gy));

  return {
    gx,
    gy,
    tiltMag,
    pointerX: Math.max(0.08, Math.min(0.92, 0.5 + gx * 0.36)),
    pointerY: Math.max(0.08, Math.min(0.92, 0.5 + gy * 0.34)),
  };
}
