// Aether Pulse — WebGL2 120,000+ Silky Liquid-Flow GPU Particle & Iridescent Glass Caustics Engine
// Zero harsh flicker / zero strobe: smooth hydrodynamic bass ripples & luminous silk flow
import {
  LYRIC_CLARITY_DEFAULTS,
  resolveLyricClarityProfile,
  computeLyricMorphPhase,
  sampleLyricTextToBuffer,
  sampleImageElementToPointCloud,
} from './particle-morph-sampler.js';
import { AcousticTerrainHistory } from './terrain-history.js';
import { GravityWellBreather } from './gravity-well.js';
import { PointerGravityField } from './pointer-gravity.js';
import { CinematicCameraRig } from './camera-rig.js';
import { computePrismPostFxParams } from './prism-postfx.js';

export const PARTICLE_PRESETS = [
  { id: 'supernova', index: 0, name: '液态星环', en: 'LIQUID HALO' },
  { id: 'galaxy', index: 1, name: '丝绸星系', en: 'SILK GALAXY' },
  { id: 'dna', index: 2, name: '流体双螺旋', en: 'FLUID HELIX' },
  { id: 'quantum', index: 3, name: '极光声海', en: 'AURORA SEA' },
  { id: 'portal', index: 4, name: '光影折跃', en: 'PRISM FLOW' },
  { id: 'blackhole', index: 5, name: '引力透镜', en: 'LENS ORBIT' },
  { id: 'phoenix', index: 6, name: '流光星翼', en: 'LIGHT WINGS' },
  { id: 'sakura', index: 7, name: '琉璃花雨', en: 'GLASS PETALS' },
  { id: 'covercloud', index: 8, name: '封面点阵', en: 'COVER MATRIX' },
  { id: 'terrain', index: 9, name: '声波地形', en: 'WAVE TERRAIN' },
  { id: 'tesseract', index: 10, name: '量子魔方', en: '4D TESSERACT' },
  { id: 'jellyfish', index: 11, name: '深海星母', en: 'SPACE JELLYFISH' },
  { id: 'lotus', index: 12, name: '星海莲台', en: 'CELESTIAL LOTUS' },
  { id: 'lorenz', index: 13, name: '混沌蝶影', en: 'LORENZ CHAOS' },
  { id: 'torusknot', index: 14, name: '莫比乌斯环', en: 'TORUS KNOT MOBIUS' },
  { id: 'saturn', index: 15, name: '星环土星', en: 'CELESTIAL SATURN' },
  { id: 'aurora_curtain', index: 16, name: '极光幕布', en: 'AURORAL CURTAIN' },
  { id: 'hourglass', index: 17, name: '星沙漏斗', en: 'STARLIGHT HOURGLASS' },
  { id: 'harp', index: 18, name: '星弦竖琴', en: 'CELESTIAL HARP' },
  { id: 'astrolabe', index: 19, name: '星象浑天仪', en: 'CELESTIAL ASTROLABE' },
  { id: 'crystal_tree', index: 20, name: '琉璃生命树', en: 'CRYSTAL PRISM TREE' },
  { id: 'coral_reef', index: 21, name: '琉璃珊瑚海', en: 'BIOLUMINESCENT CORAL REEF' },
  { id: 'flux_torus', index: 22, name: '量子磁通环', en: 'QUANTUM FLUX TORUS' },
  { id: 'glass_fountain', index: 23, name: '琉璃光瀑', en: 'PRISMATIC GLASS FOUNTAIN' },
  { id: 'star_mandala', index: 24, name: '九曜星曼陀罗', en: 'CELESTIAL STAR MANDALA' },
];

export const COLOR_THEMES = [
  { id: 'auto', name: '封面取色', rgb: null, hex: null },
  { id: 'cyber', name: '冰晶极光', rgb: [[0.32, 0.86, 1.0], [0.58, 0.45, 1.0], [0.95, 0.56, 0.88]], hex: ['#52dbff', '#9473ff', '#f28fe0'] },
  { id: 'solaris', name: '琥珀琉璃', rgb: [[1.0, 0.72, 0.40], [0.96, 0.42, 0.64], [0.48, 0.54, 1.0]], hex: ['#ffb866', '#f56ba3', '#7a8aff'] },
  { id: 'aurora', name: '翡翠雾光', rgb: [[0.24, 0.94, 0.82], [0.32, 0.66, 1.0], [0.76, 0.50, 1.0]], hex: ['#3df0d1', '#52a8ff', '#c280ff'] },
  { id: 'crimson', name: '玫瑰星云', rgb: [[1.0, 0.44, 0.58], [0.96, 0.64, 0.42], [0.62, 0.46, 1.0]], hex: ['#ff7094', '#f5a36b', '#9e75ff'] },
];

