import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { sampleImageElementToPointCloud } from '../public/js/particle-morph-sampler.js';
import { CinematicCameraRig } from '../public/js/camera-rig.js';
import { KineticOverlay } from '../public/js/kinetic-overlay.js';

describe('v2.9.28 tainted cover point-cloud recovery, camera orbit/edge fixes & pearl sprite cache', () => {
  it('recovers cleanly from a permanently tainted cross-origin cover canvas by replacing _coverCloudCanvas', () => {
    const prevDoc = globalThis.document;
    let createdCanvases = 0;

    // Simulate real browser HTML5 canvas taint semantics: once a cross-origin image is drawn onto a canvas,
    // EVERY subsequent getImageData on that SAME canvas throws SecurityError forever!
    const makeMockCanvas = () => {
      createdCanvases++;
      let tainted = false;
      const canvas = {
        width: 0,
        height: 0,
        getContext: () => ({
          clearRect() {},
          drawImage(img) {
            if (img?.crossOriginTainted) tainted = true;
          },
          createRadialGradient: () => ({ addColorStop() {} }),
          fillStyle: '',
          fillRect() {},
          getImageData(_x, _y, w, h) {
            if (tainted) throw new Error('SecurityError: The canvas has been tainted by cross-origin data.');
            const data = new Uint8ClampedArray(w * h * 4);
            for (let i = 0; i < data.length; i += 4) {
              data[i] = 120;
              data[i + 1] = 200;
              data[i + 2] = 255;
              data[i + 3] = 255;
            }
            return { data };
          },
        }),
      };
      return canvas;
    };

    globalThis.document = { createElement: () => makeMockCanvas() };
    try {
      const res = sampleImageElementToPointCloud(
        { naturalWidth: 400, naturalHeight: 400, crossOriginTainted: true },
        200,
        { gridSize: 16 }
      );
      // Must NOT throw, must allocate a fresh untainted canvas for fallback orb, and return populated cloud!
      assert.ok(createdCanvases >= 2, 'must replace tainted canvas with a fresh untainted canvas');
      assert.ok(res.activeCount > 0, 'fallback iridescent orb point cloud must populate particles');
    } finally {
      globalThis.document = prevDoc;
    }
  });

  it('prevents multi-revolution whip-spin leaving orbit mode and honors mouseX=0 / mouseY=0 edge coordinates', () => {
    const rig = new CinematicCameraRig({ mode: 'orbit' });
    // Orbit for 500 steps (~25s -> several full rotations)
    for (let i = 0; i < 500; i++) {
      rig.step(0.05, { energy: 0.8 });
    }
    // Switching back to drift must wrap yaw into [-pi, pi] instead of whipping back multiple revolutions
    rig.setMode('drift');
    assert.ok(Math.abs(rig.yaw) <= Math.PI + 1e-6, `expected wrapped yaw, got ${rig.yaw}`);
    assert.ok(Math.abs(rig.targetYaw) <= Math.PI + 1e-6);

    // Edge coordinate mouseX = 0 / mouseY = 0 must steer negatively, NOT snap back to center (0.5)!
    const edgeRig = new CinematicCameraRig({ mode: 'drift' });
    edgeRig.step(0.016, { mouseX: 0, mouseY: 0, mouseActive: 1 });
    assert.ok(edgeRig.targetYaw < 0, `mouseX=0 should produce negative yaw offset, got ${edgeRig.targetYaw}`);
    assert.ok(edgeRig.targetPitch < 0.05, `mouseY=0 should steer downward, got ${edgeRig.targetPitch}`);
  });

  it('bounds KineticOverlay pearls in emitLyricStardust and caches 32x32 pearl sprites instead of per-frame gradients', () => {
    const prevWin = globalThis.window;
    const prevDoc = globalThis.document;
    let drawImageCalls = 0;
    let radialGradientCalls = 0;
    let spriteCreates = 0;

    globalThis.window = { devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720 };
    globalThis.document = {
      createElement: () => {
        spriteCreates++;
        return {
          width: 0,
          height: 0,
          getContext: () => ({
            createRadialGradient: () => {
              radialGradientCalls++;
              return { addColorStop() {} };
            },
            fillStyle: '',
            fillRect() {},
          }),
        };
      },
    };
    try {
      const mockCtx = {
        setTransform() {},
        clearRect() {},
        save() {},
        restore() {},
        drawImage() { drawImageCalls++; },
        createRadialGradient: () => {
          radialGradientCalls++;
          return { addColorStop() {} };
        },
        globalCompositeOperation: 'source-over',
        globalAlpha: 1,
      };
      const overlay = new KineticOverlay({ width: 0, height: 0, getContext: () => mockCtx });
      overlay.showHorizon = false;
      // Burst 10 consecutive lyric lines (180 requested pearls) -> must stay strictly capped at 90!
      for (let i = 0; i < 10; i++) {
        overlay.emitLyricStardust({ left: 100, top: 200, width: 300, height: 40 }, 18);
      }
      assert.equal(overlay.pearls.length, 90);

      // Render 5 frames -> sprites created once per palette color (<=3), NOT 90*5=450 gradients!
      for (let f = 0; f < 5; f++) overlay.render(0.016, {});
      assert.ok(spriteCreates <= 3, `expected <=3 cached pearl sprites, got ${spriteCreates}`);
      assert.ok(radialGradientCalls <= 3, `expected <=3 radial gradients total, got ${radialGradientCalls}`);
      assert.ok(drawImageCalls >= 400, `expected cached sprite drawImage calls, got ${drawImageCalls}`);
    } finally {
      globalThis.window = prevWin;
      globalThis.document = prevDoc;
    }
  });
});
