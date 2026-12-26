// Aether Pulse — Rolling 2D Spectrogram History Ring for 3D Acoustic Wave Terrain (v1.7.3)
// Maintains a 64x32 R8 elevation grid scrolling in time for real-time audio-sculpted mountain topography.

export class AcousticTerrainHistory {
  constructor({ cols = 64, rows = 32 } = {}) {
    this.cols = Math.max(8, Math.floor(cols));
    this.rows = Math.max(8, Math.floor(rows));
    this.data = new Uint8Array(this.cols * this.rows);
    this._scratch = new Float32Array(this.cols);
    this._frameAccum = 0;
  }

  /**
   * Pushes a new FFT spectrum slice (array/Float32Array of 0..1 values) into row 0
   * and shifts historical mountain ridges back toward the horizon.
   */
  pushSpectrum(bins, { beatBoost = 0, mirror = true } = {}) {
    const C = this.cols;
    const R = this.rows;
    const srcLen = bins && bins.length ? bins.length : 0;

    // Shift existing history rows down by 1 (row 0 -> row 1, ..., row R-2 -> row R-1)
    this.data.copyWithin(C, 0, (R - 1) * C);

    // Build symmetric ridge profile (bass peaks along outer/inner flanks, crisp valley contour)
    for (let x = 0; x < C; x++) {
      let normPos;
      if (mirror) {
        // Mirror around center so left and right mountain flanks rise symmetrically
        const distFromCenter = Math.abs((x / (C - 1)) * 2 - 1); // 0 at center, 1 at edges
        normPos = distFromCenter;
      } else {
        normPos = x / (C - 1);
      }
      const srcIdx = srcLen > 0 ? Math.min(srcLen - 1, Math.floor(normPos * (srcLen - 1))) : 0;
      const raw = srcLen > 0 ? Math.max(0, Math.min(1, Number(bins[srcIdx]) || 0)) : 0;
      // Sculpt natural central canyon + dramatic flanking peaks
      const flankLift = mirror ? 0.52 + 0.48 * Math.sin(normPos * Math.PI * 0.85) : 1.0;
      this._scratch[x] = Math.min(1, (raw * flankLift + beatBoost * 0.18) * 1.15);
    }

    // 3-tap horizontal spatial smoothing for velvety ridge lines
    for (let x = 0; x < C; x++) {
      const prev = this._scratch[Math.max(0, x - 1)];
      const cur = this._scratch[x];
      const next = this._scratch[Math.min(C - 1, x + 1)];
      const smooth = prev * 0.22 + cur * 0.56 + next * 0.22;
      this.data[x] = Math.max(0, Math.min(255, Math.round(smooth * 255)));
    }
    return this.data;
  }

  sampleElevation(uNorm = 0.5, vNorm = 0) {
    const c = Math.max(0, Math.min(this.cols - 1, Math.round(uNorm * (this.cols - 1))));
    const r = Math.max(0, Math.min(this.rows - 1, Math.round(vNorm * (this.rows - 1))));
    return this.data[r * this.cols + c] / 255;
  }

  reset() {
    this.data.fill(0);
    this._scratch.fill(0);
  }
}