const NEBULA_VERT = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const NEBULA_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
uniform float uBass;
uniform float uMid;
uniform float uTreble;
uniform float uBeat;
uniform vec2 uMouse;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;
uniform float uMobileMode;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  int octaves = uMobileMode > 0.5 ? 3 : 5;
  for (int i = 0; i < 5; i++) {
    if (i >= octaves) break;
    v += a * noise(p);
    p = rot * p * 1.96 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 aspect = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
  vec2 uv = (vUv - 0.5) * aspect;
  vec2 mouse = (uMouse - 0.5) * aspect;

  // Silky slow-flowing molten liquid glass caustics (zero strobe)
  float t = uTime * 0.095;
  vec2 q = vec2(
    fbm(uv * 1.25 + vec2(t, -t * 0.5)),
    fbm(uv * 1.25 + vec2(-t * 0.55, t * 0.72) + 4.3)
  );
  vec2 r = vec2(
    fbm(uv * 1.75 + 1.9 * q + vec2(t * 0.4, uMid * 0.28)),
    fbm(uv * 1.75 + 1.9 * q - vec2(uBass * 0.26, t * 0.35))
  );
  float f = fbm(uv * 1.55 + 1.65 * r);

  // Deep obsidian cosmos base + portrait-adapted luminous aurora depth
  float aspectRatio = uResolution.x / max(uResolution.y, 1.0);
  float portraitBoost = clamp((1.0 - aspectRatio) / 0.56, 0.0, 1.0);
  vec3 col = vec3(0.008, 0.012, 0.030);

  // Volumetric aurora ribbons (richer on portrait OLED screens)
  col = mix(col, uColorA * (0.24 + portraitBoost * 0.11), smoothstep(0.26, 0.86, f));
  col = mix(col, uColorB * (0.30 + portraitBoost * 0.12), smoothstep(0.34, 0.92, length(q)));
  col += uColorC * pow(clamp(r.x * r.y * 1.45, 0.0, 1.0), 2.3) * (0.18 + portraitBoost * 0.10 + uTreble * 0.28);

  // Smooth core bloom reacting gracefully to bass & beat (no harsh strobe)
  float distCenter = length(uv);
  float coreGlow = exp(-distCenter * (2.85 - portraitBoost * 0.65 - uBass * 0.68)) * (0.16 + portraitBoost * 0.08 + uBass * 0.24 + uBeat * 0.24);
  col += mix(uColorA, uColorC, 0.5) * coreGlow;

  // Subtle pointer aura
  float distMouse = length(uv - mouse);
  col += uColorB * exp(-distMouse * 4.4) * 0.14;

  // Cinematic vignette
  float vignette = smoothstep(1.38, 0.24, length(uv));
  col *= (0.42 + 0.58 * vignette);

  col += (hash(gl_FragCoord.xy + fract(uTime * 0.1)) - 0.5) * 0.010;
  fragColor = vec4(col, 1.0);
}
`;

const PARTICLE_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec4 aSeed;
layout(location = 1) in vec2 aExtra;
layout(location = 2) in vec4 aMorphTarget;
layout(location = 3) in vec4 aCloudPos;
layout(location = 4) in vec4 aCloudColor;

uniform vec2 uResolution;
uniform float uTime;
uniform float uBass;
uniform float uMid;
uniform float uTreble;
uniform float uBeat;
uniform float uSnare;
uniform float uEnergy;
uniform float uFromPreset;
uniform float uToPreset;
uniform float uMorph;
uniform vec2 uMouse;
uniform vec2 uMouseVel;
uniform float uMouseActive;
uniform float uMouseDwell;
uniform float uMouseCharge;
uniform float uDensityScale;
uniform float uSculptStrength;
uniform float uSculptDisperse;
uniform vec4 uLyricSafeZone;
uniform float uBgLyricDim;
uniform float uSculptPointMax;
uniform float uSculptCoreAlpha;
uniform float uSculptEdgeAlpha;
uniform float uStartupFade;
uniform float uGravityPull;
uniform float uGravityRecoil;
uniform float uGravitySwirl;
uniform vec3 uCamRig;
uniform sampler2D uTerrainTex;
uniform float uSpectrum[64];
uniform vec4 uBursts[6];

out float vColorMix;
out float vAlpha;
out float vGlassSheen;
out float vDepth;
out float vPetal;
out float vBokeh;
out float vSculptCore;
out vec3 vCloudColor;
out float vCloudMix;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

mat2 rot2(float a) {
  float s = sin(a);
  float c = cos(a);
  return mat2(c, -s, s, c);
}

vec3 fluidCurl(vec3 p, float t) {
  float s1 = sin(p.y * 1.35 + t * 0.72) * cos(p.z * 1.15 - t * 0.54);
  float s2 = sin(p.z * 1.25 - t * 0.62) * cos(p.x * 1.30 + t * 0.68);
  float s3 = sin(p.x * 1.18 + t * 0.52) * cos(p.y * 1.40 - t * 0.75);
  return vec3(s1, s2, s3);
}

vec3 formationPos(int preset, vec4 seed, vec2 extra, float t, float specVal) {
  float r0 = seed.x;
  float ang = seed.y;
  float elev = seed.z;
  float layer = seed.w;
  float phase = extra.y;

  if (preset == 0) {
    // 0: LIQUID HALO — Flowing fluid torus & soft orbital crystal veil
    if (layer < 0.60) {
      float theta = ang + t * (0.20 + 0.10 * r0);
      float phi = acos(clamp(elev * 2.0 - 1.0, -1.0, 1.0));
      float wave = 1.0
        + 0.22 * sin(phi * 4.0 + t * 1.05) * cos(theta * 3.0 - t * 0.8)
        + specVal * 0.44
        + uBass * 0.24;
      float rad = (0.72 + 0.45 * pow(r0, 0.78)) * wave;
      vec3 p = vec3(
        rad * sin(phi) * cos(theta),
        rad * cos(phi),
        rad * sin(phi) * sin(theta)
      );
      p += fluidCurl(p * 1.15, t) * (0.14 + uMid * 0.24);
      return p;
    } else if (layer < 0.88) {
      float ringSide = step(0.74, layer);
      float rad = (1.24 + r0 * 1.48) + specVal * 0.36 + uBass * 0.18;
      float dir = mix(1.0, -0.85, ringSide);
      float a = ang + t * dir * (0.36 / (0.55 + rad * 0.45));
      float thickness = (elev - 0.5) * (0.16 + uMid * 0.16);
      vec3 p = vec3(cos(a) * rad, thickness + sin(a * 3.0 + t * 1.4) * 0.08, sin(a) * rad);
      p.yz = rot2(mix(0.44, -0.52, ringSide) + sin(t * 0.2) * 0.12) * p.yz;
      p.xy = rot2(mix(0.16, -0.22, ringSide)) * p.xy;
      return p;
    } else {
      float rad = 2.1 + r0 * 2.9;
      float theta = ang + t * 0.045;
      float phi = acos(clamp(elev * 2.0 - 1.0, -1.0, 1.0));
      return vec3(rad * sin(phi) * cos(theta), rad * cos(phi), rad * sin(phi) * sin(theta));
    }
  } else if (preset == 1) {
    // 1: SILK GALAXY — Graceful 5-arm silk ribbon spiral
    float arm = floor(layer * 5.0);
    float rad = pow(r0, 0.78) * 2.75 + 0.08;
    float spin = rad * 2.85 + arm * (TAU * 0.2) - t * (0.32 + uMid * 0.16);
    float scatter = (elev - 0.5) * (0.28 + rad * 0.14);
    float a = spin + scatter;
    float y = (fract(phase * 7.13) - 0.5) * (0.26 * exp(-rad * 0.52) + 0.05 + specVal * 0.22);
    vec3 p = vec3(cos(a) * rad, y, sin(a) * rad);
    p *= (1.0 + uBass * 0.18 + specVal * 0.14);
    p.yz = rot2(0.70 + sin(t * 0.22) * 0.14) * p.yz;
    p.xz = rot2(t * 0.09) * p.xz;
    return p;
  } else if (preset == 2) {
    // 2: FLUID HELIX — Flowing double helix ribbons
    float xSpan = (r0 - 0.5) * 4.9;
    float twist = xSpan * 2.2 + t * 1.05;
    float radius = 0.66 + uBass * 0.26 + specVal * 0.30;
    vec3 p;
    if (layer < 0.72) {
      float strand = step(0.36, layer) * PI;
      float jitter = (elev - 0.5) * 0.18;
      p = vec3(xSpan, sin(twist + strand) * (radius + jitter), cos(twist + strand) * (radius + jitter));
    } else if (layer < 0.90) {
      float rungIdx = floor(r0 * 30.0) / 30.0;
      float rx = (rungIdx - 0.5) * 4.6;
      float rt = rx * 2.2 + t * 1.05;
      float bridge = (elev - 0.5) * 2.0;
      p = vec3(rx, sin(rt) * radius * bridge, cos(rt) * radius * bridge);
    } else {
      float a = ang + t * 0.55;
      float rr = 1.28 + elev * 1.25 + uMid * 0.35;
      p = vec3(xSpan, sin(a) * rr, cos(a) * rr);
    }
    p.xz = rot2(sin(t * 0.24) * 0.34) * p.xz;
    p.xy = rot2(0.18 * cos(t * 0.2)) * p.xy;
    return p;
  } else if (preset == 3) {
    // 3: AURORA SEA — Smooth undulating liquid glass ocean
    float gx = (r0 - 0.5) * 5.6;
    float gz = (elev - 0.5) * 5.0;
    float wave1 = sin(gx * 1.9 + t * 1.25) * cos(gz * 1.65 - t * 0.95);
    float wave2 = sin(length(vec2(gx, gz)) * 2.5 - t * 1.85 - uBass * 2.4);
    float height = (wave1 * 0.34 + wave2 * 0.26) * (0.72 + uMid * 0.82)
      + specVal * 0.95 * exp(-abs(gz) * 0.42)
      - 0.50;
    vec3 p = vec3(gx, height + (layer - 0.5) * 0.08, gz);
    p.yz = rot2(0.44) * p.yz;
    p.xz = rot2(sin(t * 0.14) * 0.26) * p.xz;
    return p;
  } else if (preset == 4) {
    // 4: PRISM FLOW — Smooth refractive crystal stream tunnel
    float speed = 0.48 + uBass * 0.65 + uEnergy * 0.42;
    float zCycle = fract(r0 - t * 0.16 * speed);
    float z = mix(-3.8, 2.7, zCycle);
    float twist = z * 0.85 + t * 0.65;
    float tunnelR = 0.74 + 0.66 * pow(elev, 0.72) + 0.18 * sin(ang * 5.0 + twist) + specVal * 0.42;
    float a = ang + twist * 0.52;
    return vec3(cos(a) * tunnelR, sin(a) * tunnelR, z);
  } else if (preset == 5) {
    // 5: LENS ORBIT — Smooth gravitational-lensing glass black hole
    if (layer < 0.60) {
      float rad = 0.68 + pow(r0, 1.25) * 2.25;
      float orbitSpd = 1.15 / (0.38 + rad * 0.85);
      float a = ang + t * orbitSpd;
      float y = (elev - 0.5) * (0.08 + 0.04 * rad) + sin(a * 3.0 + t * 1.4) * specVal * 0.12;
      vec3 p = vec3(cos(a) * rad, y, sin(a) * rad);
      p.yz = rot2(0.28) * p.yz;
      p.xy = rot2(-0.18) * p.xy;
      return p;
    } else if (layer < 0.84) {
      float rad = 0.66 + pow(r0, 1.7) * 0.72 + uBass * 0.16;
      float a = ang + t * 0.52;
      float arch = sin(a);
      vec3 p = vec3(cos(a) * rad, arch * rad * 1.06, (elev - 0.5) * 0.35 - abs(arch) * 0.25);
      p.xy = rot2(-0.18) * p.xy;
      return p;
    } else {
      float signY = step(0.92, layer) * 2.0 - 1.0;
      float jetLen = (0.45 + r0 * 2.35) * (1.0 + uBass * 0.38 + uBeat * 0.30 + specVal * 0.28);
      float jetR = (0.05 + r0 * 0.24) * (0.6 + elev * 0.8);
      float a = ang + t * 2.2 + jetLen * 2.2;
      vec3 p = vec3(cos(a) * jetR, signY * (0.58 + jetLen), sin(a) * jetR);
      p.xy = rot2(-0.18) * p.xy;
      return p;
    }
  } else if (preset == 6) {
    // 6: LIGHT WINGS — Flowing luminous silk wings gliding smoothly on beats
    float side = step(0.5, fract(phase * 13.7)) * 2.0 - 1.0;
    if (layer < 0.84) {
      float u = r0;
      float v = elev;
      float flap = sin(t * 1.75 - u * 1.9 + uBass * 1.1) * (0.36 + uMid * 0.28 + uBeat * 0.22);
      float wingX = side * (0.24 + pow(u, 0.85) * 2.55);
      float arch = sin(u * PI * 0.92) * 1.15 - u * 0.24;
      float featherCut = sin(v * 20.0 + u * 7.0) * 0.07 * u;
      float wingY = arch + (v - 0.55) * (0.95 * (1.0 - u * 0.45)) + flap * u + featherCut + specVal * 0.24 * u;
      float wingZ = -pow(u, 1.3) * 0.72 + cos(u * 2.8 + t * 1.75) * 0.24 * u + (v - 0.5) * 0.22;
      vec3 p = vec3(wingX, wingY - 0.14, wingZ);
      p.xz = rot2(sin(t * 0.26) * 0.26) * p.xz;
      return p;
    } else {
      float rise = fract(r0 + t * (0.14 + uEnergy * 0.18));
      float spread = 0.45 + rise * 2.2;
      float a = ang + t * 0.75;
      return vec3(cos(a) * spread * elev, mix(-1.4, 2.1, rise), sin(a) * spread * elev);
    }
  } else if (preset == 10) {
    // 10: 4D TESSERACT — True 4D Hypercube (32 Edges) with XW & YZ Hyperplane Rotation -> 3D Stereographic Projection
    if (layer < 0.78) {
      float edgeF = floor((layer / 0.78) * 32.0);
      int edge = clamp(int(edgeF), 0, 31);
      int axis = edge / 8;
      int bits = edge - axis * 8;
      float s0 = (bits % 2 == 1) ? 1.0 : -1.0;
      float s1 = ((bits / 2) % 2 == 1) ? 1.0 : -1.0;
      float s2 = ((bits / 4) % 2 == 1) ? 1.0 : -1.0;
      float u = r0 * 2.0 - 1.0;
      float j = (elev - 0.5) * 0.045;
      vec4 p4;
      if (axis == 0) p4 = vec4(u, s0 + j, s1 + j, s2);
      else if (axis == 1) p4 = vec4(s0 + j, u, s1 + j, s2);
      else if (axis == 2) p4 = vec4(s0 + j, s1 + j, u, s2);
      else p4 = vec4(s0 + j, s1 + j, s2, u);

      float aXW = t * 0.46 + uBass * 0.32;
      float aYZ = t * 0.29 + uMid * 0.22;
      p4.xw = rot2(aXW) * p4.xw;
      p4.yz = rot2(aYZ) * p4.yz;
      p4.xz = rot2(t * 0.21) * p4.xz;

      float proj = 2.38 / max(0.55, 3.1 - p4.w);
      return p4.xyz * proj * (1.0 + specVal * 0.16);
    } else {
      // Orbiting quantum core inside the 4D hypercube
      float a = ang + t * 0.82;
      float rad = 0.32 + r0 * 0.52 + specVal * 0.22;
      vec3 p = vec3(cos(a) * rad, (elev - 0.5) * 0.85, sin(a) * rad);
      p.xy = rot2(t * 0.4) * p.xy;
      return p;
    }
  } else if (preset == 11) {
    // 11: SPACE JELLYFISH — Bioluminescent pulsing bell dome + 16 swaying starlight tentacles
    float swimY = sin(t * 1.9) * 0.16;
    if (layer < 0.52) {
      float u = r0;
      float phi = u * PI * 0.54;
      float pulse = sin(t * 1.9 - u * 1.8) * (0.12 + uBass * 0.18 + uBeat * 0.10);
      float rib = 1.0 + sin(ang * 12.0) * 0.055 * u;
      float rad = sin(phi) * (1.28 + pulse) * rib;
      float y = cos(phi) * 0.92 + 0.42 + swimY + (elev - 0.5) * 0.05;
      vec3 p = vec3(cos(ang) * rad, y, sin(ang) * rad);
      p.xz = rot2(t * 0.18) * p.xz;
      return p;
    } else if (layer < 0.90) {
      float tIdx = floor(((layer - 0.52) / 0.38) * 16.0);
      float baseAng = (tIdx / 16.0) * TAU;
      float ringR = mod(tIdx, 2.0) < 0.5 ? 0.88 : 0.48;
      float u = r0;
      float sway = sin(u * 5.2 - t * 2.2 + tIdx * 0.7) * (0.28 + u * 0.34 + specVal * 0.24);
      float swirl = baseAng + cos(u * 3.1 - t * 1.3 + tIdx) * 0.26 * u + t * 0.18;
      float r = max(0.05, ringR * (1.0 - u * 0.24) + sway * 0.45) + (elev - 0.5) * 0.06;
      float y = 0.46 - u * (2.35 + specVal * 0.38) + swimY;
      return vec3(cos(swirl) * r, y, sin(swirl) * r);
    } else {
      // Drifting bioluminescent plankton fireflies
      float a = ang + t * 0.24;
      float rad = 1.55 + r0 * 1.35;
      return vec3(cos(a) * rad, (elev - 0.5) * 3.0 + sin(t + phase * 10.0) * 0.22, sin(a) * rad);
    }
  } else if (preset == 12) {
    // 12: CELESTIAL LOTUS — 3 concentric blooming glass petal tiers (8 / 12 / 16) + rising golden stamen pollen
    if (layer < 0.86) {
      float tierF = (layer < 0.24) ? 0.0 : ((layer < 0.54) ? 1.0 : 2.0);
      float petals = (tierF < 0.5) ? 8.0 : ((tierF < 1.5) ? 12.0 : 16.0);
      float maxR = (tierF < 0.5) ? 1.05 : ((tierF < 1.5) ? 1.72 : 2.35);
      float tiltBase = (tierF < 0.5) ? 0.35 : ((tierF < 1.5) ? 0.62 : 0.92);
      float pIdx = floor(fract(phase * 17.3) * petals);
      float baseAng = (pIdx / petals) * TAU + tierF * 0.28 + t * (0.14 - tierF * 0.03);
      float u = r0;
      float widthP = sin(pow(max(0.001, u), 0.72) * PI) * (0.36 - tierF * 0.04);
      float lat = (elev - 0.5) * 2.0 * widthP;
      float bloomOpen = min(1.48, tiltBase + uBass * 0.38 + uBeat * 0.22 + sin(t * 1.4 - tierF) * 0.06);
      float r = u * maxR * sin(bloomOpen) * (1.0 + specVal * 0.14);
      float y = u * maxR * cos(bloomOpen) + sin(u * PI) * 0.24 - 0.52;
      float ca = cos(baseAng);
      float sa = sin(baseAng);
      vec3 p = vec3(ca * r - sa * lat, y, sa * r + ca * lat);
      p.yz = rot2(0.32) * p.yz;
      return p;
    } else {
      // Rising starlight pollen from the sacred lotus center
      float rise = fract(r0 + t * (0.16 + uMid * 0.14));
      float rad = 0.14 + rise * 0.65;
      float a = ang + t * 0.7;
      return vec3(cos(a) * rad, mix(-0.45, 1.85, rise), sin(a) * rad);
    }
  } else if (preset == 13) {
    // 13: LORENZ CHAOS BUTTERFLY — Live GPU Strange Attractor twin-lobe chaos streamlines
    float wing = step(0.5, fract(phase * 11.3)) * 2.0 - 1.0;
    float orbitAng = ang + t * (1.25 + uMid * 0.65) * wing + r0 * TAU;
    float loopR = 0.35 + pow(r0, 0.72) * (1.18 + uBass * 0.28 + specVal * 0.25);
    float focusX = wing * (0.95 + sin(t * 0.7 + r0 * 3.0) * 0.14);
    float focusY = 0.12 + cos(orbitAng) * loopR * 0.88 + sin(orbitAng * 2.0) * 0.16;
    float px = focusX + sin(orbitAng) * loopR * (0.85 + 0.15 * sin(t + elev * 6.0));
    float pz = wing * cos(orbitAng) * loopR * 0.52 + (elev - 0.5) * 0.24;
    // Apply 3 real Lorenz differential-equation flow advection steps on GPU!
    vec3 lv = vec3(px * 9.0, pz * 10.0, (focusY + 1.8) * 12.0);
    float ldt = 0.0085 + uBeat * 0.004;
    for (int k = 0; k < 3; k++) {
      vec3 d = vec3(10.0 * (lv.y - lv.x), lv.x * (28.0 - lv.z) - lv.y, lv.x * lv.y - 2.6667 * lv.z);
      lv += d * ldt;
    }
    vec3 p = vec3(lv.x * 0.115, (lv.z - 23.0) * 0.095, lv.y * 0.095);
    p.xz = rot2(t * 0.22) * p.xz;
    return p;
  } else if (preset == 14) {
    // 14: BRAIDED 3D TORUS KNOT MOBIUS — Parametric (p=3, q=5) braided Mobius ribbon pulsing with FFT
    float theta = r0 * TAU + t * (0.28 + uMid * 0.14);
    float pt = 3.0 * theta;
    float qt = 5.0 * theta;
    float majorR = 1.42 + uBass * 0.18;
    float minorR = 0.50 + specVal * 0.24 + uBeat * 0.10;
    float rad = majorR + minorR * cos(qt);
    vec3 spine = vec3(rad * cos(pt), minorR * sin(qt) * 1.15, rad * sin(pt));
    vec3 radDir = normalize(vec3(cos(pt), sin(qt) * 0.4, sin(pt)) + vec3(0.001));
    vec3 upDir = vec3(0.0, 1.0, 0.0);
    float twist = theta * 1.5 + t * 0.9;
    float vSpan = (elev * 2.0 - 1.0) * (0.25 + uBass * 0.16 + specVal * 0.12);
    vec3 ribbon = (radDir * cos(twist) + upDir * sin(twist)) * vSpan;
    vec3 p = spine + ribbon + vec3(cos(ang), sin(ang), 0.0) * 0.03;
    p.xz = rot2(t * 0.24) * p.xz;
    p.yz = rot2(0.36 + sin(t * 0.3) * 0.15) * p.yz;
    return p;
  } else if (preset == 15) {
    // 15: CELESTIAL DOUBLE-RING SATURN — Oblate banded core + Keplerian B/A rings with Cassini Division + 3 moonlets
    if (layer < 0.32) {
      float theta = ang + t * 0.26;
      float cosPhi = clamp(elev * 2.0 - 1.0, -1.0, 1.0);
      float sinPhi = sqrt(max(0.0, 1.0 - cosPhi * cosPhi));
      float bandWave = 1.0 + sin(cosPhi * 18.0 + t * 0.9) * 0.025 + specVal * 0.14;
      float rEq = (0.90 + uBass * 0.14) * bandWave;
      vec3 p = vec3(rEq * sinPhi * cos(theta), rEq * 0.90 * cosPhi, rEq * sinPhi * sin(theta));
      p.yz = rot2(0.466) * p.yz;
      return p;
    } else if (layer < 0.90) {
      float slot = (layer - 0.32) / 0.58;
      float isOuter = step(0.52, slot);
      float lt = isOuter > 0.5 ? (slot - 0.52) / 0.48 : slot / 0.52;
      float baseR = mix(1.24 + lt * 0.48, 1.92 + lt * 0.66, isOuter);
      float omega = 0.55 / pow(baseR, 1.5);
      float a = ang + t * omega;
      float rr = baseR * (1.0 + uBass * 0.08 + specVal * 0.09);
      float y = (elev - 0.5) * 0.045 + sin(a * 4.0 - t * 2.0) * 0.015 * uBeat;
      vec3 p = vec3(cos(a) * rr, y, sin(a) * rr);
      p.yz = rot2(0.466 + sin(t * 0.22) * 0.07) * p.yz;
      p.xz = rot2(t * 0.08) * p.xz;
      return p;
    } else {
      float mIdx = floor(fract(phase * 7.3) * 3.0);
      float mR = 2.75 + mIdx * 0.35;
      float mA = t * (0.42 - mIdx * 0.09) + mIdx * 2.1;
      vec3 center = vec3(cos(mA) * mR, sin(mA * 2.0) * 0.12, sin(mA) * mR);
      vec3 p = center + vec3(cos(ang), elev - 0.5, sin(ang)) * (0.09 + r0 * 0.08);
      p.yz = rot2(0.466) * p.yz;
      return p;
    }
  } else if (preset == 16) {
    // 16: AURORAL SOLAR CURTAIN RIBBON — 3 shimmering magnetic field-line aurora curtains driven by FFT
    float sIdx = floor(layer * 3.0);
    float xBase = (r0 * 2.0 - 1.0) * 3.1;
    float wave1 = sin(xBase * 1.45 + t * (0.72 + sIdx * 0.14) + sIdx * 2.1) * 0.52;
    float wave2 = cos(xBase * 2.8 - t * 1.1 + sIdx * 1.3) * (0.22 + uBass * 0.16);
    float foldZ = (sIdx - 1.0) * 0.72 + wave1 + wave2;
    float ribbonDrop = -0.78 + sin(xBase * 1.15 - t * 0.8 + sIdx) * 0.18;
    float curH = 1.85 * (0.72 + specVal * 0.85 + uBass * 0.25 + uBeat * 0.18);
    float y = ribbonDrop + pow(elev, 0.85) * curH;
    float x = xBase + sin(elev * PI + t * 1.2 + sIdx) * 0.12;
    vec3 p = vec3(x, y, foldZ);
    p.xz = rot2(sin(t * 0.18) * 0.28) * p.xz;
    return p;
  } else if (preset == 17) {
    // 17: CELESTIAL STARLIGHT HOURGLASS — Hyperboloid crystal bulbs + pouring starlight stream + cone pile
    vec3 p;
    if (layer < 0.56) {
      float yn = r0 * 2.0 - 1.0;
      float y = yn * 1.85;
      float sh = pow(abs(yn), 1.35);
      float rad = (0.13 + 1.28 * sh * (1.0 - 0.14 * sh * sh)) * (1.0 + uBass * 0.06 + specVal * 0.08);
      float a = ang + t * 0.18;
      p = vec3(cos(a) * rad, y, sin(a) * rad);
    } else if (layer < 0.78) {
      float fall = fract(r0 + t * (0.45 + uMid * 0.22));
      float y = 0.36 - fall * 1.82;
      float spread = 0.03 + max(0.0, fall - 0.65) * 0.24 + uBeat * 0.09 * fall;
      float a = ang + t * 2.2;
      p = vec3(cos(a) * spread, y, sin(a) * spread);
    } else {
      float rr = r0 * (1.05 + uBass * 0.14);
      float coneY = -1.78 + (1.0 - r0) * (0.85 + uBeat * 0.18) + (elev - 0.5) * 0.05;
      float a = ang + t * 0.28;
      p = vec3(cos(a) * rr, coneY, sin(a) * rr);
    }
    p.xz = rot2(t * 0.22) * p.xz;
    p.yz = rot2(0.18 + sin(t * 0.35) * 0.09) * p.yz;
    return p;
  } else if (preset == 18) {
    // 18: CELESTIAL STANDING-WAVE HARP — Curved concert crystal arch + 24 vibrating FFT standing-wave strings
    vec3 p;
    if (layer < 0.22) {
      float u = r0;
      float x = (u * 2.0 - 1.0) * 2.55;
      float topY = 1.65 - 1.38 * pow(u, 0.72) + sin(u * PI * 1.4) * 0.28;
      float y = layer < 0.14 ? topY + (elev - 0.5) * 0.09 : -1.45 + (elev - 0.5) * 0.08;
      p = vec3(x, y, sin(ang) * 0.06);
    } else if (layer < 0.92) {
      float sIdx = floor(((layer - 0.22) / 0.70) * 24.0);
      float u = sIdx / 23.0;
      float x0 = (u * 2.0 - 1.0) * 2.55;
      float topY = 1.65 - 1.38 * pow(u, 0.72) + sin(u * PI * 1.4) * 0.28;
      float y = mix(-1.45, topY, r0);
      int sBin = int(clamp(floor(u * 26.0), 0.0, 31.0));
      float sSpec = uSpectrum[sBin];
      float freq = 5.5 + sIdx * 0.72;
      float amp = (0.035 + sSpec * 0.24 + uBass * 0.06) * (1.15 - u * 0.45);
      float dispX = (sin(r0 * PI) * sin(t * freq + sIdx * 0.8) + sin(r0 * TAU) * cos(t * freq * 1.9 + sIdx) * 0.28) * amp;
      float dispZ = sin(r0 * PI) * cos(t * freq * 0.9 + sIdx * 1.1) * amp * 0.65;
      p = vec3(x0 + dispX, y, dispZ);
    } else {
      float rise = fract(r0 + t * 0.25);
      float x = (elev * 2.0 - 1.0) * 2.4;
      p = vec3(x, mix(-1.1, 1.9, rise), sin(ang + t) * 0.45);
    }
    p.xz = rot2(sin(t * 0.22) * 0.26) * p.xz;
    return p;
  } else if (preset == 19) {
    // 19: CELESTIAL ASTROLABE ARMILLARY SPHERE — 4 nested 3D gimbaled astronomical rings + zodiac ticks + solar core
    if (layer < 0.20) {
      float theta = ang + t * 0.5;
      float phi = acos(clamp(elev * 2.0 - 1.0, -1.0, 1.0));
      float r = (0.28 + r0 * 0.34) * (1.0 + uBass * 0.38 + uBeat * 0.24);
      return vec3(r * sin(phi) * cos(theta), r * cos(phi), r * sin(phi) * sin(theta));
    } else if (layer < 0.90) {
      float rIdx = floor(((layer - 0.20) / 0.70) * 4.0);
      float rad = (1.25 + rIdx * 0.36) * (1.0 + uBass * 0.10 + specVal * 0.09);
      float tickCluster = floor(r0 * 12.0) / 12.0 * TAU;
      float a = mix(ang, tickCluster, step(0.84, elev) * 0.85);
      float bandY = (elev - 0.5) * 0.085;
      vec3 p = vec3(cos(a) * rad, bandY, sin(a) * rad);
      float sx = (rIdx < 0.5) ? 0.22 : ((rIdx < 1.5) ? -0.30 : ((rIdx < 2.5) ? 0.38 : -0.14));
      float sy = (rIdx < 0.5) ? 0.42 : ((rIdx < 1.5) ? 0.18 : ((rIdx < 2.5) ? -0.26 : 0.32));
      float sz = (rIdx < 0.5) ? 0.12 : ((rIdx < 1.5) ? 0.36 : ((rIdx < 2.5) ? 0.14 : -0.28));
      p.yz = rot2(t * sx + rIdx * 0.6) * p.yz;
      p.xz = rot2(t * sy) * p.xz;
      p.xy = rot2(t * sz + rIdx * 0.4) * p.xy;
      return p;
    } else {
      float orbIdx = floor(fract(phase * 9.1) * 4.0);
      float orbA = t * (0.55 - orbIdx * 0.10) + orbIdx * 1.57;
      float orbR = 2.48;
      vec3 c = vec3(cos(orbA) * orbR, sin(orbA * 2.0) * 0.28, sin(orbA) * orbR);
      return c + vec3(cos(ang), elev - 0.5, sin(ang)) * (0.08 + r0 * 0.08);
    }
  } else if (preset == 20) {
    // 20: CRYSTAL PRISM TREE — Fluted spiraling trunk, 6 arching canopy branches, beat-blooming crown & fireflies
    if (layer < 0.24) {
      float h = clamp(r0, 0.0, 1.0);
      float y = -1.9 + h * 2.25;
      float rootFlare = pow(max(0.0, 1.0 - h * 2.6), 2.0) * 0.65;
      float crownFlare = pow(max(0.0, (h - 0.72) / 0.28), 2.0) * 0.22;
      float flute = 1.0 + sin(ang * 6.0 + h * 4.5) * 0.12;
      float radius = (0.14 + (1.0 - h) * 0.18 + rootFlare + crownFlare) * flute * (1.0 + uBass * 0.12);
      float twist = ang + h * 1.4 + t * 0.18;
      return vec3(cos(twist) * radius, y, sin(twist) * radius);
    } else if (layer < 0.56) {
      float bIdx = floor(clamp(elev * 6.0, 0.0, 5.0));
      float bFrac = clamp(r0, 0.0, 1.0);
      float baseAngle = bIdx * 1.04719755 + t * 0.18 + sin(t * 0.7 + bIdx) * 0.05;
      float sway = sin(t * 1.4 + bIdx * 1.7 + bFrac * 3.0) * 0.08 * bFrac;
      float reach = (0.16 + bFrac * 1.72) * (1.0 + specVal * 0.14);
      float archY = 0.25 + sin(bFrac * 2.136) * 1.38 + (mod(bIdx, 2.0) < 0.5 ? 0.12 : -0.06) * bFrac;
      float spread = (1.0 - bFrac * 0.65) * 0.11;
      return vec3(cos(baseAngle) * reach + cos(ang) * spread + sway, archY, sin(baseAngle) * reach + sin(ang) * spread);
    } else if (layer < 0.88) {
      float cIdx = floor(clamp(elev * 7.0, 0.0, 6.0));
      float bloom = 1.0 + uBass * 0.30 + uBeat * 0.26 + specVal * 0.18;
      vec3 center = vec3(0.0, 1.92, 0.0);
      if (cIdx < 5.5) {
        float baseAngle = cIdx * 1.04719755 + t * 0.18;
        center = vec3(cos(baseAngle) * 1.62, 1.48 + (mod(cIdx, 2.0) < 0.5 ? 0.14 : -0.08), sin(baseAngle) * 1.62);
      }
      float shellR = (0.28 + pow(r0, 0.55) * 0.66) * bloom;
      float phi = acos(clamp(fract(elev * 7.31) * 2.0 - 1.0, -1.0, 1.0));
      float theta = ang + t * 0.25;
      return center + vec3(shellR * sin(phi) * cos(theta), shellR * cos(phi) * 0.72, shellR * sin(phi) * sin(theta));
    } else {
      float orbitA = ang + t * (0.28 + r0 * 0.22);
      float orbitR = 1.15 + r0 * 1.65;
      float y = -1.75 + fract(elev - t * 0.08) * 3.85 + sin(t * 2.1 + ang * 3.0) * 0.12;
      return vec3(cos(orbitA) * orbitR, y, sin(orbitA) * orbitR);
    }
  } else if (preset == 21) {
    // 21: BIOLUMINESCENT CORAL REEF — Undulating caustic terrace, 7 fluted sea-fans, 5 pulsing anemones & rising bubbles
    if (layer < 0.28) {
      float rad = sqrt(clamp(r0, 0.0, 1.0)) * 2.55;
      float theta = ang + t * 0.08;
      float x = cos(theta) * rad;
      float z = sin(theta) * rad;
      float ripple = sin(x * 1.9 + t * 1.15) * 0.14 + cos(z * 1.7 - t * 0.95) * 0.12 + uBass * 0.14 * cos(rad * 2.4 - t * 2.0);
      float y = -1.65 + ripple + (1.0 - min(1.0, rad / 2.6)) * 0.26;
      return vec3(x, y, z);
    } else if (layer < 0.64) {
      float fIdx = floor(clamp(elev * 7.0, 0.0, 6.0));
      float h = clamp(r0, 0.0, 1.0);
      float baseAngle = fIdx * 0.8975979 + t * 0.08;
      float baseDist = 0.85 + (mod(fIdx, 2.0) < 0.5 ? 0.45 : 0.08);
      float bx = cos(baseAngle) * baseDist;
      float bz = sin(baseAngle) * baseDist;
      float fanHeight = (1.65 + mod(fIdx, 3.0) * 0.28) * (1.0 + specVal * 0.18 + uBass * 0.12);
      float fanSpread = (0.12 + pow(h, 0.72) * 0.85) * (1.0 + specVal * 0.15);
      float ruffle = sin(ang * 5.0 + h * 4.0 + fIdx) * 0.14 * h;
      float currentSway = sin(t * 1.35 + fIdx * 1.2 + h * 2.6) * 0.18 * h;
      float tangentX = -sin(baseAngle);
      float tangentZ = cos(baseAngle);
      float bladeOffset = cos(ang) * fanSpread;
      float depthCurl = sin(ang) * 0.16 * h + ruffle;
      return vec3(
        bx + tangentX * bladeOffset + cos(baseAngle) * depthCurl + currentSway,
        -1.52 + h * fanHeight + abs(sin(ang * 3.0)) * 0.08 * h,
        bz + tangentZ * bladeOffset + sin(baseAngle) * depthCurl
      );
    } else if (layer < 0.86) {
      float aIdx = floor(clamp(elev * 5.0, 0.0, 4.0));
      float ringAngle = aIdx * 1.25663706 + 0.42 + t * 0.08;
      float ringDist = aIdx < 0.5 ? 0.0 : 1.08;
      float cx = cos(ringAngle) * ringDist;
      float cz = sin(ringAngle) * ringDist;
      float tentacleFrac = clamp(r0, 0.0, 1.0);
      float pulse = 1.0 + uBass * 0.32 + uBeat * 0.28 + specVal * 0.16;
      float openR = (0.14 + tentacleFrac * 0.52) * pulse;
      float sway = sin(t * 2.1 + ang * 3.0 + aIdx) * 0.09 * tentacleFrac;
      float y = -1.36 + sin(tentacleFrac * 2.4504) * 0.74 * pulse + (aIdx < 0.5 ? 0.16 : 0.0);
      return vec3(cx + cos(ang) * openR + sway, y, cz + sin(ang) * openR);
    } else {
      float rise = fract(elev + t * (0.11 + r0 * 0.08));
      float y = -1.55 + rise * 3.65;
      float spiralA = ang + t * 0.32 + rise * 2.4;
      float rad = (0.45 + r0 * 1.95) * (1.0 + uBeat * 0.08);
      return vec3(cos(spiralA) * rad + sin(t * 1.8 + elev * 9.0) * 0.12, y, sin(spiralA) * rad);
    }
  } else if (preset == 22) {
    // 22: QUANTUM FLUX TORUS — Helical tokamak plasma ring, 12 D-shaped field coils, polar solenoid jets & dipole arcs
    if (layer < 0.34) {
      float phi = ang + t * 0.42;
      float theta = elev * TAU + phi * 5.0 - t * 1.4;
      float minorR = (0.28 + r0 * 0.20) * (1.0 + uBass * 0.28 + uBeat * 0.22);
      float majorR = 1.62 + sin(phi * 3.0 + t * 1.8) * 0.06;
      float radial = majorR + cos(theta) * minorR;
      return vec3(cos(phi) * radial, sin(theta) * minorR * 1.12, sin(phi) * radial);
    } else if (layer < 0.66) {
      float cIdx = floor(clamp(elev * 12.0, 0.0, 11.0));
      float coilPhi = cIdx * 0.52359878 + t * 0.14;
      float coilR = (0.58 + (r0 - 0.5) * 0.07) * (1.0 + specVal * 0.24 + uBass * 0.12);
      float ca = cos(ang);
      float dRadial = 1.62 + ca * coilR * (ca < 0.0 ? 0.78 : 1.08);
      return vec3(cos(coilPhi) * dRadial, sin(ang) * coilR * 1.32, sin(coilPhi) * dRadial);
    } else if (layer < 0.86) {
      float jetHeight = 1.85 + uBass * 0.45 + uBeat * 0.55;
      float yNorm = elev * 2.0 - 1.0;
      float y = yNorm * jetHeight;
      float flare = 0.16 + pow(abs(yNorm), 2.4) * (0.42 + uBeat * 0.28);
      float rad = flare * (0.55 + r0 * 0.45);
      float spin = ang + y * 2.4 + t * 1.1;
      return vec3(cos(spin) * rad, y, sin(spin) * rad);
    } else {
      float colat = 0.22 + elev * 2.70159265;
      float sinC = sin(colat);
      float cosC = cos(colat);
      float shellL = (2.35 + r0 * 0.65) * (1.0 + specVal * 0.14);
      float dipoleR = shellL * sinC * sinC;
      float az = ang + t * 0.22;
      return vec3(dipoleR * sinC * cos(az), dipoleR * cosC * 1.25, dipoleR * sinC * sin(az));
    }
  } else if (preset == 23) {
    // 23: PRISMATIC GLASS FOUNTAIN — Central spire jet, 8 ballistic parabolic liquid-light arcs, splash ripples & mist
    if (layer < 0.24) {
      float flow = fract(elev + t * 0.42);
      float peakY = 1.48 + uBass * 0.55 + uBeat * 0.45;
      float y = -1.68 + flow * (peakY + 1.68);
      float rad = (0.09 + pow(flow, 1.8) * 0.18 + r0 * 0.07) * (1.0 + uBass * 0.18);
      float spin = ang + flow * 3.5 + t * 0.9;
      return vec3(cos(spin) * rad, y, sin(spin) * rad);
    } else if (layer < 0.64) {
      float arcIdx = floor(clamp(elev * 8.0, 0.0, 7.0));
      float isEven = mod(arcIdx, 2.0) < 0.5 ? 1.0 : 0.0;
      float s = fract(r0 + t * (0.36 + (1.0 - isEven) * 0.06));
      float arcAngle = arcIdx * 0.78539816 + t * 0.16;
      float spreadAng = arcAngle + sin(ang * 2.0) * 0.07 * s;
      float vOut = (1.58 + (isEven > 0.5 ? 0.34 : -0.14)) * (1.0 + specVal * 0.22 + uBass * 0.14);
      float vUp = 2.15 + uBass * 0.45 + uBeat * 0.38;
      float startY = 1.38 + uBass * 0.35;
      float radial = 0.14 + vOut * s;
      float y = max(-1.68, startY + vUp * s - 2.675 * s * s);
      return vec3(cos(spreadAng) * radial, y, sin(spreadAng) * radial);
    } else if (layer < 0.86) {
      float ripplePhase = fract(r0 + t * 0.26);
      float rad = 0.35 + ripplePhase * 2.35;
      float ringWave = sin(rad * 7.5 - t * 4.2) * (0.08 + uBass * 0.14);
      float dRim = (rad - 1.55) / 0.32;
      float splashCrown = exp(-dRim * dRim) * (0.22 + uBeat * 0.42 + specVal * 0.22) * elev;
      float theta = ang + t * 0.12;
      return vec3(cos(theta) * rad, -1.68 + ringWave + splashCrown, sin(theta) * rad);
    } else {
      float mistCycle = fract(elev + t * 0.10);
      float rad = (0.75 + r0 * 2.05) * (1.0 + specVal * 0.12);
      float theta = ang + t * (0.24 - r0 * 0.08);
      float y = -1.43 + mistCycle * 3.55 + sin(t * 1.9 + ang * 2.0) * 0.14;
      return vec3(cos(theta) * rad, y, sin(theta) * rad);
    }
  } else if (preset == 24) {
    // 24: CELESTIAL STAR MANDALA — 9-fold rose-curve sacred core, 9 orbiting planetary jewels, 18-fold rosette halo & stardust
    if (layer < 0.28) {
      float theta = ang + t * 0.22;
      float petal = 0.52 + 0.48 * cos(theta * 9.0);
      float rad = (0.35 + r0 * 1.15) * petal * (1.0 + uBass * 0.24 + uBeat * 0.20);
      float z = sin(theta * 9.0 + t * 1.4) * 0.24 * r0 + (elev - 0.5) * 0.18;
      return vec3(cos(theta) * rad, sin(theta) * rad, z);
    } else if (layer < 0.62) {
      float oIdx = floor(clamp(elev * 9.0, 0.0, 8.0));
      float orbAngle = oIdx * 0.69813170 - t * 0.18;
      float ringR = (1.58 + (mod(oIdx, 2.0) < 0.5 ? 0.18 : -0.10)) * (1.0 + specVal * 0.16 + uBass * 0.10);
      vec3 center = vec3(cos(orbAngle) * ringR, sin(orbAngle) * ringR, sin(orbAngle * 2.0 + t * 0.9) * 0.34);
      float jewelR = (0.14 + pow(r0, 0.55) * 0.20) * (1.0 + uBeat * 0.32 + specVal * 0.15);
      float phi = acos(clamp(fract(elev * 13.7) * 2.0 - 1.0, -1.0, 1.0));
      float az = ang + t * 0.6;
      return center + vec3(jewelR * sin(phi) * cos(az), jewelR * cos(phi), jewelR * sin(phi) * sin(az));
    } else if (layer < 0.86) {
      float theta = ang - t * 0.14;
      float lace = abs(sin(theta * 9.0));
      float rad = (1.92 + lace * 0.42 + (r0 - 0.5) * 0.14) * (1.0 + specVal * 0.18 + uBass * 0.12);
      float z = cos(theta * 18.0 - t * 1.2) * 0.22 + (elev - 0.5) * 0.28;
      return vec3(cos(theta) * rad, sin(theta) * rad, z);
    } else {
      float rise = fract(elev + t * 0.09);
      float swirl = ang + t * 0.26 + rise * 2.1;
      float rad = 0.85 + r0 * 1.95;
      return vec3(cos(swirl) * rad, -1.95 + rise * 3.9, sin(swirl) * rad - 0.55);
    }
  } else {
    // 7: GLASS PETALS — Swirling translucent crystal blossom breeze
    float heightCycle = fract(r0 - t * (0.065 + uMid * 0.06));
    float y = mix(-2.1, 2.3, heightCycle);
    float funnelR = 0.58 + pow(abs(y * 0.48), 1.2) * 1.65 + elev * 1.15 + specVal * 0.38;
    float swirl = ang + t * (0.32 + 0.40 / (0.5 + funnelR)) + y * 1.25;
    float flutterX = sin(t * 1.9 + phase * 18.0) * 0.16;
    float flutterY = cos(t * 1.5 + phase * 14.0) * 0.12;
    vec3 p = vec3(cos(swirl) * funnelR + flutterX, y + flutterY, sin(swirl) * funnelR);
    p.yz = rot2(0.18) * p.yz;
    return p;
  }
}

vec3 coverCloudPos(vec4 cloudPos, vec4 seed, float t, float specVal) {
  if (cloudPos.w > 0.5) {
    vec3 p = cloudPos.xyz;
    p.z += sin(t * 1.9 + p.x * 2.4 + p.y * 2.1) * 0.05 + specVal * 0.34 + uBass * 0.22;
    return p;
  }
  // Framing orbital cosmic ring around the reconstructed 3D cover matrix
  float rad = 2.05 + seed.x * 1.15 + specVal * 0.28;
  float a = seed.y + t * 0.26;
  return vec3(cos(a) * rad, sin(a) * rad * 0.85, (seed.z - 0.5) * 0.85 - 0.35);
}

vec3 terrainPos(vec4 seed, vec2 extra, float t, out float outElev) {
  // 3D Rolling Acoustic Topography: X = frequency span, Z = time history scrolling back toward horizon
  float u = seed.x;
  float v = seed.z;
  float h = texture(uTerrainTex, vec2(u, v)).r;
  float x = (u * 2.0 - 1.0) * 3.1;
  float z = mix(1.95, -2.65, v);
  float ridge = h * (1.72 + uBass * 0.45);
  float ripple = sin(x * 2.6 + t * 1.6) * cos(z * 1.8 - t * 1.2) * 0.055;
  // Subtle starlight horizon canopy for top 10% seed layer
  if (seed.w > 0.90) {
    outElev = 0.25 + h * 0.6;
    return vec3(x * 1.15, 1.35 + extra.y * 0.85, z);
  }
  outElev = h;
  vec3 p = vec3(x, -0.88 + ridge + ripple, z);
  p.yz = rot2(0.32) * p.yz;
  return p;
}

void main() {
  int binIdx = clamp(int(aExtra.x * 63.0), 0, 63);
  float specVal = uSpectrum[binIdx];

  int pFrom = int(floor(uFromPreset + 0.5));
  int pTo = int(floor(uToPreset + 0.5));
  float m = smoothstep(0.0, 1.0, uMorph);

  float terrElevA = 0.0;
  float terrElevB = 0.0;
  vec3 posA = (pFrom == 8)
    ? coverCloudPos(aCloudPos, aSeed, uTime, specVal)
    : ((pFrom == 9) ? terrainPos(aSeed, aExtra, uTime, terrElevA) : formationPos(pFrom, aSeed, aExtra, uTime, specVal));
  vec3 posB = (pFrom == pTo)
    ? posA
    : ((pTo == 8)
        ? coverCloudPos(aCloudPos, aSeed, uTime, specVal)
        : ((pTo == 9) ? terrainPos(aSeed, aExtra, uTime, terrElevB) : formationPos(pTo, aSeed, aExtra, uTime, specVal)));
  vec3 pos = mix(posA, posB, m);
  float cloudBlend = mix(float(pFrom == 8), float(pTo == 8), m) * step(0.5, aCloudPos.w);
  float terrainBlend = mix(float(pFrom == 9), float(pTo == 9), m);
  float terrainElev = mix(terrElevA, terrElevB, m);
  float contourLine = smoothstep(0.84, 0.98, abs(sin(terrainElev * 18.0))) * terrainBlend;

  // v1.7.4 Gravitational-Well Damped-Spring Beat Breathing (Inhale Pull + Elastic Swirl Recoil)
  float smoothKick = smoothstep(0.0, 1.4, uBeat) * 1.0;
  float rDist = length(pos) + 0.001;
  vec3 rDir = pos / rDist;
  float wellFactor = 1.0 / (0.65 + rDist * rDist * 0.45);
  pos -= rDir * (uGravityPull * 0.28 * wellFactor);
  pos += rDir * (uGravityRecoil * (0.26 + 0.18 * aSeed.w));
  pos.xz = rot2(uGravitySwirl * 0.14 * wellFactor) * pos.xz;
  float radialSwell = 1.0 + smoothKick * (0.14 + 0.12 * aSeed.w) + specVal * smoothKick * 0.10;
  pos *= radialSwell;
  pos += fluidCurl(pos * 1.3, uTime * 1.0) * (uSnare * 0.08 + smoothKick * 0.06);

  // v1.8.2 Cinematic 3D Camera Rig (Drift / Orbit / Dolly / Beat Snap)
  pos.xz = rot2(uCamRig.x) * pos.xz;
  pos.yz = rot2(uCamRig.y) * pos.yz;

  // v1.7.1 + Batch 6 Lyric Chinese Contour Particle Sculpting (Crisp Core / Faded Edge / Safe Zone Dimming)
  float isSculpted = step(0.5, aMorphTarget.w) * uSculptStrength;
  float coreWeight = clamp((aMorphTarget.w - 0.55) / 0.45, 0.0, 1.0);
  if (aMorphTarget.w > 0.5 && (uSculptStrength > 0.005 || uSculptDisperse > 0.005)) {
    vec3 targetPos = aMorphTarget.xyz;
    // Tightened shimmer so glyph strokes stay razor legible on beats
    targetPos.z += sin(uTime * 2.2 + aSeed.y * 4.0) * 0.014 + smoothKick * 0.025;
    // Explosive stardust dispersion outward when the lyric line finishes
    vec3 burstDir = normalize(vec3(targetPos.x, targetPos.y - 0.35, aSeed.z - 0.5) + vec3(0.001));
    vec3 dispersed = targetPos + (burstDir * 1.45 + fluidCurl(targetPos * 1.8, uTime) * 0.85) * uSculptDisperse;
    pos = mix(pos, dispersed, clamp(uSculptStrength, 0.0, 1.0));
  }

  // v1.7.5 Interactive 3D Pointer Gravity: Velocity Vortex + Hover Dwell Orbit Ring + Hold Singularity Collapse
  float pointerGlow = 0.0;
  if (uMouseActive > 0.01) {
    vec2 aspect = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
    vec3 mousePos = vec3((uMouse - 0.5) * 2.9 * aspect, 0.0);
    vec3 diff = pos - mousePos;
    float d = length(diff);
    float influence = exp(-d * 1.15) * uMouseActive;
    vec3 dir = normalize(diff + vec3(0.0001));
    vec3 swirl = normalize(vec3(-diff.y, diff.x, diff.z * 0.45) + vec3(0.0001));
    float velBoost = clamp(length(uMouseVel) * 24.0, 0.0, 1.8);

    // Tangential vortex + gravitational attraction on move
    pos += swirl * influence * (0.44 + velBoost * 0.35 + uMid * 0.28) - dir * influence * (0.14 + uMouseCharge * 0.85);

    // Dwell orbit ring lock when cursor pauses
    if (uMouseDwell > 0.02 && d < 1.85) {
      float orbitR = mix(0.56, 0.22, uMouseCharge) + sin(uTime * 3.0 + aSeed.y * 5.0) * 0.06;
      float orbAng = atan(diff.y, diff.x) + uTime * (1.8 + uMouseCharge * 2.6);
      vec3 ringPos = mousePos + vec3(cos(orbAng) * orbitR, sin(orbAng) * orbitR, diff.z * 0.35);
      float ringBlend = smoothstep(1.85, 0.15, d) * uMouseDwell * (0.58 + uMouseCharge * 0.32);
      pos = mix(pos, ringPos, ringBlend);
      pointerGlow = ringBlend * (0.45 + uMouseCharge * 0.75);
    }
  }

  // Smooth expanding hydrodynamic ripple waves (zero harsh flash!)
  float rippleGlow = 0.0;
  for (int i = 0; i < 6; i++) {
    vec4 b = uBursts[i];
    if (b.z >= 0.0 && b.z <= 1.0) {
      vec2 aspect = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
      vec3 bPos = vec3(b.xy * 1.95 * aspect, 0.0);
      vec3 delta = pos - bPos;
      float dist = length(delta);
      float waveR = b.z * 4.3;
      float ring = exp(-pow((dist - waveR) * 2.4, 2.0)) * sin(b.z * PI) * b.w;
      pos += normalize(delta + vec3(0.0001)) * ring * 0.62;
      rippleGlow += ring;
    }
  }

  // Portrait-aware perspective framing + 3-Tier Volumetric Depth Layering (Foreground Bokeh / Mid Starlight / Far Dust)
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  float portrait = clamp((1.0 - aspect) / 0.56, 0.0, 1.0);
  float camZ = (4.32 + portrait * 1.25 + uCamRig.z) - uBass * 0.16 - uGravityRecoil * 0.22;
  float zDist = max(0.35, camZ - pos.z);
  float bokehFactor = smoothstep(2.45, 1.45, zDist) * (1.0 - isSculpted) * (1.0 - cloudBlend);
  float farDust = smoothstep(4.8, 6.6, zDist);
  float parallaxShift = (bokehFactor * 0.16 - farDust * 0.06) * uMouseActive;
  float fov = 1.66;
  vec2 projected = vec2(pos.x / max(aspect, 0.68), pos.y * (1.0 + portrait * 0.24)) * (fov / zDist)
    + (uMouse - 0.5) * parallaxShift;

  // Dim and gently part non-sculpted background particles inside the lyric safe zone
  vec2 zoneCenter = vec2((uLyricSafeZone.x + uLyricSafeZone.z) * 0.5, (uLyricSafeZone.y + uLyricSafeZone.w) * 0.5);
  vec2 zoneSize = max(vec2(0.25), uLyricSafeZone.zw - uLyricSafeZone.xy);
  float inSafeX = smoothstep(uLyricSafeZone.x - 0.14, uLyricSafeZone.x + 0.05, projected.x)
                * (1.0 - smoothstep(uLyricSafeZone.z - 0.05, uLyricSafeZone.z + 0.14, projected.x));
  float inSafeY = smoothstep(uLyricSafeZone.y - 0.14, uLyricSafeZone.y + 0.05, projected.y)
                * (1.0 - smoothstep(uLyricSafeZone.w - 0.05, uLyricSafeZone.w + 0.14, projected.y));
  float lyricZoneMask = inSafeX * inSafeY * (1.0 - isSculpted);
  vec2 repelVec = projected - zoneCenter;
  float repelLen = max(0.08, length(repelVec));
  projected += (repelVec / repelLen) * lyricZoneMask * (0.065 + bokehFactor * 0.085);

  // Anchor sculpted lyric particle constellation cleanly inside the lyric stage safe zone above the active DOM lyric
  if (isSculpted > 0.005) {
    vec2 normGlyph = vec2(aMorphTarget.x / 2.35, (aMorphTarget.y - 0.42) / 0.78);
    vec2 sculptAnchor = zoneCenter + vec2(0.0, zoneSize.y * mix(0.26, 0.22, portrait));
    vec2 sculptSpan = vec2(min(zoneSize.x * 0.44, mix(0.46, 0.74, portrait)), min(zoneSize.y * 0.18, mix(0.16, 0.12, portrait)));
    vec2 burst2 = (vec2(aMorphTarget.x, aMorphTarget.y - 0.42) * 0.18 + fluidCurl(aMorphTarget.xyz * 1.4, uTime).xy * 0.09) * uSculptDisperse;
    vec2 sculptNdc = sculptAnchor + normGlyph * sculptSpan + burst2;
    projected = mix(projected, sculptNdc, clamp(isSculpted, 0.0, 1.0));
  }

  gl_Position = vec4(projected, clamp(pos.z * 0.1, -0.99, 0.99), 1.0);

  // Crisp starlight pinpoint sizing + soft foreground bokeh aperture discs
  float hero = step(0.968, aSeed.w);
  float sakuraBlend = mix(float(pFrom == 7), float(pTo == 7), m);
  float baseSize = mix(1.2, 4.0, pow(aSeed.w, 2.5)) + hero * 5.6 + sakuraBlend * 1.1 + bokehFactor * 7.5;
  float audioBoost = 1.0 + specVal * 1.18 + smoothKick * 0.54 + rippleGlow * 0.88;
  float resScale = clamp(max(uResolution.x, uResolution.y) / 1360.0, 0.96, 2.15) * (1.0 + portrait * 0.28);
  float ambientSize = clamp(((baseSize * audioBoost * resScale * uDensityScale) / (zDist * 0.45)) * mix(1.0, 0.72, lyricZoneMask), 1.35, 28.0);
  float sculptSize = clamp(mix(1.3, uSculptPointMax, pow(coreWeight, 0.85)) * (0.94 + smoothKick * 0.12), 1.2, uSculptPointMax);
  gl_PointSize = mix(ambientSize, sculptSize, isSculpted);

  vColorMix = mix(fract(aSeed.x * 0.85 + specVal * 0.44 + rippleGlow * 0.25), clamp(terrainElev * 1.22, 0.0, 1.0), terrainBlend);
  // Steady hero star flares + smooth beat/ripple glow (suppressed on sculpted lyric strokes for crisp edges)
  vGlassSheen = (hero * 1.12 + rippleGlow * 0.72 + smoothKick * 0.30 + contourLine * 0.55 + pointerGlow * 0.9) * (1.0 - isSculpted * 0.95);
  vDepth = clamp(1.0 - (zDist - 1.2) / 6.2, 0.20, 1.0);
  vPetal = sakuraBlend * step(0.88, aSeed.w) * (1.0 - isSculpted) * (1.0 - cloudBlend) * (1.0 - terrainBlend);
  vBokeh = bokehFactor;
  vSculptCore = isSculpted * mix(0.18, 1.0, coreWeight);
  vCloudColor = aCloudColor.rgb;
  vCloudMix = cloudBlend * (1.0 - isSculpted * 0.8);
  float ambientAlpha = (0.125 + portrait * 0.11 + hero * 0.58 + specVal * 0.40 + smoothKick * 0.22 + rippleGlow * 0.55 + cloudBlend * (0.28 + aCloudColor.a * 0.38) + contourLine * 0.35) * vDepth * (1.0 - bokehFactor * 0.45) * (1.0 - farDust * 0.35) * mix(1.0, uBgLyricDim, lyricZoneMask);
  float sculptAlpha = mix(uSculptEdgeAlpha, uSculptCoreAlpha, pow(coreWeight, 1.45)) * (0.92 + smoothKick * 0.08);
  vAlpha = clamp(mix(ambientAlpha, sculptAlpha, isSculpted), 0.04, 0.98) * clamp(uStartupFade, 0.0, 1.0);
}
`;

