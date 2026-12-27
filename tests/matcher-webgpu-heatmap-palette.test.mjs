import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTrackString, mergeCrossPlatformTracks } from '../public/js/track-matcher.js';
import { probeWebGpuCapability } from '../public/js/webgpu-probe.js';
import { computeListeningHeatmap } from '../public/js/listening-heatmap.js';
import { parseHexToRgb01, buildCustomPaletteFromHex } from '../public/js/palette-studio.js';

describe('v2.9.34 (140th Test Suite Milestone!) matcher dedupe, WebGPU async WGSL check & heatmap/hex fixes', () => {
  it('preserves edition-only titles in normalizeTrackString and dedupes uid-less alternate sources while keeping Hi-Res keys', () => {
    assert.equal(normalizeTrackString('(Live)'), '(live)');
    assert.equal(normalizeTrackString('稻香 (Live)'), '稻香');

    const merged = mergeCrossPlatformTracks([
      { platform: 'qq', id: 'q1', mediaMid: 'm1', title: '稻香', artist: '周杰伦', duration: 223 },
      { platform: 'qq', id: 'q1', mediaMid: 'm1', title: '稻香', artist: '周杰伦', duration: 223 }, // duplicate without uid!
      { platform: 'kugou', id: 'kg9', hash: 'ABCDEF', title: '稻香 (Remaster)', artist: '周杰伦', duration: 224 },
    ]);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].alternateSources.length, 1, 'duplicate platform:id without uid must not be appended');
    assert.equal(merged[0].alternateSources[0].platform, 'kugou');
    assert.equal(merged[0].alternateSources[0].hash, 'ABCDEF');
  });

  it('detects async WGSL shader getCompilationInfo() errors and times out hung requestAdapter() cleanly', async () => {
    let destroyed = false;
    const errNav = {
      gpu: {
        async requestAdapter() {
          return {
            limits: { maxComputeWorkgroupSizeX: 256, maxComputeInvocationsPerWorkgroup: 256, maxStorageBufferBindingSize: 64 * 1024 * 1024 },
            async requestDevice() {
              return {
                createShaderModule() {
                  return {
                    async getCompilationInfo() {
                      return { messages: [{ type: 'error', message: 'unsupported storage class' }] };
                    },
                  };
                },
                destroy() { destroyed = true; },
              };
            },
          };
        },
      },
    };
    const res1 = await probeWebGpuCapability({ nav: errNav, webgl2Supported: true });
    assert.equal(res1.computeReady, false);
    assert.match(res1.fallbackReason, /WGSL compile error/);
    assert.equal(destroyed, true);

    // Hung GPU driver adapter request must resolve cleanly via timeout instead of stalling forever
    const hungNav = { gpu: { requestAdapter: () => new Promise(() => {}) } };
    const res2 = await probeWebGpuCapability({ nav: hungNav, webgl2Supported: true, timeoutMs: 40 });
    assert.equal(res2.webgpuAvailable, false);
    assert.match(res2.fallbackReason, /timed out/);
  });

  it('shows "--" peakHourLabel on empty listening history and parses 3-char CSS hex shorthands in palette-studio', () => {
    const empty = computeListeningHeatmap([]);
    assert.equal(empty.maxHourCount, 0);
    assert.equal(empty.peakHour, -1);
    assert.equal(empty.peakHourLabel, '--');

    assert.deepEqual(parseHexToRgb01('#5df'), parseHexToRgb01('#55ddff'));
    const pal = buildCustomPaletteFromHex('#5df', '#97f', '#f8e');
    assert.ok(pal);
    assert.deepEqual(pal.hex, ['#55ddff', '#9977ff', '#ff88ee']);
  });
});
