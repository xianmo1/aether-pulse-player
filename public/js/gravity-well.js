// Aether Pulse — Gravitational-Well Beat Breathing & 3-Tier Volumetric Depth Layering (v1.7.4)
// Second-order damped harmonic oscillator produces silky elastic beat inhale/recoil without strobe flicker.

export class GravityWellBreather {
  constructor({ stiffness = 44, damping = 6.8 } = {}) {
    this.stiffness = stiffness;
    this.damping = damping;
    this.displacement = 0; // negative = gravitational inhale pull, positive = elastic beat recoil
    this.velocity = 0;
    this.bassEnvelope = 0;
  }

  /**
   * Advances gravity-well physics by dt seconds given live audio metrics.
   * Returns { pull, recoil, swirlBoost, displacement }.
   */
  step(dt, { bass = 0, beat = false, beatPulse = 0, energy = 0 } = {}) {
    const safeDt = Math.min(0.05, Math.max(0.001, Number(dt) || 0.016));
    const b = Math.max(0, Math.min(1.5, Number(bass) || 0));
    const bp = Math.max(0, Math.min(1.5, Number(beatPulse) || 0));

    // Smooth bass envelope builds gentle gravitational inward pull before drops
    this.bassEnvelope += (b - this.bassEnvelope) * Math.min(1, safeDt * 6.5);

    // Kick drum triggers an elastic outward recoil impulse
    if (beat) {
      this.velocity += 5.2 + Math.min(2.4, bp * 2.0);
    }

    // Rest target pulls gently inward under sustained sub-bass pressure
    const restTarget = -this.bassEnvelope * 0.24;
    const accel = -this.stiffness * (this.displacement - restTarget) - this.damping * this.velocity;
    this.velocity += accel * safeDt;
    this.displacement += this.velocity * safeDt;

    // Clamp cleanly for guaranteed numerical stability
    this.displacement = Math.max(-0.55, Math.min(0.95, this.displacement));
    this.velocity = Math.max(-8, Math.min(8, this.velocity));

    const pull = Math.max(0, -this.displacement + this.bassEnvelope * 0.28);
    const recoil = Math.max(0, this.displacement);
    const swirlBoost = Math.min(1.0, pull * 0.75 + recoil * 0.65 + (Number(energy) || 0) * 0.35);

    return { pull, recoil, swirlBoost, displacement: this.displacement };
  }

  reset() {
    this.displacement = 0;
    this.velocity = 0;
    this.bassEnvelope = 0;
  }
}

/**
 * Classifies a particle's camera distance into 3 volumetric depth tiers:
 * - 'far': deep cosmic dust backdrop (subtle parallax, crisp dim points)
 * - 'mid': main starlight & constellation layer (sharp cores + hero flares)
 * - 'foreground': close bokeh lens-disc sparks (large soft translucent discs, strong parallax)
 */
export function computeDepthTier(zDist) {
  const z = Number(zDist);
  if (!Number.isFinite(z) || z > 5.0) return 'far';
  if (z < 2.35) return 'foreground';
  return 'mid';
}