const PARTICLE_FRAG = `#version 300 es
precision highp float;

in float vColorMix;
in float vAlpha;
in float vGlassSheen;
in float vDepth;
in float vPetal;
in float vBokeh;
in float vSculptCore;
in vec3 vCloudColor;
in float vCloudMix;

uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;
uniform float uMobileMode;

out vec4 fragColor;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;

  if (vPetal > 0.5) {
    vec2 q = vec2(p.x * 1.35, p.y);
    float d = length(q) + 0.24 * sin(atan(q.y, q.x) * 2.0);
    if (d > 0.94) discard;
    float soft = smoothstep(0.94, 0.18, d);
    vec3 pCol = mix(uColorC, vec3(1.0, 0.92, 0.98), 0.50);
    fragColor = vec4(pCol * soft * vAlpha * 0.85, soft * vAlpha);
    return;
  }

  float r2 = dot(p, p);
  if (r2 > 1.0) discard;

  // Sculpted lyric strokes render with a tight luminous core & soft faded edge; ambient stars retain V1 bokeh flare
  float sculptFlag = smoothstep(0.01, 0.12, vSculptCore);
  float haloExp = mix(mix(5.8, 1.8, vBokeh), 14.5, sculptFlag);
  float coreExp = mix(mix(22.0, 4.5, vBokeh), 24.0, sculptFlag);
  float halo = exp(-r2 * haloExp);
  float core = exp(-r2 * coreExp);
  float bokehRim = smoothstep(0.45, 0.82, r2) * smoothstep(1.0, 0.80, r2) * vBokeh * 0.65 * (1.0 - sculptFlag);

  float flare = 0.0;
  if (vGlassSheen > 0.88 && vBokeh < 0.4 && sculptFlag < 0.2) {
    float crossX = exp(-abs(p.y) * 15.0) * exp(-abs(p.x) * 2.8);
    float crossY = exp(-abs(p.x) * 15.0) * exp(-abs(p.y) * 2.8);
    flare = (crossX + crossY) * 0.56 * min(vGlassSheen, 1.6);
  }

  vec3 col = mix(uColorA, uColorB, smoothstep(0.0, 0.62, vColorMix));
  col = mix(col, uColorC, smoothstep(0.55, 1.0, vColorMix));
  col = mix(col, vCloudColor, clamp(vCloudMix * 0.94, 0.0, 1.0));
  vec3 sculptTint = mix(col, vec3(0.92, 0.98, 1.0), 0.35 + vSculptCore * 0.55);
  col = mix(col, sculptTint, sculptFlag);
  col = mix(col, vec3(1.0, 0.99, 1.0), core * mix(0.82 - vCloudMix * 0.48 - vBokeh * 0.35, 0.92, sculptFlag) + flare * 0.55 + bokehRim * 0.4);

  float haloWeight = mix(0.46, 0.22, sculptFlag);
  float coreWeightMul = mix(0.90 - vBokeh * 0.42, 1.06, sculptFlag);
  float intensity = (halo * haloWeight + core * coreWeightMul + flare + bokehRim) * vAlpha;
  fragColor = vec4(col * intensity, intensity);
}
`;

