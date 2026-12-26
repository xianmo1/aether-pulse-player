// Aether Pulse (v1.9.7) — 4D Hypercube (Tesseract) Geometry & Stereographic Projection Reference Math
// Matches the GPU vertex shader formationPos(10) 4D XW/YZ rotation & perspective projection.

/**
 * Generate the 32 unique edges of a 4D hypercube (16 vertices in {-1, +1}^4, connected when Hamming distance == 1).
 */
export function buildTesseractEdges() {
  const edges = [];
  for (let v = 0; v < 16; v++) {
    for (let bit = 0; bit < 4; bit++) {
      if ((v & (1 << bit)) === 0) {
        const u = v | (1 << bit);
        edges.push([v, u]);
      }
    }
  }
  return edges;
}

export const TESSERACT_EDGES_32 = buildTesseractEdges();

export function vertex4DFromMask(mask) {
  return [
    mask & 1 ? 1 : -1,
    mask & 2 ? 1 : -1,
    mask & 4 ? 1 : -1,
    mask & 8 ? 1 : -1,
  ];
}

/**
 * Rotate a 4D point in the XW and YZ planes and project stereographically to 3D.
 */
export function project4DTo3D([x0, y0, z0, w0], angleXW = 0, angleYZ = 0, viewW = 3.1) {
  const cx = Math.cos(angleXW);
  const sx = Math.sin(angleXW);
  const x1 = x0 * cx - w0 * sx;
  const w1 = x0 * sx + w0 * cx;

  const cy = Math.cos(angleYZ);
  const sy = Math.sin(angleYZ);
  const y1 = y0 * cy - z0 * sy;
  const z1 = y0 * sy + z0 * cy;

  const denom = Math.max(0.4, viewW - w1);
  const proj = 2.0 / denom;
  return [x1 * proj, y1 * proj, z1 * proj, w1];
}

export function sampleTesseractEdgePoint(edgeIndex, t = 0.5, angleXW = 0, angleYZ = 0) {
  const idx = ((Math.floor(edgeIndex) % 32) + 32) % 32;
  const [vA, vB] = TESSERACT_EDGES_32[idx];
  const a = vertex4DFromMask(vA);
  const b = vertex4DFromMask(vB);
  const u = Math.max(0, Math.min(1, Number(t) || 0));
  const p4 = [
    a[0] + (b[0] - a[0]) * u,
    a[1] + (b[1] - a[1]) * u,
    a[2] + (b[2] - a[2]) * u,
    a[3] + (b[3] - a[3]) * u,
  ];
  return project4DTo3D(p4, angleXW, angleYZ);
}
