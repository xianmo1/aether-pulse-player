// WebGPU Compute Particle Path Exploration & Graceful WebGL2 Fallback (v2.2.8)
// Probes browser/Electron/WebView WebGPU support safely without blocking first frame,
// validates compute-shader limits for next-gen 250K+ particle storage buffers, and falls back
// deterministically to the battle-tested WebGL2 engine whenever WebGPU is unavailable or restricted.

export const WGSL_PARTICLE_COMPUTE_SHADER = /* wgsl */ `
struct SimUniforms {
  dt: f32,
  time: f32,
  bass: f32,
  energy: f32,
  gravityX: f32,
  gravityY: f32,
  gravityStrength: f32,
  count: u32,
};

struct Particle {
  pos: vec4<f32>,
  vel: vec4<f32>,
};

@group(0) @binding(0) var<uniform> u: SimUniforms;
@group(0) @binding(1) var<storage, read_write> particles: array<Particle>;

@compute @workgroup_size(128)
fn cs_main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  if (idx >= u.count) { return; }
  var p = particles[idx];
  let toWell = vec2<f32>(u.gravityX, u.gravityY) - p.pos.xy;
  let distSq = max(0.04, dot(toWell, toWell));
  let pull = (u.gravityStrength * (0.6 + u.bass * 1.4)) / distSq;
  let accel = vec2<f32>(toWell.x * pull - toWell.y * 0.25, toWell.y * pull + toWell.x * 0.25);
  let damping = clamp(1.0 - u.dt * 1.8, 0.80, 0.995);
  p.vel.x = (p.vel.x + accel.x * u.dt) * damping;
  p.vel.y = (p.vel.y + accel.y * u.dt) * damping;
  p.pos.x = p.pos.x + p.vel.x * u.dt;
  p.pos.y = p.pos.y + p.vel.y * u.dt;
  particles[idx] = p;
}
`;

export function recommendWebGpuParticleCount(limits = {}) {
  const maxStorage = Number(limits.maxStorageBufferBindingSize || 0);
  const maxInvocations = Number(limits.maxComputeInvocationsPerWorkgroup || 0);
  if (maxStorage < 16 * 1024 * 1024 || maxInvocations < 128) {
    return 105000;
  }
  if (maxStorage >= 128 * 1024 * 1024 && maxInvocations >= 256) {
    return 262144;
  }
  return 163840;
}

export function selectRenderBackend({
  webgpuSupported = false,
  computeReady = false,
  webgl2Supported = true,
  preferWebGpu = false,
} = {}) {
  if (preferWebGpu && webgpuSupported && computeReady) {
    return { active: 'webgpu', fallback: webgl2Supported ? 'webgl2' : 'canvas2d', reason: 'webgpu_compute_active' };
  }
  if (webgl2Supported) {
    return {
      active: 'webgl2',
      fallback: 'canvas2d',
      reason: webgpuSupported && computeReady ? 'webgl2_stable_webgpu_ready' : 'webgl2_primary_fallback',
    };
  }
  return { active: 'canvas2d', fallback: 'none', reason: 'no_3d_context' };
}

function withTimeout(promise, ms, label = 'WebGPU probe timeout') {
  const safeMs = Math.max(20, Number(ms) || 3500);
  let timer = null;
  return Promise.race([
    Promise.resolve(promise),
    new Promise((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error(label)), safeMs);
    }),
  ]).finally(() => {
    if (timer !== null) clearTimeout(timer);
  });
}

export async function probeWebGpuCapability({
  nav = typeof navigator !== 'undefined' ? navigator : null,
  webgl2Supported = true,
  preferWebGpu = false,
  timeoutMs = 3500,
} = {}) {
  const base = {
    webgpuAvailable: false,
    computeReady: false,
    adapterName: '',
    maxComputeWorkgroupSizeX: 0,
    maxStorageBufferBindingSize: 0,
    recommendedComputeParticles: 105000,
    shaderBytes: WGSL_PARTICLE_COMPUTE_SHADER.length,
    backend: selectRenderBackend({ webgpuSupported: false, computeReady: false, webgl2Supported, preferWebGpu }),
    fallbackReason: 'navigator.gpu unavailable',
  };

  if (!nav || !nav.gpu || typeof nav.gpu.requestAdapter !== 'function') {
    return base;
  }

  try {
    const adapter = await withTimeout(
      nav.gpu.requestAdapter({ powerPreference: 'high-performance' }),
      timeoutMs,
      'WebGPU adapter request timed out'
    );
    if (!adapter) {
      return { ...base, fallbackReason: 'no compatible GPUAdapter' };
    }

    const limits = adapter.limits || {};
    const maxStorage = Number(limits.maxStorageBufferBindingSize || 0);
    const maxWgX = Number(limits.maxComputeWorkgroupSizeX || 0);
    const maxInvoc = Number(limits.maxComputeInvocationsPerWorkgroup || 0);
    let adapterName = '';
    try {
      const info = adapter.info || (typeof adapter.requestAdapterInfo === 'function' ? await adapter.requestAdapterInfo() : null);
      adapterName = [info?.vendor, info?.architecture, info?.description].filter(Boolean).join(' ').trim();
    } catch {
      // Adapter info optional on privacy-hardened browsers
    }

    let computeReady = false;
    let shaderError = '';
    if (typeof adapter.requestDevice === 'function') {
      const device = await withTimeout(adapter.requestDevice(), timeoutMs, 'WebGPU device request timed out');
      if (device) {
        try {
          let shaderValid = true;
          if (typeof device.createShaderModule === 'function') {
            const mod = device.createShaderModule({ code: WGSL_PARTICLE_COMPUTE_SHADER });
            if (mod && typeof mod.getCompilationInfo === 'function') {
              const info = await withTimeout(mod.getCompilationInfo(), timeoutMs, 'WGSL compilation check timed out');
              const errMsg = (info?.messages || []).find((m) => m?.type === 'error');
              if (errMsg) {
                shaderValid = false;
                shaderError = `WGSL compile error: ${errMsg.message || 'invalid shader'}`;
              }
            }
          }
          computeReady = shaderValid && maxWgX >= 128 && maxInvoc >= 128;
        } finally {
          try {
            device.destroy?.();
          } catch {
            // ignore
          }
        }
      }
    }

    const recommendedComputeParticles = recommendWebGpuParticleCount(limits);
    const backend = selectRenderBackend({
      webgpuSupported: true,
      computeReady,
      webgl2Supported,
      preferWebGpu,
    });

    return {
      webgpuAvailable: true,
      computeReady,
      adapterName: adapterName || 'WebGPU Adapter',
      maxComputeWorkgroupSizeX: maxWgX,
      maxStorageBufferBindingSize: maxStorage,
      recommendedComputeParticles,
      shaderBytes: WGSL_PARTICLE_COMPUTE_SHADER.length,
      backend,
      fallbackReason: computeReady ? '' : shaderError || 'compute limits below 128-thread workgroup floor',
    };
  } catch (err) {
    return {
      ...base,
      fallbackReason: String(err?.message || err || 'WebGPU probe threw exception'),
    };
  }
}
