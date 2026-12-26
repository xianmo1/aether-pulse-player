import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  WGSL_PARTICLE_COMPUTE_SHADER,
  recommendWebGpuParticleCount,
  selectRenderBackend,
  probeWebGpuCapability,
} from '../public/js/webgpu-probe.js';

describe('webgpu-probe (v2.2.8) WebGPU compute path exploration & WebGL2 fallback', () => {
  it('falls back cleanly to WebGL2 when navigator.gpu is absent or adapter request throws', async () => {
    const res1 = await probeWebGpuCapability({ nav: {}, webgl2Supported: true });
    assert.equal(res1.webgpuAvailable, false);
    assert.equal(res1.computeReady, false);
    assert.equal(res1.backend.active, 'webgl2');
    assert.match(res1.fallbackReason, /unavailable/);

    const res2 = await probeWebGpuCapability({
      nav: { gpu: { requestAdapter: async () => { throw new Error('GPU sandbox disabled'); } } },
      webgl2Supported: true,
    });
    assert.equal(res2.webgpuAvailable, false);
    assert.equal(res2.backend.active, 'webgl2');
    assert.match(res2.fallbackReason, /GPU sandbox disabled/);
  });

  it('validates WGSL compute shader, adapter limits & high-capacity particle recommendation', async () => {
    let compiledCode = '';
    let destroyed = false;
    const mockNav = {
      gpu: {
        async requestAdapter() {
          return {
            info: { vendor: 'nvidia', architecture: 'ada', description: 'RTX Mock' },
            limits: {
              maxStorageBufferBindingSize: 256 * 1024 * 1024,
              maxComputeWorkgroupSizeX: 256,
              maxComputeInvocationsPerWorkgroup: 256,
            },
            async requestDevice() {
              return {
                createShaderModule({ code }) {
                  compiledCode = code;
                  return {};
                },
                destroy() {
                  destroyed = true;
                },
              };
            },
          };
        },
      },
    };

    const res = await probeWebGpuCapability({ nav: mockNav, webgl2Supported: true, preferWebGpu: false });
    assert.equal(res.webgpuAvailable, true);
    assert.equal(res.computeReady, true);
    assert.equal(res.recommendedComputeParticles, 262144);
    assert.equal(res.backend.active, 'webgl2');
    assert.equal(res.backend.reason, 'webgl2_stable_webgpu_ready');
    assert.equal(compiledCode, WGSL_PARTICLE_COMPUTE_SHADER);
    assert.equal(destroyed, true);
    assert.match(WGSL_PARTICLE_COMPUTE_SHADER, /@compute @workgroup_size\(128\)/);
  });

  it('activates webgpu when explicitly preferred and compute-ready, otherwise respects safe fallback', () => {
    assert.equal(
      selectRenderBackend({ webgpuSupported: true, computeReady: true, webgl2Supported: true, preferWebGpu: true }).active,
      'webgpu'
    );
    assert.equal(
      selectRenderBackend({ webgpuSupported: true, computeReady: false, webgl2Supported: true, preferWebGpu: true }).active,
      'webgl2'
    );
    assert.equal(
      selectRenderBackend({ webgpuSupported: false, computeReady: false, webgl2Supported: false }).active,
      'canvas2d'
    );
    assert.equal(recommendWebGpuParticleCount({ maxStorageBufferBindingSize: 8 * 1024 * 1024, maxComputeInvocationsPerWorkgroup: 64 }), 105000);
  });
});
