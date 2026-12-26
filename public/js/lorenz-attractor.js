// Aether Pulse (v2.0.5) — 14th GPU Particle Universe: Lorenz Strange Attractor Butterfly (混沌蝶影)
// Classic 4th-order Runge-Kutta (RK4) Lorenz system integrator (sigma=10, rho=28, beta=8/3).

export const LORENZ_PARAMS = { sigma: 10, rho: 28, beta: 8 / 3 };

export function lorenzDerivative([x, y, z], { sigma = 10, rho = 28, beta = 8 / 3 } = LORENZ_PARAMS) {
  return [
    sigma * (y - x),
    x * (rho - z) - y,
    x * y - beta * z,
  ];
}

export function rk4LorenzStep(state, dt = 0.008, params = LORENZ_PARAMS) {
  const [x, y, z] = state;
  const k1 = lorenzDerivative([x, y, z], params);
  const k2 = lorenzDerivative([x + 0.5 * dt * k1[0], y + 0.5 * dt * k1[1], z + 0.5 * dt * k1[2]], params);
  const k3 = lorenzDerivative([x + 0.5 * dt * k2[0], y + 0.5 * dt * k2[1], z + 0.5 * dt * k2[2]], params);
  const k4 = lorenzDerivative([x + dt * k3[0], y + dt * k3[1], z + dt * k3[2]], params);
  return [
    x + (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
    y + (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
    z + (dt / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]),
  ];
}

/**
 * Integrate a normalized 3D trajectory centered around the origin inside [-2.4, +2.4]^3.
 */
export function integrateLorenzTrajectory(steps = 1200, { dt = 0.01, start = [1.0, 1.0, 20.0] } = {}) {
  const n = Math.max(16, Math.min(20000, Math.floor(steps) || 1200));
  let s = [...start];
  // Warm up 300 steps onto the symmetric two-wing strange attractor manifold
  for (let i = 0; i < 300; i++) s = rk4LorenzStep(s, dt);
  const pts = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    s = rk4LorenzStep(s, dt);
    pts[i * 3 + 0] = s[0] * 0.11;
    pts[i * 3 + 1] = (s[2] - 25.0) * 0.10;
    pts[i * 3 + 2] = s[1] * 0.09;
  }
  return pts;
}
