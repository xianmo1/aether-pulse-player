// Aether Pulse — Interactive Pointer Gravity Field, Dwell Orbit & Hold-to-Charge Singularity (v1.7.5)
// Pure zero-dependency physics state machine shared across Player & Website + unit tests.

export class PointerGravityField {
  constructor({ dwellDelayMs = 300, maxChargeSec = 1.25 } = {}) {
    this.dwellDelayMs = dwellDelayMs;
    this.maxChargeSec = maxChargeSec;
    this.x = 0.5;
    this.y = 0.5;
    this.tx = 0.5;
    this.ty = 0.5;
    this.vx = 0;
    this.vy = 0;
    this.active = 0;
    this.dwell = 0;
    this.charging = false;
    this.charge = 0;
    this.lastMoveMs = 0;
  }

  move(normX, normY, nowMs = Date.now()) {
    const rawX = Number(normX);
    const rawY = Number(normY);
    const nx = Math.max(0, Math.min(1, Number.isFinite(rawX) ? rawX : 0.5));
    const ny = Math.max(0, Math.min(1, 1 - (Number.isFinite(rawY) ? rawY : 0.5))); // WebGL Y-up
    const dx = nx - this.tx;
    const dy = ny - this.ty;
    if (this.lastMoveMs === 0 || Math.hypot(dx, dy) > 0.0035) {
      this.lastMoveMs = nowMs;
      this.dwell = Math.max(0, this.dwell - 0.16);
    }
    this.vx = this.vx * 0.65 + dx * 0.35;
    this.vy = this.vy * 0.65 + dy * 0.35;
    this.tx = nx;
    this.ty = ny;
    this.active = 1.0;
  }

  beginCharge(normX, normY, nowMs = Date.now()) {
    this.move(normX, normY, nowMs);
    this.charging = true;
  }

  cancelCharge() {
    this.charging = false;
    this.charge = 0;
  }

  releaseCharge() {
    const burstPower = 1.05 + this.charge * 1.45;
    const releasedCharge = this.charge;
    this.charging = false;
    this.charge = 0;
    return {
      burstPower: Number(burstPower.toFixed(3)),
      releasedCharge: Number(releasedCharge.toFixed(3)),
      ndcX: this.x * 2 - 1,
      ndcY: this.y * 2 - 1,
    };
  }

  step(dt, nowMs = Date.now()) {
    const safeDt = Math.min(0.05, Math.max(0.001, Number(dt) || 0.016));
    const follow = Math.min(1, safeDt * 10.5);
    this.x += (this.tx - this.x) * follow;
    this.y += (this.ty - this.y) * follow;
    this.vx *= 0.90;
    this.vy *= 0.90;

    if (this.charging) {
      this.active = 1.0;
      this.charge = Math.min(1.0, this.charge + safeDt / this.maxChargeSec);
      this.dwell = Math.min(1.0, this.dwell + safeDt * 2.2);
    } else {
      this.charge = Math.max(0, this.charge - safeDt * 4.0);
      const idleMs = nowMs - this.lastMoveMs;
      if (this.active > 0.25 && idleMs >= this.dwellDelayMs) {
        this.dwell = Math.min(1.0, this.dwell + safeDt * 1.8);
      } else {
        this.dwell = Math.max(0, this.dwell - safeDt * 2.4);
      }
      this.active = Math.max(0, this.active - safeDt * 0.14);
    }

    return {
      x: this.x,
      y: this.y,
      vx: this.vx,
      vy: this.vy,
      active: this.active,
      dwell: this.dwell,
      charge: this.charge,
    };
  }
}