const TRAIL_DECAY_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uDecay;
uniform float uPrismShift;
uniform float uBloomLift;
out vec4 fragColor;
void main() {
  if (uPrismShift <= 0.00005 && uBloomLift <= 0.0005) {
    vec4 c = texture(uTex, vUv) * uDecay;
    c.rgb = max(c.rgb - vec3(0.002), vec3(0.0));
    fragColor = c;
    return;
  }
  vec2 radial = vUv - vec2(0.5);
  float dist = length(radial);
  vec2 offset = radial * (uPrismShift * (0.6 + dist * 1.4));
  float r = texture(uTex, clamp(vUv + offset, 0.0, 1.0)).r;
  float g = texture(uTex, vUv).g;
  float b = texture(uTex, clamp(vUv - offset, 0.0, 1.0)).b;
  vec3 base = vec3(r, g, b);
  vec2 px = vec2(0.0022, 0.0022);
  vec3 bloom = (
    texture(uTex, clamp(vUv + vec2(px.x, px.y), 0.0, 1.0)).rgb +
    texture(uTex, clamp(vUv + vec2(-px.x, px.y), 0.0, 1.0)).rgb +
    texture(uTex, clamp(vUv + vec2(px.x, -px.y), 0.0, 1.0)).rgb +
    texture(uTex, clamp(vUv + vec2(-px.x, -px.y), 0.0, 1.0)).rgb
  ) * 0.25;
  vec3 outRgb = (base + bloom * uBloomLift) * uDecay;
  fragColor = vec4(outRgb, 1.0);
}
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Shader compile error: ${log}`);
  }
  return shader;
}

function createProgram(gl, vertSrc, fragSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`Program link error: ${log}`);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return prog;
}

function startProgramAsync(gl, vertSrc, fragSrc) {
  const vs = gl.createShader(gl.VERTEX_SHADER);
  gl.shaderSource(vs, vertSrc);
  gl.compileShader(vs);
  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  gl.shaderSource(fs, fragSrc);
  gl.compileShader(fs);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  return { prog, vs, fs };
}

function finalizeProgramAsync(gl, entry, label) {
  const ok = gl.getProgramParameter(entry.prog, gl.LINK_STATUS);
  const vsLog = ok ? '' : gl.getShaderInfoLog(entry.vs);
  const fsLog = ok ? '' : gl.getShaderInfoLog(entry.fs);
  const pLog = ok ? '' : gl.getProgramInfoLog(entry.prog);
  gl.deleteShader(entry.vs);
  gl.deleteShader(entry.fs);
  if (!ok) {
    gl.deleteProgram(entry.prog);
    throw new Error(`Async program link error (${label}): ${pLog || vsLog || fsLog}`);
  }
  return entry.prog;
}

export class WebGLParticleEngine {
  constructor(canvas, { maxParticles = 105000, maxDpr = 2, mobileFastNebula = false, deferInit = false, onGpuInfo = null, onReady = null } = {}) {
    this.canvas = canvas;
    this.maxParticles = maxParticles;
    this.maxDpr = maxDpr;
    this.mobileFastNebula = Boolean(mobileFastNebula);
    this.density = LYRIC_CLARITY_DEFAULTS.desktop.density;
    this.activeParticles = Math.floor(maxParticles * this.density);

    this.fromPreset = 0;
    this.toPreset = 0;
    this.morphProgress = 1.0;

    this.mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, active: 0 };
    this.pointerField = new PointerGravityField();
    this.cameraRig = new CinematicCameraRig({ mode: 'drift' });
    this.prismBloomEnabled = true;
    this.bursts = Array.from({ length: 6 }, () => ({ x: 0, y: 0, age: -1, intensity: 0 }));
    this.burstCursor = 0;

    this.palette = {
      a: [0.32, 0.86, 1.0],
      b: [0.58, 0.45, 1.0],
      c: [0.95, 0.56, 0.88],
    };
    this.targetPalette = {
      a: [...this.palette.a],
      b: [...this.palette.b],
      c: [...this.palette.c],
    };

    this.spectrum64 = new Float32Array(64);
    this.smoothBeat = 0;
    this.smoothSnare = 0;
    this.time = 0;
    this.ready = false;
    this.contextLost = false;

    // v1.7.1 + Batch 6 Lyric Contour Sculpting & Safe-Zone Dimming state
    this.lyricSculptEnabled = false;
    this.sculptTextKey = '';
    this.sculptTierKey = '';
    this.sculptHasData = false;
    this.sculptStrength = 0;
    this.sculptTargetStrength = 0;
    this.sculptDisperse = 0;
    this.sculptTargetDisperse = 0;
    this.lyricSafeZone = [-0.10, -0.45, 0.92, 0.55];
    this.lyricClarityProfile = resolveLyricClarityProfile();
    this.lastSculptActiveCount = 0;
    this.lastSculptLayout = null;
    this.morphTargetData = null;
    // v1.7.2 Album Cover RGB Point-Cloud buffers (lazily allocated on demand)
    this.cloudPosData = null;
    this.cloudColData = null;
    this._pendingCoverImg = null;
    this._pendingCoverPalette = null;
    this._coverCloudDirty = false;
    // v2.10.1 Non-blocking startup & parallel shader compile state
    this.initialized = false;
    this.nebulaReady = false;
    this.particleProgReady = false;
    this.trailProgReady = false;
    this.rendererName = '';
    this.isSoftwareRenderer = false;
    this._parallelExt = null;
    this._pendingPrograms = null;
    this._bootRampStart = 0;
    this._bootRampDurationMs = 700;
    this.bootRampProgress = 1.0;
    this.startupFade = 1.0;
    this._trailsDelayUntil = 0;
    this._onGpuInfo = typeof onGpuInfo === 'function' ? onGpuInfo : null;
    this._onReady = typeof onReady === 'function' ? onReady : null;
    // v1.7.3 Rolling 3D Acoustic Wave Terrain History (64x32 R8 spectrogram texture)
    this.terrainHistory = new AcousticTerrainHistory({ cols: 64, rows: 32 });
    this.terrainPushAccum = 0;
    // v1.7.4 Gravitational-Well Beat Breather & Ping-Pong GPU Fluid Motion Trails
    this.gravityWell = new GravityWellBreather();
    this.fluidTrailsEnabled = !mobileFastNebula;
    this.trailDecay = 0.78;
    this.trailIdx = 0;
    this.trailReady = false;
    this.trailFbos = [null, null];
    this.trailTexs = [null, null];
    this.trailWidth = 0;
    this.trailHeight = 0;

    if (this.canvas) {
      this.canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.contextLost = true;
        this.ready = false;
        this.initialized = false;
        this.nebulaReady = false;
        this.particleProgReady = false;
        this.trailProgReady = false;
        this._pendingPrograms = null;
        this.trailReady = false;
        this.trailFbos = [null, null];
        this.trailTexs = [null, null];
        this.trailWidth = 0;
        this.trailHeight = 0;
        this.terrainTex = null;
      });
      this.canvas.addEventListener('webglcontextrestored', () => {
        this.contextLost = false;
        this.initialized = false;
        this.nebulaReady = false;
        this.particleProgReady = false;
        this.trailProgReady = false;
        this._pendingPrograms = null;
        this.trailReady = false;
        this.trailFbos = [null, null];
        this.trailTexs = [null, null];
        this.trailWidth = 0;
        this.trailHeight = 0;
        this.initGL();
        this.resize();
      });
    }

    if (!deferInit) {
      this.initGL();
    }
  }

  get isBootRamping() {
    return Boolean(this.initialized && (!this.particleProgReady || this.bootRampProgress < 1.0));
  }

  _bindNebulaUniforms(gl) {
    this.uNebula = {
      res: gl.getUniformLocation(this.nebulaProg, 'uResolution'),
      time: gl.getUniformLocation(this.nebulaProg, 'uTime'),
      bass: gl.getUniformLocation(this.nebulaProg, 'uBass'),
      mid: gl.getUniformLocation(this.nebulaProg, 'uMid'),
      treble: gl.getUniformLocation(this.nebulaProg, 'uTreble'),
      beat: gl.getUniformLocation(this.nebulaProg, 'uBeat'),
      mouse: gl.getUniformLocation(this.nebulaProg, 'uMouse'),
      colorA: gl.getUniformLocation(this.nebulaProg, 'uColorA'),
      colorB: gl.getUniformLocation(this.nebulaProg, 'uColorB'),
      colorC: gl.getUniformLocation(this.nebulaProg, 'uColorC'),
      mobileMode: gl.getUniformLocation(this.nebulaProg, 'uMobileMode'),
    };
  }

  _bindTrailUniforms(gl) {
    this.uTrail = {
      tex: gl.getUniformLocation(this.trailProg, 'uTex'),
      decay: gl.getUniformLocation(this.trailProg, 'uDecay'),
      prismShift: gl.getUniformLocation(this.trailProg, 'uPrismShift'),
      bloomLift: gl.getUniformLocation(this.trailProg, 'uBloomLift'),
    };
  }

  _bindParticleUniforms(gl) {
    this.uParticle = {
      res: gl.getUniformLocation(this.particleProg, 'uResolution'),
      time: gl.getUniformLocation(this.particleProg, 'uTime'),
      bass: gl.getUniformLocation(this.particleProg, 'uBass'),
      mid: gl.getUniformLocation(this.particleProg, 'uMid'),
      treble: gl.getUniformLocation(this.particleProg, 'uTreble'),
      beat: gl.getUniformLocation(this.particleProg, 'uBeat'),
      snare: gl.getUniformLocation(this.particleProg, 'uSnare'),
      energy: gl.getUniformLocation(this.particleProg, 'uEnergy'),
      fromPreset: gl.getUniformLocation(this.particleProg, 'uFromPreset'),
      toPreset: gl.getUniformLocation(this.particleProg, 'uToPreset'),
      morph: gl.getUniformLocation(this.particleProg, 'uMorph'),
      mouse: gl.getUniformLocation(this.particleProg, 'uMouse'),
      mouseVel: gl.getUniformLocation(this.particleProg, 'uMouseVel'),
      mouseActive: gl.getUniformLocation(this.particleProg, 'uMouseActive'),
      mouseDwell: gl.getUniformLocation(this.particleProg, 'uMouseDwell'),
      mouseCharge: gl.getUniformLocation(this.particleProg, 'uMouseCharge'),
      densityScale: gl.getUniformLocation(this.particleProg, 'uDensityScale'),
      sculptStrength: gl.getUniformLocation(this.particleProg, 'uSculptStrength'),
      sculptDisperse: gl.getUniformLocation(this.particleProg, 'uSculptDisperse'),
      lyricSafeZone: gl.getUniformLocation(this.particleProg, 'uLyricSafeZone'),
      bgLyricDim: gl.getUniformLocation(this.particleProg, 'uBgLyricDim'),
      sculptPointMax: gl.getUniformLocation(this.particleProg, 'uSculptPointMax'),
      sculptCoreAlpha: gl.getUniformLocation(this.particleProg, 'uSculptCoreAlpha'),
      sculptEdgeAlpha: gl.getUniformLocation(this.particleProg, 'uSculptEdgeAlpha'),
      startupFade: gl.getUniformLocation(this.particleProg, 'uStartupFade'),
      gravityPull: gl.getUniformLocation(this.particleProg, 'uGravityPull'),
      gravityRecoil: gl.getUniformLocation(this.particleProg, 'uGravityRecoil'),
      gravitySwirl: gl.getUniformLocation(this.particleProg, 'uGravitySwirl'),
      camRig: gl.getUniformLocation(this.particleProg, 'uCamRig'),
      terrainTex: gl.getUniformLocation(this.particleProg, 'uTerrainTex'),
      spectrum: gl.getUniformLocation(this.particleProg, 'uSpectrum[0]'),
      bursts: gl.getUniformLocation(this.particleProg, 'uBursts[0]'),
      colorA: gl.getUniformLocation(this.particleProg, 'uColorA'),
      colorB: gl.getUniformLocation(this.particleProg, 'uColorB'),
      colorC: gl.getUniformLocation(this.particleProg, 'uColorC'),
    };
  }

  _pollParallelPrograms(gl) {
    const pending = this._pendingPrograms;
    const ext = this._parallelExt;
    if (!pending || !ext) return;
    const statusParam = ext.COMPLETION_STATUS_KHR;

    if (pending.nebula && gl.getProgramParameter(pending.nebula.prog, statusParam)) {
      const entry = pending.nebula;
      pending.nebula = null;
      try {
        this.nebulaProg = finalizeProgramAsync(gl, entry, 'nebula');
        this._bindNebulaUniforms(gl);
        this.nebulaReady = true;
      } catch (err) {
        console.warn('[Aether Pulse] Nebula shader async link failed:', err?.message || err);
      }
    }

    if (pending.trail && gl.getProgramParameter(pending.trail.prog, statusParam)) {
      const entry = pending.trail;
      pending.trail = null;
      try {
        this.trailProg = finalizeProgramAsync(gl, entry, 'trail');
        this._bindTrailUniforms(gl);
        this.trailProgReady = true;
      } catch (err) {
        console.warn('[Aether Pulse] Trail shader async link failed:', err?.message || err);
      }
    }

    if (pending.particle && gl.getProgramParameter(pending.particle.prog, statusParam)) {
      const entry = pending.particle;
      pending.particle = null;
      try {
        this.particleProg = finalizeProgramAsync(gl, entry, 'particle');
        this._bindParticleUniforms(gl);
        this.particleProgReady = true;
        this._bootRampStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (this.morphTargetData && this.morphTargetBuf) {
          gl.bindBuffer(gl.ARRAY_BUFFER, this.morphTargetBuf);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.morphTargetData);
        }
        if (this._coverCloudDirty && this._pendingCoverImg && (this.toPreset === 8 || this.fromPreset === 8)) {
          this.updateCoverPointCloud(this._pendingCoverImg, this._pendingCoverPalette);
        } else if (this.cloudPosData && this.cloudColData && this.cloudPosBuf && this.cloudColBuf) {
          gl.bindBuffer(gl.ARRAY_BUFFER, this.cloudPosBuf);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.cloudPosData);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.cloudColBuf);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.cloudColData);
        }
        this._onReady?.({
          rendererName: this.rendererName,
          isSoftwareRenderer: this.isSoftwareRenderer,
        });
      } catch (err) {
        console.warn('[Aether Pulse] Particle shader async link failed:', err?.message || err);
      }
    }

    if (!pending.nebula && !pending.trail && !pending.particle) {
      this._pendingPrograms = null;
    }
  }

  initGL({ deferTrailsMs = 450, rampDurationMs = 700 } = {}) {
    if (this.initialized && this.gl && !this.gl.isContextLost()) return;
    try {
      const gl = this.canvas?.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        powerPreference: this.mobileFastNebula ? 'default' : 'high-performance',
        premultipliedAlpha: false,
      });
      if (!gl) return;
      this.gl = gl;

      try {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        this.rendererName = String(
          dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || ''
        );
      } catch {
        this.rendererName = '';
      }
      this.isSoftwareRenderer = /swiftshader|microsoft basic render|llvmpipe|softpipe|warp|software/i.test(this.rendererName);
      if (this.isSoftwareRenderer) {
        this.fluidTrailsEnabled = false;
        this.mobileFastNebula = true;
        this.maxDpr = Math.min(this.maxDpr || 1, 1.0);
      }
      this._onGpuInfo?.({
        rendererName: this.rendererName,
        isSoftwareRenderer: this.isSoftwareRenderer,
      });

      this._parallelExt = gl.getExtension('KHR_parallel_shader_compile');
      const useAsyncCompile = Boolean(this._parallelExt && this._parallelExt.COMPLETION_STATUS_KHR);
      this.nebulaReady = false;
      this.particleProgReady = false;
      this.trailProgReady = false;

      if (useAsyncCompile) {
        // Kick off nebula first so aurora background paints almost immediately while particle uber-shader links off-thread
        this._pendingPrograms = {
          nebula: startProgramAsync(gl, NEBULA_VERT, NEBULA_FRAG),
          particle: startProgramAsync(gl, PARTICLE_VERT, PARTICLE_FRAG),
          trail: this.isSoftwareRenderer ? null : startProgramAsync(gl, NEBULA_VERT, TRAIL_DECAY_FRAG),
        };
        this.bootRampProgress = 0.0;
        this.startupFade = 0.0;
        this._bootRampDurationMs = Math.max(0, Number(rampDurationMs) || 700);
        this._trailsDelayUntil = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + Math.max(0, Number(deferTrailsMs) || 0);
      } else {
        this.nebulaProg = createProgram(gl, NEBULA_VERT, NEBULA_FRAG);
        this.particleProg = createProgram(gl, PARTICLE_VERT, PARTICLE_FRAG);
        this.trailProg = createProgram(gl, NEBULA_VERT, TRAIL_DECAY_FRAG);
        this._bindNebulaUniforms(gl);
        this._bindParticleUniforms(gl);
        this._bindTrailUniforms(gl);
        this.nebulaReady = true;
        this.particleProgReady = true;
        this.trailProgReady = true;
        this.bootRampProgress = 1.0;
        this.startupFade = 1.0;
        this._trailsDelayUntil = 0;
        this._pendingPrograms = null;
      }

      this.nebulaVao = gl.createVertexArray();

    const seeds = new Float32Array(this.maxParticles * 4);
    const extras = new Float32Array(this.maxParticles * 2);
    for (let i = 0; i < this.maxParticles; i++) {
      seeds[i * 4 + 0] = Math.random();
      seeds[i * 4 + 1] = Math.random() * Math.PI * 2;
      seeds[i * 4 + 2] = Math.random();
      seeds[i * 4 + 3] = Math.random();
      extras[i * 2 + 0] = Math.pow(Math.random(), 1.35);
      extras[i * 2 + 1] = Math.random();
    }

    this.particleVao = gl.createVertexArray();
    gl.bindVertexArray(this.particleVao);

    this.seedBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.seedBuf);
    gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);

    this.extraBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.extraBuf);
    gl.bufferData(gl.ARRAY_BUFFER, extras, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);

    // Allocate dynamic morph/cloud GPU buffers without CPU zero-array allocation or 5MB upfront upload
    const vec4Bytes = this.maxParticles * 16;
    this.morphTargetBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.morphTargetBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.morphTargetData || vec4Bytes, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0);

    this.cloudPosBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cloudPosBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.cloudPosData || vec4Bytes, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0);

    this.cloudColBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cloudColBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.cloudColData || vec4Bytes, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 0, 0);

    gl.bindVertexArray(null);

    // 64x32 R8 scrolling spectrogram texture for Acoustic Wave Terrain (preset 9)
    this.terrainTex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.terrainTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.R8,
      this.terrainHistory.cols,
      this.terrainHistory.rows,
      0,
      gl.RED,
      gl.UNSIGNED_BYTE,
      this.terrainHistory.data
    );

    this.burstFlat = new Float32Array(24);
    this.initialized = true;
    this.ready = true;
    this.setDensity(this.density);
    this.resize();
    if (!useAsyncCompile) {
      this._onReady?.({
        rendererName: this.rendererName,
        isSoftwareRenderer: this.isSoftwareRenderer,
      });
    }
    } catch (err) {
      this.ready = false;
      this.initialized = false;
      console.warn('[Aether Pulse] WebGL2 init degraded gracefully:', err?.message || err);
    }
  }

  resize() {
    if (!this.ready || this.contextLost || !this.gl || this.gl.isContextLost()) return;
    const dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr || 2);
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
    this._ensureTrailBuffers(w, h);
    this.refreshLyricSafeZone();
  }

  refreshLyricSafeZone() {
    if (typeof window === 'undefined') return this.lyricSafeZone;
    const vw = Math.max(1, window.innerWidth || 1440);
    const vh = Math.max(1, window.innerHeight || 900);
    const isFullscreen =
      typeof document !== 'undefined' &&
      Boolean(
        document.fullscreenElement ||
          document.body?.classList?.contains('zen-mode') ||
          document.body?.classList?.contains('landscape-immersive')
      );
    this.lyricClarityProfile = resolveLyricClarityProfile({
      viewportWidth: vw,
      isFullscreen,
      isMobile: vw <= 768,
    });
    const el = typeof document !== 'undefined' ? document.getElementById('lyricsStage') : null;
    if (el && typeof el.getBoundingClientRect === 'function') {
      const r = el.getBoundingClientRect();
      if (r.width > 12 && r.height > 12) {
        const minX = Math.max(-1, Math.min(1, (r.left / vw) * 2 - 1));
        const maxX = Math.max(-1, Math.min(1, (r.right / vw) * 2 - 1));
        const maxY = Math.max(-1, Math.min(1, 1 - (r.top / vh) * 2));
        const minY = Math.max(-1, Math.min(1, 1 - (r.bottom / vh) * 2));
        this.lyricSafeZone = [minX, minY, maxX, maxY];
      }
    }
    return this.lyricSafeZone;
  }

  getLyricSculptMetrics() {
    return {
      density: this.density,
      activeParticles: this.activeParticles,
      maxParticles: this.maxParticles,
      sculptEnabled: this.lyricSculptEnabled,
      sculptActiveCount: this.lastSculptActiveCount,
      profile: { ...this.lyricClarityProfile },
      safeZoneNdc: [...this.lyricSafeZone],
      layout: this.lastSculptLayout ? { ...this.lastSculptLayout } : null,
    };
  }

  _releaseTrailBuffers() {
    const gl = this.gl;
    if (gl && !gl.isContextLost()) {
      for (let i = 0; i < 2; i++) {
        if (this.trailTexs[i]) gl.deleteTexture(this.trailTexs[i]);
        if (this.trailFbos[i]) gl.deleteFramebuffer(this.trailFbos[i]);
      }
    }
    this.trailTexs = [null, null];
    this.trailFbos = [null, null];
    this.trailWidth = 0;
    this.trailHeight = 0;
    this.trailReady = false;
  }

  setFluidTrailsEnabled(flag) {
    this.fluidTrailsEnabled = Boolean(flag);
    if (this.fluidTrailsEnabled && this.ready && this.canvas) {
      this._ensureTrailBuffers(this.canvas.width, this.canvas.height);
    } else if (!this.fluidTrailsEnabled) {
      // Immediately reclaim full-screen Ping-Pong RGBA8 FBO VRAM (up to 32MB on 4K/Retina)
      this._releaseTrailBuffers();
    }
  }

  dispose() {
    this._releaseTrailBuffers();
    const gl = this.gl;
    if (gl && !gl.isContextLost()) {
      for (const tex of [this.terrainTex]) {
        if (tex) gl.deleteTexture(tex);
      }
      for (const buf of [this.seedBuf, this.extraBuf, this.morphTargetBuf, this.cloudPosBuf, this.cloudColBuf]) {
        if (buf) gl.deleteBuffer(buf);
      }
      for (const vao of [this.nebulaVao, this.particleVao]) {
        if (vao) gl.deleteVertexArray(vao);
      }
      for (const prog of [this.nebulaProg, this.particleProg, this.trailProg]) {
        if (prog) gl.deleteProgram(prog);
      }
      if (this._pendingPrograms) {
        for (const entry of Object.values(this._pendingPrograms)) {
          if (entry?.vs) gl.deleteShader(entry.vs);
          if (entry?.fs) gl.deleteShader(entry.fs);
          if (entry?.prog) gl.deleteProgram(entry.prog);
        }
      }
    }
    this._pendingPrograms = null;
    this.terrainTex = null;
    this.seedBuf = null;
    this.extraBuf = null;
    this.morphTargetBuf = null;
    this.cloudPosBuf = null;
    this.cloudColBuf = null;
    this.nebulaVao = null;
    this.particleVao = null;
    this.nebulaProg = null;
    this.particleProg = null;
    this.trailProg = null;
    this.nebulaReady = false;
    this.particleProgReady = false;
    this.trailProgReady = false;
    this.initialized = false;
    this.ready = false;
  }

  _ensureTrailBuffers(w, h) {
    if (!this.gl || !this.fluidTrailsEnabled || !this.trailProgReady || w <= 0 || h <= 0) return;
    if (this._trailsDelayUntil > 0 && (typeof performance !== 'undefined' ? performance.now() : Date.now()) < this._trailsDelayUntil) {
      return;
    }
    if (this.trailReady && this.trailWidth === w && this.trailHeight === h) return;
    const gl = this.gl;
    try {
      for (let i = 0; i < 2; i++) {
        if (this.trailTexs[i]) gl.deleteTexture(this.trailTexs[i]);
        if (this.trailFbos[i]) gl.deleteFramebuffer(this.trailFbos[i]);
        const tex = gl.createTexture();
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

        const fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          this.trailReady = false;
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          return;
        }
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        this.trailTexs[i] = tex;
        this.trailFbos[i] = fbo;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this.trailWidth = w;
      this.trailHeight = h;
      this.trailReady = true;
    } catch {
      this.trailReady = false;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
  }

  setPreset(presetIdOrIndex) {
    const idx =
      typeof presetIdOrIndex === 'number'
        ? presetIdOrIndex
        : Math.max(0, PARTICLE_PRESETS.findIndex((p) => p.id === presetIdOrIndex));
    if (idx === this.toPreset) return;
    this.fromPreset = this.morphProgress >= 0.99 ? this.toPreset : this.fromPreset;
    this.toPreset = idx;
    this.morphProgress = 0.0;
    // Mark terrain texture dirty so switching into Acoustic Terrain (preset 9) uploads immediately on next frame
    if (idx === 9) {
      this._terrainTexDirty = true;
    }
    // Lazily sample album cover point cloud only when user switches to covercloud (preset 8)
    if (idx === 8 && this._coverCloudDirty && this._pendingCoverImg) {
      this.updateCoverPointCloud(this._pendingCoverImg, this._pendingCoverPalette);
    }
  }

  setDensity(scale) {
    this.density = Math.max(0.2, Math.min(1.2, Number(scale) || 0.65));
    const cap = this.particleCap || this.maxParticles;
    this.activeParticles = Math.min(cap, Math.floor(this.maxParticles * Math.min(1.0, this.density)));
  }

  setPerformanceProfile({ maxDpr, mobileFastNebula, particleCap } = {}) {
    if (Number.isFinite(maxDpr) && maxDpr > 0) {
      this.maxDpr = maxDpr;
    }
    if (typeof mobileFastNebula === 'boolean') {
      this.mobileFastNebula = mobileFastNebula;
    }
    if (Number.isFinite(particleCap) && particleCap > 0) {
      this.particleCap = Math.min(this.maxParticles, Math.floor(particleCap));
    } else {
      this.particleCap = this.maxParticles;
    }
    this.setDensity(this.density);
    this.resize();
  }

  setPalette(a, b, c) {
    this.targetPalette = { a: [...a], b: [...b], c: [...c] };
  }

  setCameraMode(modeId) {
    return this.cameraRig.setMode(modeId);
  }

  setPrismBloomEnabled(flag) {
    this.prismBloomEnabled = Boolean(flag);
  }

  setPointer(normX, normY, active = true) {
    this.mouse.tx = normX;
    this.mouse.ty = 1.0 - normY;
    if (active) this.mouse.active = 1.0;
    this.pointerField.move(normX, normY, performance.now());
  }

  beginPointerCharge(normX, normY) {
    this.pointerField.beginCharge(normX, normY, performance.now());
  }

  releasePointerCharge() {
    const res = this.pointerField.releaseCharge();
    this.triggerBurst(res.ndcX, res.ndcY, res.burstPower);
    return res;
  }

  triggerBurst(ndcX = 0, ndcY = 0, intensity = 1.0) {
    this.bursts[this.burstCursor] = { x: ndcX, y: ndcY, age: 0.0, intensity };
    this.burstCursor = (this.burstCursor + 1) % this.bursts.length;
  }

  setLyricSculptEnabled(flag) {
    this.lyricSculptEnabled = Boolean(flag);
    if (!this.lyricSculptEnabled) {
      this.sculptTargetStrength = 0;
      this.sculptTargetDisperse = 0;
    }
  }

  updateLyricSculpt(text, lineProgress = 0.5) {
    if (!this.lyricSculptEnabled) {
      this.sculptTargetStrength = 0;
      this.sculptTargetDisperse = 0;
      return;
    }
    const clean = String(text || '').trim();
    if (!clean) {
      this.sculptTargetStrength = 0;
      this.sculptTargetDisperse = 0;
      return;
    }
    this.refreshLyricSafeZone();
    const prof = this.lyricClarityProfile || resolveLyricClarityProfile();
    if (clean !== this.sculptTextKey || prof.tier !== this.sculptTierKey) {
      this.sculptTextKey = clean;
      this.sculptTierKey = prof.tier;
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
      const isFullscreen =
        typeof document !== 'undefined' &&
        Boolean(
          document.fullscreenElement ||
            document.body?.classList?.contains('zen-mode') ||
            document.body?.classList?.contains('landscape-immersive')
        );
      const sampled = sampleLyricTextToBuffer(clean, this.maxParticles, {
        viewportWidth: vw,
        isFullscreen,
        isMobile: vw <= 768,
        sculptRatio: prof.sculptRatio,
        maxSculptParticles: prof.maxSculptParticles,
        scaleX: 2.35,
        yOffset: 0.42,
      });
      this.morphTargetData = sampled.buffer;
      this.lastSculptActiveCount = sampled.activeCount;
      this.lastSculptLayout = sampled.layout || null;
      this.sculptHasData = sampled.activeCount > 0;
      if (this.ready && this.gl && !this.gl.isContextLost() && this.morphTargetBuf) {
        this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.morphTargetBuf);
        this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, this.morphTargetData);
      }
      // Restart smooth gather transition on each new lyric line
      this.sculptStrength = Math.min(this.sculptStrength, 0.15);
      this.sculptDisperse = 0;
    }
    if (!this.sculptHasData) {
      this.sculptTargetStrength = 0;
      this.sculptTargetDisperse = 0;
      return;
    }
    const env = computeLyricMorphPhase(lineProgress);
    this.sculptTargetStrength = env.strength;
    this.sculptTargetDisperse = env.disperse;
  }

  queueCoverPointCloud(imgOrCanvas, fallbackPalette = null) {
    this._pendingCoverImg = imgOrCanvas || null;
    this._pendingCoverPalette = fallbackPalette || null;
    this._coverCloudDirty = Boolean(imgOrCanvas);
    if (
      imgOrCanvas &&
      this.particleProgReady &&
      (this.toPreset === 8 || this.fromPreset === 8)
    ) {
      return this.updateCoverPointCloud(imgOrCanvas, fallbackPalette);
    }
    return 0;
  }

  updateCoverPointCloud(imgOrCanvas, fallbackPalette = null) {
    const res = sampleImageElementToPointCloud(imgOrCanvas, this.maxParticles, {
      gridSize: 96,
      cloudRatio: 0.74,
      scale: 1.66,
      reliefDepth: 0.85,
      fallbackPalette,
    });
    this.cloudPosData = res.positions;
    this.cloudColData = res.colors;
    this._coverCloudDirty = false;
    if (this.ready && this.gl && !this.gl.isContextLost()) {
      if (this.cloudPosBuf) {
        this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.cloudPosBuf);
        this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, this.cloudPosData);
      }
      if (this.cloudColBuf) {
        this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.cloudColBuf);
        this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, this.cloudColData);
      }
    }
    return res.activeCount;
  }

  _drawParticlesPass(gl, bass, mid, treble, energy, pf, gw, cam) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.particleProg);
    gl.bindVertexArray(this.particleVao);

    gl.uniform2f(this.uParticle.res, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.uParticle.time, this.time);
    gl.uniform1f(this.uParticle.bass, bass);
    gl.uniform1f(this.uParticle.mid, mid);
    gl.uniform1f(this.uParticle.treble, treble);
    gl.uniform1f(this.uParticle.beat, this.smoothBeat);
    gl.uniform1f(this.uParticle.snare, this.smoothSnare);
    gl.uniform1f(this.uParticle.energy, energy);
    gl.uniform1f(this.uParticle.fromPreset, this.fromPreset);
    gl.uniform1f(this.uParticle.toPreset, this.toPreset);
    gl.uniform1f(this.uParticle.morph, this.morphProgress);
    gl.uniform2f(this.uParticle.mouse, pf.x, pf.y);
    gl.uniform2f(this.uParticle.mouseVel, pf.vx, pf.vy);
    gl.uniform1f(this.uParticle.mouseActive, pf.active);
    gl.uniform1f(this.uParticle.mouseDwell, pf.dwell);
    gl.uniform1f(this.uParticle.mouseCharge, pf.charge);
    gl.uniform1f(this.uParticle.densityScale, 0.80 + this.density * 0.24);
    gl.uniform1f(this.uParticle.sculptStrength, this.sculptStrength);
    gl.uniform1f(this.uParticle.sculptDisperse, this.sculptDisperse);
    const prof = this.lyricClarityProfile || LYRIC_CLARITY_DEFAULTS.desktop;
    const sz = this.lyricSafeZone || [-0.10, -0.45, 0.92, 0.55];
    if (this.uParticle.lyricSafeZone) gl.uniform4f(this.uParticle.lyricSafeZone, sz[0], sz[1], sz[2], sz[3]);
    if (this.uParticle.bgLyricDim) gl.uniform1f(this.uParticle.bgLyricDim, prof.bgDimFactor);
    if (this.uParticle.sculptPointMax) gl.uniform1f(this.uParticle.sculptPointMax, prof.maxPointPx);
    if (this.uParticle.sculptCoreAlpha) gl.uniform1f(this.uParticle.sculptCoreAlpha, prof.coreAlpha);
    if (this.uParticle.sculptEdgeAlpha) gl.uniform1f(this.uParticle.sculptEdgeAlpha, prof.edgeAlpha);
    if (this.uParticle.startupFade) gl.uniform1f(this.uParticle.startupFade, this.startupFade);
    gl.uniform1f(this.uParticle.gravityPull, gw.pull);
    gl.uniform1f(this.uParticle.gravityRecoil, gw.recoil);
    gl.uniform1f(this.uParticle.gravitySwirl, gw.swirlBoost);
    if (this.uParticle.camRig) gl.uniform3f(this.uParticle.camRig, cam.yaw, cam.pitch, cam.zoomOffset);
    if (this.uParticle.terrainTex) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.terrainTex);
      gl.uniform1i(this.uParticle.terrainTex, 0);
    }
    gl.uniform1fv(this.uParticle.spectrum, this.spectrum64);
    gl.uniform4fv(this.uParticle.bursts, this.burstFlat);
    gl.uniform3fv(this.uParticle.colorA, this.palette.a);
    gl.uniform3fv(this.uParticle.colorB, this.palette.b);
    gl.uniform3fv(this.uParticle.colorC, this.palette.c);

    const drawCount = this.bootRampProgress < 1.0
      ? Math.max(1, Math.floor(this.activeParticles * (0.25 + 0.75 * this.bootRampProgress)))
      : this.activeParticles;
    gl.drawArrays(gl.POINTS, 0, drawCount);
    gl.bindVertexArray(null);
  }

  _drawNebulaPass(gl, bass, mid, treble) {
    gl.disable(gl.BLEND);
    gl.useProgram(this.nebulaProg);
    gl.bindVertexArray(this.nebulaVao);
    gl.uniform2f(this.uNebula.res, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.uNebula.time, this.time);
    gl.uniform1f(this.uNebula.bass, bass);
    gl.uniform1f(this.uNebula.mid, mid);
    gl.uniform1f(this.uNebula.treble, treble);
    gl.uniform1f(this.uNebula.beat, this.smoothBeat);
    gl.uniform2f(this.uNebula.mouse, this.mouse.x, this.mouse.y);
    gl.uniform3fv(this.uNebula.colorA, this.palette.a);
    gl.uniform3fv(this.uNebula.colorB, this.palette.b);
    gl.uniform3fv(this.uNebula.colorC, this.palette.c);
    if (this.uNebula.mobileMode) {
      gl.uniform1f(this.uNebula.mobileMode, this.mobileFastNebula ? 1.0 : 0.0);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  render(dt, audio) {
    if (!this.ready || this.contextLost || !this.gl || this.gl.isContextLost()) return;
    const gl = this.gl;
    if (this._pendingPrograms) {
      this._pollParallelPrograms(gl);
    }
    if (this.particleProgReady && this.bootRampProgress < 1.0) {
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const elapsed = Math.max(0, nowMs - this._bootRampStart);
      const t = this._bootRampDurationMs > 0 ? Math.min(1.0, elapsed / this._bootRampDurationMs) : 1.0;
      this.bootRampProgress = t;
      this.startupFade = t * (2 - t);
    }
    if (!this.nebulaReady && !this.particleProgReady) return;
    if (
      this.fluidTrailsEnabled &&
      this.trailProgReady &&
      !this.trailReady &&
      this.canvas &&
      (this._trailsDelayUntil <= 0 || (typeof performance !== 'undefined' ? performance.now() : Date.now()) >= this._trailsDelayUntil)
    ) {
      this._ensureTrailBuffers(this.canvas.width, this.canvas.height);
    }
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.time += safeDt * (0.95 + (audio?.energy || 0) * 0.35);

    if (this.morphProgress < 1.0) {
      this.morphProgress = Math.min(1.0, this.morphProgress + safeDt * 0.72);
    }

    const pf = this.pointerField.step(safeDt, performance.now());
    this.mouse.x = pf.x;
    this.mouse.y = pf.y;
    this.mouse.active = pf.active;

    const lerp = Math.min(1, safeDt * 1.8);
    for (const key of ['a', 'b', 'c']) {
      for (let i = 0; i < 3; i++) {
        this.palette[key][i] += (this.targetPalette[key][i] - this.palette[key][i]) * lerp;
      }
    }

    // Silky fluid wave envelope (smooth rise & gentle hydrodynamic decay — NO harsh blink!)
    const targetBeat = audio?.beatPulse || 0;
    const targetSnare = audio?.snarePulse || 0;
    this.smoothBeat += (targetBeat - this.smoothBeat) * Math.min(1, safeDt * (targetBeat > this.smoothBeat ? 11.0 : 4.2));
    this.smoothSnare += (targetSnare - this.smoothSnare) * Math.min(1, safeDt * (targetSnare > this.smoothSnare ? 9.0 : 3.8));

    for (let i = 0; i < 6; i++) {
      const b = this.bursts[i];
      if (b.age >= 0) {
        b.age += safeDt * 0.78;
        if (b.age > 1.0) b.age = -1;
      }
      this.burstFlat[i * 4 + 0] = b.x;
      this.burstFlat[i * 4 + 1] = b.y;
      this.burstFlat[i * 4 + 2] = b.age;
      this.burstFlat[i * 4 + 3] = b.intensity;
    }

    if (audio?.bins64) {
      for (let i = 0; i < 64; i++) {
        this.spectrum64[i] += (audio.bins64[i] - this.spectrum64[i]) * 0.22;
      }
    } else {
      for (let i = 0; i < 64; i++) this.spectrum64[i] *= 0.94;
    }

    const bass = audio?.bass || 0;
    const mid = audio?.mid || 0;
    const treble = audio?.treble || 0;
    const energy = audio?.energy || 0;
    const gw = this.gravityWell.step(safeDt, {
      bass,
      beat: Boolean(audio?.beat),
      beatPulse: this.smoothBeat,
      energy,
    });
    const cam = this.cameraRig.step(safeDt, {
      beat: Boolean(audio?.beat),
      beatPulse: this.smoothBeat,
      bass,
      energy,
      mouseX: pf.x,
      mouseY: pf.y,
      mouseActive: pf.active,
    });

    const useTrails = Boolean(this.fluidTrailsEnabled && this.trailReady && this.trailProg && this.trailProgReady && this.nebulaReady && this.particleProgReady);

    // Update 64x32 rolling acoustic wave terrain spectrogram at ~28Hz; only upload to GPU when Acoustic Terrain (preset 9) is visible!
    const terrainActive = this.toPreset === 9 || (this.fromPreset === 9 && this.morphProgress < 0.99);
    this.terrainPushAccum += safeDt;
    if (this.terrainPushAccum >= 0.036) {
      this.terrainPushAccum = 0;
      this.terrainHistory.pushSpectrum(this.spectrum64, { beatBoost: this.smoothBeat, mirror: true });
      this._terrainTexDirty = true;
    }
    if (terrainActive && this._terrainTexDirty && this.terrainTex) {
      this._terrainTexDirty = false;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.terrainTex);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        this.terrainHistory.cols,
        this.terrainHistory.rows,
        gl.RED,
        gl.UNSIGNED_BYTE,
        this.terrainHistory.data
      );
    }

    // Smooth lyric sculpting gather/disperse transitions
    const sLerp = Math.min(1, safeDt * 6.5);
    this.sculptStrength += (this.sculptTargetStrength - this.sculptStrength) * sLerp;
    this.sculptDisperse += (this.sculptTargetDisperse - this.sculptDisperse) * sLerp;

    if (useTrails) {
      const readIdx = this.trailIdx;
      const writeIdx = 1 - readIdx;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.trailFbos[writeIdx]);
      gl.viewport(0, 0, this.trailWidth, this.trailHeight);
      gl.disable(gl.BLEND);
      gl.useProgram(this.trailProg);
      gl.bindVertexArray(this.nebulaVao);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.trailTexs[readIdx]);
      gl.uniform1i(this.uTrail.tex, 1);
      gl.uniform1f(this.uTrail.decay, this.trailDecay);
      if (this.uTrail.prismShift) gl.uniform1f(this.uTrail.prismShift, 0.0);
      if (this.uTrail.bloomLift) gl.uniform1f(this.uTrail.bloomLift, 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this._drawParticlesPass(gl, bass, mid, treble, energy, pf, gw, cam);

      const postFx = computePrismPostFxParams({
        beatPulse: this.smoothBeat,
        snarePulse: this.smoothSnare,
        energy,
        enabled: this.prismBloomEnabled,
      });

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      this._drawNebulaPass(gl, bass, mid, treble);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(this.trailProg);
      gl.bindVertexArray(this.nebulaVao);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.trailTexs[writeIdx]);
      gl.uniform1i(this.uTrail.tex, 1);
      gl.uniform1f(this.uTrail.decay, 1.0);
      if (this.uTrail.prismShift) gl.uniform1f(this.uTrail.prismShift, postFx.chromaticShift);
      if (this.uTrail.bloomLift) gl.uniform1f(this.uTrail.bloomLift, postFx.bloomLift);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
      this.trailIdx = writeIdx;
    } else {
      if (this.nebulaReady) this._drawNebulaPass(gl, bass, mid, treble);
      if (this.particleProgReady) this._drawParticlesPass(gl, bass, mid, treble, energy, pf, gw, cam);
    }
  }
}
