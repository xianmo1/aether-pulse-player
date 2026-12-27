// 23rd GPU Particle Universe: Quantum Superconductor Flux Torus / 量子磁通环 (v2.7.0)
// Pure CPU reference math mirrored 1:1 in WebGL2 vertex shaders (player & website).
// Combines a helically wound tokamak plasma torus, 12 D-shaped superconducting field coils,
// a central solenoid core with beat-driven polar flux jets, and outer dipole field arcs.

export const FLUX_COIL_COUNT = 12;
export const TORUS_MAJOR_RADIUS = 1.62;

export function evalFluxTorusPoint({
  r0 = 0.5,
  ang = 0,
  elev = 0.5,
  layer = 0.1,
  time = 0,
  bass = 0,
  beat = 0,
  specVal = 0,
} = {}) {
  const safeBass = Math.max(0, Number(bass) || 0);
  const safeBeat = Math.max(0, Number(beat) || 0);
  const safeSpec = Math.max(0, Number(specVal) || 0);
  const t = Number(time) || 0;

  // Layer 0: Helical tokamak plasma containment torus (winding q = 5)
  if (layer < 0.34) {
    const phi = ang + t * 0.42;
    const theta = elev * Math.PI * 2 + phi * 5.0 - t * 1.4;
    const minorR = (0.28 + r0 * 0.20) * (1.0 + safeBass * 0.28 + safeBeat * 0.22);
    const majorR = TORUS_MAJOR_RADIUS + Math.sin(phi * 3.0 + t * 1.8) * 0.06;
    const radial = majorR + Math.cos(theta) * minorR;
    return [
      Math.cos(phi) * radial,
      Math.sin(theta) * minorR * 1.12,
      Math.sin(phi) * radial,
    ];
  }

  // Layer 1: 12 superconducting D-shaped toroidal field coils
  if (layer < 0.66) {
    const cIdx = Math.floor(Math.max(0, Math.min(FLUX_COIL_COUNT - 1, elev * FLUX_COIL_COUNT)));
    const coilPhi = (cIdx * Math.PI * 2) / FLUX_COIL_COUNT + t * 0.14;
    const loopA = ang;
    const coilR = (0.58 + (r0 - 0.5) * 0.07) * (1.0 + safeSpec * 0.24 + safeBass * 0.12);
    // D-shaped elongation: flatter inboard side, arched outboard side
    const dRadial = TORUS_MAJOR_RADIUS + Math.cos(loopA) * coilR * (Math.cos(loopA) < 0 ? 0.78 : 1.08);
    const y = Math.sin(loopA) * coilR * 1.32;
    return [Math.cos(coilPhi) * dRadial, y, Math.sin(coilPhi) * dRadial];
  }

  // Layer 2: Central magnetic solenoid column + beat-triggered polar plasma jets
  if (layer < 0.86) {
    const jetHeight = 1.85 + safeBass * 0.45 + safeBeat * 0.55;
    const yNorm = elev * 2.0 - 1.0; // -1..+1
    const y = yNorm * jetHeight;
    const flare = 0.16 + Math.pow(Math.abs(yNorm), 2.4) * (0.42 + safeBeat * 0.28);
    const rad = flare * (0.55 + r0 * 0.45);
    const spin = ang + y * 2.4 + t * 1.1;
    return [Math.cos(spin) * rad, y, Math.sin(spin) * rad];
  }

  // Layer 3: Outer quantized magnetic dipole field arcs (r = L * sin^2(colatitude))
  const colat = 0.22 + elev * (Math.PI - 0.44);
  const sinC = Math.sin(colat);
  const cosC = Math.cos(colat);
  const shellL = (2.35 + r0 * 0.65) * (1.0 + safeSpec * 0.14);
  const dipoleR = shellL * sinC * sinC;
  const az = ang + t * 0.22;
  return [
    dipoleR * sinC * Math.cos(az),
    dipoleR * cosC * 1.25,
    dipoleR * sinC * Math.sin(az),
  ];
}
