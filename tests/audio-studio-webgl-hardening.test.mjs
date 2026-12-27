import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { clampSeekTime } from '../public/js/audio-engine.js';
import { createVisualStudio } from '../public/js/visual-studio.js';

describe('audio-engine seek clamping, visual-studio leak safety & website WebGL2 recovery (v2.9.9)', () => {
  it('clamps seek times safely against finite durations, NaN, negative and Infinity', () => {
    assert.equal(clampSeekTime(-5, 240), 0);
    assert.equal(clampSeekTime(NaN, 240), 0);
    assert.equal(clampSeekTime(120, 240), 120);
    // Clamped 0.25s before EOF so session resume / quality switch never prematurely fires ended
    assert.equal(clampSeekTime(240, 240), 239.75);
    assert.equal(clampSeekTime(999, 180), 179.75);
    // Unknown / streaming duration preserves positive target without NaN
    assert.equal(clampSeekTime(42.5, NaN), 42.5);
    assert.equal(clampSeekTime(42.5, Infinity), 42.5);
    assert.equal(clampSeekTime(42.5, 0), 42.5);
  });

  it('cancels stale loadedmetadata seek listeners on rapid track/demo switches in audio-engine.js', () => {
    const src = fs.readFileSync(path.resolve('public/js/audio-engine.js'), 'utf8');
    assert.match(src, /clearPendingSeek\(\)/);
    assert.match(src, /this\._pendingSeekHandler\s*=\s*seekOnce/);
    assert.match(src, /clampSeekTime\(targetStart,\s*this\.audioEl\.duration\)/);
  });

  it('stops captured MediaStream video tracks, clears chunks, and survives tainted cover images in visual-studio.js', () => {
    const origDoc = globalThis.document;
    const origMediaRecorder = globalThis.MediaRecorder;
    const origMediaStream = globalThis.MediaStream;
    const origUrl = globalThis.URL;

    let trackStopped = 0;
    let revokedUrl = '';
    const fakeCtx = new Proxy(
      {
        drawImage(img) {
          if (img && img.__tainted) throw new Error('SecurityError: tainted canvas');
        },
        measureText: () => ({ width: 80 }),
        createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }),
      },
      {
        get(t, prop) {
          if (prop in t) return t[prop];
          return () => {};
        },
        set() {
          return true;
        },
      }
    );

    const fakeTrack = { stop: () => { trackStopped += 1; } };
    const fakeStream = {
      getVideoTracks: () => [fakeTrack],
      getTracks: () => [fakeTrack],
    };

    const fakeCanvas = {
      width: 720,
      height: 1280,
      getContext: () => fakeCtx,
      captureStream: () => fakeStream,
      toDataURL: () => {
        throw new Error('SecurityError: tainted');
      },
    };

    let lastRecorderInstance = null;
    class MockRecorder {
      constructor() {
        this.state = 'inactive';
        this.mimeType = 'video/webm';
        lastRecorderInstance = this;
      }
      start() {
        this.state = 'recording';
        this.ondataavailable?.({ data: new Blob([new Uint8Array([1, 2, 3, 4])]) });
      }
      stop() {
        this.state = 'inactive';
        this.onstop?.();
      }
    }
    MockRecorder.isTypeSupported = () => true;

    let toastMsg = '';
    globalThis.document = { createElement: () => fakeCanvas };
    globalThis.MediaRecorder = MockRecorder;
    globalThis.MediaStream = class { constructor(tracks) { this.tracks = tracks; } };
    globalThis.URL = {
      createObjectURL: () => 'blob:mock-video-1',
      revokeObjectURL: (u) => { revokedUrl = u; },
    };

    try {
      const studio = createVisualStudio({
        getTrack: () => ({ title: '测试曲目', artist: '测试歌手' }),
        getCoverElement: () => ({ naturalWidth: 500, naturalHeight: 500, complete: true, __tainted: true }),
        showToast: (m) => { toastMsg = m; },
      });

      let completed = null;
      const started = studio.startVideoRecording({
        durationSec: 15,
        onComplete: (res) => { completed = res; },
      });
      assert.equal(started, true);
      assert.ok(lastRecorderInstance);
      studio.stopVideoRecording();

      assert.ok(completed, 'Expected onComplete callback with recorded video metadata');
      assert.equal(completed.url, 'blob:mock-video-1');
      assert.ok(trackStopped >= 1, 'Expected captureStream video track to be stopped after recording');

      // saveShareCardPng should gracefully handle SecurityError instead of throwing
      const saved = studio.saveShareCardPng(fakeCanvas);
      assert.equal(saved, false);
      assert.match(toastMsg, /跨域限制/);

      // dispose() should revoke the exported video Object URL
      studio.dispose();
      assert.equal(revokedUrl, 'blob:mock-video-1');
    } finally {
      globalThis.document = origDoc;
      globalThis.MediaRecorder = origMediaRecorder;
      globalThis.MediaStream = origMediaStream;
      globalThis.URL = origUrl;
    }
  });

  it('wires full webglcontextrestored pipeline recovery into website/webgl-stage.js', () => {
    const src = fs.readFileSync(path.resolve('website/webgl-stage.js'), 'utf8');
    assert.match(src, /_contextListenersBound/);
    assert.match(src, /addEventListener\(['"]webglcontextlost['"]/);
    assert.match(src, /addEventListener\(['"]webglcontextrestored['"]/);
    assert.match(src, /this\._initGL\(\);[\s\S]{0,80}this\.resize\(\);/);
  });
});
