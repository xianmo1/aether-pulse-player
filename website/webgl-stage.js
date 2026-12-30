// Aether Pulse Website 2.0 — 89,000+ Real WebGL2 GPU Particle Universe Engine
// Features:
// 1. 89,000 GPU particles on desktop (24K on mobile) with automatic smooth Canvas2D fallback
// 2. 5 Scroll-Cruised Selling-Point Formations:
//    0 = Nebula Stage (Hero), 1 = Liquid Glass Prism, 2 = 3D Floating Lyric Ribbons,
//    3 = Luminous Offline Cache Vault Cube, 4 = Supernova Starlight Portal
// 3. Mouse & Touch Gravity Physics: Swirl Vortex on move, Luminous Orbit Ring on dwell,
//    Supernova Burst on click, Glowing Finger Trail on touch
// 4. Dynamic Cover World Palette Morphing (instant smooth RGB interpolation across nebula + particles)
// 5. Day/Night & Four-Seasons / Holiday Atmosphere (Dawn Mist Blue, Afternoon Gold, Dusk Rose,
//    Deep Space Violet, Christmas/Winter Snow, Spring Festival Red-Gold, Sakura Spring, Summer Aurora, Autumn Amber)

import {
  resolveParticleBudget,
  resolveHeroParticleProfile,
  MobileFpsGovernor,
} from './mobile-stage-utils.js?v=2.10.0';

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

uniform vec2 uRes;
uniform float uTime;
uniform float uBass;
uniform float uMid;
uniform float uTreble;
uniform float uBeat;
uniform vec2 uMouse;
uniform float uDwell;
uniform vec2 uGyro;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;
uniform vec3 uSkyTint;
uniform float uMobile;
uniform float uDimScale;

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
  int oct = uMobile > 0.5 ? 3 : 4;
  for (int i = 0; i < 4; i++) {
    if (i >= oct) break;
    v += a * noise(p);
    p = rot * p * 1.95 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 aspect = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
  vec2 uv = (vUv - 0.5) * aspect + uGyro * vec2(0.18, -0.14);
  vec2 mouse = (uMouse - 0.5) * aspect;

  float t = uTime * 0.085;
  vec2 q = vec2(
    fbm(uv * 1.15 + vec2(t, -t * 0.45)),
    fbm(uv * 1.15 + vec2(-t * 0.52, t * 0.68) + 4.3)
  );
  vec2 r = vec2(
    fbm(uv * 1.65 + 1.85 * q + vec2(t * 0.36, uMid * 0.25)),
    fbm(uv * 1.65 + 1.85 * q - vec2(uBass * 0.25, t * 0.30))
  );
  float f = fbm(uv * 1.45 + 1.55 * r);

  // Base sky tinted gently by time-of-day / season
  vec3 col = uSkyTint;
  col = mix(col, uColorA * 0.28, smoothstep(0.24, 0.86, f));
  col = mix(col, uColorB * 0.34, smoothstep(0.32, 0.90, length(q)));
  col += uColorC * pow(clamp(r.x * r.y * 1.45, 0.0, 1.0), 2.3) * (0.20 + uTreble * 0.30);

  // Smooth core glow reacting to beat
  float distC = length(uv);
  col += mix(uColorA, uColorC, 0.5) * exp(-distC * (2.6 - uBass * 0.6)) * (0.14 + uBass * 0.24 + uBeat * 0.22);

  // Interactive cursor gravity aura + hover orbit ring halo
  float distM = length(uv - mouse);
  col += mix(uColorA, vec3(1.0), 0.35) * exp(-distM * 4.2) * (0.14 + uDwell * 0.16);
  float orbitRing = exp(-pow((distM - 0.14) * 32.0, 2.0)) * uDwell * 0.32;
  col += uColorA * orbitRing;

  float vig = smoothstep(1.48, 0.22, distC);
  col *= (0.44 + 0.56 * vig) * uDimScale;
  fragColor = vec4(col, 1.0);
}
`;

const PARTICLE_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec4 aSeed;   // r0, ang, elev, layer
layout(location = 1) in vec2 aExtra;  // sizeSeed, phase
layout(location = 2) in vec4 aMorphTarget; // xyz = Chinese lyric contour, w = active flag
layout(location = 3) in vec4 aCloudPos;    // xyz = 3D RGB cover point cloud, w = active flag
layout(location = 4) in vec4 aCloudColor;  // rgb = cover pixel color, a = luma

uniform vec2 uRes;
uniform float uTime;
uniform float uBass;
uniform float uMid;
uniform float uTreble;
uniform float uBeat;
uniform float uEnergy;
uniform float uFormA;
uniform float uFormB;
uniform float uMorph;
uniform vec2 uMouse;      // normalized 0..1 (gl y-up)
uniform vec2 uMouseVel;   // cursor velocity for vortex swirl
uniform float uMouseOn;
uniform float uDwell;     // 0..1 hover dwell -> orbit ring
uniform float uCharge;    // 0..1 hold-to-charge singularity collapse
uniform vec2 uGyro;       // -1..1 gyroscope gravity tilt flow
uniform float uSeason;    // 0 none, 1 snow, 2 lantern, 3 sakura
uniform float uSculptStrength;
uniform float uSculptDisperse;
uniform float uGravityPull;
uniform float uGravityRecoil;
uniform sampler2D uTerrainTex;
uniform vec4 uBursts[6];  // ndcX, ndcY, age, strength
uniform float uSpectrum[32];
uniform float uDensityAlpha;
uniform float uPointScale;

out float vColorMix;
out float vAlpha;
out float vDepth;
out float vSpark;
out float vBokeh;
out vec3 vCloudColor;
out float vCloudMix;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

mat2 rot2(float a) {
  float s = sin(a), c = cos(a);
  return mat2(c, -s, s, c);
}

vec3 formationPos(int f, vec4 seed, vec2 extra, float t, float specVal) {
  float r0 = seed.x;
  float ang = seed.y;
  float elev = seed.z;
  float layer = seed.w;
  float phase = extra.y;

  // 0: HERO NEBULA STAGE — Sweeping orbital starlight halo + luminous core
  if (f == 0) {
    if (layer < 0.55) {
      float theta = ang + t * (0.18 + 0.10 * r0);
      float phi = acos(clamp(elev * 2.0 - 1.0, -1.0, 1.0));
      float wave = 1.0 + 0.20 * sin(phi * 4.0 + t * 1.1) * cos(theta * 3.0 - t * 0.7) + specVal * 0.42 + uBass * 0.24;
      float rad = (0.70 + 0.56 * pow(r0, 0.75)) * wave;
      return vec3(rad * sin(phi) * cos(theta), rad * cos(phi) * 0.85, rad * sin(phi) * sin(theta));
    } else if (layer < 0.88) {
      float dir = layer < 0.72 ? 1.0 : -0.85;
      float rad = 1.25 + r0 * 1.55 + specVal * 0.34 + uBass * 0.18;
      float a = ang + t * dir * (0.35 / (0.55 + rad * 0.42));
      float y = (elev - 0.5) * (0.18 + uMid * 0.18) + sin(a * 3.0 + t * 1.3) * 0.08;
      vec3 p = vec3(cos(a) * rad, y, sin(a) * rad);
      p.yz = rot2(0.32 + sin(t * 0.2) * 0.08) * p.yz;
      return p;
    } else {
      float rad = 2.2 + r0 * 2.4;
      float a = ang + t * 0.04;
      return vec3(cos(a) * rad, (elev - 0.5) * 3.4, sin(a) * rad);
    }
  }

  // 1: LIQUID GLASS PRISM — Faceted octahedral refractive crystal prism
  if (f == 1) {
    // 8 octahedral triangular faces + crisp luminous edges
    float faceIdx = floor(layer * 8.0);
    float sx = mod(faceIdx, 2.0) < 0.5 ? 1.0 : -1.0;
    float sy = mod(floor(faceIdx / 2.0), 2.0) < 0.5 ? 1.0 : -1.0;
    float sz = faceIdx < 4.0 ? 1.0 : -1.0;
    // Barycentric sample on simplex x+y+z = 1 (concentrate extra along edges for crisp crystal facet lines)
    float u = r0;
    float v = elev * (1.0 - u);
    float w = max(0.0, 1.0 - u - v);
    if (extra.x > 0.68) {
      // Snap to facet edges for gleaming glass ridge highlights
      if (u < v && u < w) u *= 0.08;
      else if (v < u && v < w) v *= 0.08;
      else w *= 0.08;
      float s = max(0.001, u + v + w);
      u /= s; v /= s; w /= s;
    }
    float prismScale = 1.55 + specVal * 0.28 + uBass * 0.22;
    vec3 p = vec3(sx * u, sy * v * 1.38, sz * w) * prismScale;
    // Add floating refractive caustic rings around prism
    if (layer > 0.84) {
      float a = ang + t * 0.42;
      float rr = 1.75 + r0 * 0.95;
      p = vec3(cos(a) * rr, sin(a * 2.0 + t) * 0.35 + (elev - 0.5) * 0.5, sin(a) * rr);
    }
    p.xz = rot2(t * 0.32) * p.xz;
    p.xy = rot2(0.24 * sin(t * 0.45)) * p.xy;
    return p;
  }

  // 2: FLOATING LYRIC RIBBONS — Particles align into glowing typographic lyric rows in 3D space
  if (f == 2) {
    float row = floor(layer * 7.0) - 3.0; // 7 glowing lyric lines stacked vertically
    float activeLine = abs(row) < 0.5 ? 1.0 : 0.0;
    float lineLen = mix(1.85, 2.55, activeLine) * (0.75 + 0.25 * sin(row * 1.9 + 1.2));
    float x = (r0 * 2.0 - 1.0) * lineLen;
    // Character glyph clustering wave along the line
    float glyphBeat = sin(x * 11.0 + row * 2.3) * 0.045;
    float wave = sin(x * 2.4 - t * (1.8 + activeLine * 1.4) + row * 0.9) * (0.06 + specVal * 0.14);
    float y = row * 0.36 + (elev - 0.5) * (0.055 + activeLine * 0.04) + glyphBeat + wave;
    float z = -abs(row) * 0.32 + cos(x * 1.6 - t * 1.2) * 0.18 + activeLine * (0.45 + uBeat * 0.22);
    vec3 p = vec3(x, y, z);
    p.xz = rot2(sin(t * 0.26) * 0.24) * p.xz;
    return p;
  }

  // 3: LUMINOUS OFFLINE VAULT CUBE — Nebula neatly folded into a glowing crystal storage cube
  if (f == 3) {
    float side = 1.28 + uBass * 0.14;
    vec3 p;
    if (layer < 0.62) {
      // 12 crisp cube edges + shimmering face grid
      float edgeId = floor(layer / 0.62 * 12.0);
      float pos = (r0 * 2.0 - 1.0) * side;
      float jitter = (elev - 0.5) * 0.045;
      float s1 = mod(edgeId, 2.0) < 0.5 ? -side : side;
      float s2 = mod(floor(edgeId / 2.0), 2.0) < 0.5 ? -side : side;
      if (edgeId < 4.0) p = vec3(pos, s1 + jitter, s2 + jitter);
      else if (edgeId < 8.0) p = vec3(s1 + jitter, pos, s2 + jitter);
      else p = vec3(s1 + jitter, s2 + jitter, pos);
    } else if (layer < 0.88) {
      // Swirling compressed nebula core sealed safely inside the vault
      float theta = ang + t * 0.65;
      float phi = acos(clamp(elev * 2.0 - 1.0, -1.0, 1.0));
      float r = (0.28 + r0 * 0.58) * (1.0 + specVal * 0.35);
      p = vec3(r * sin(phi) * cos(theta), r * cos(phi), r * sin(phi) * sin(theta));
    } else {
      // Orbiting data packets streaming into the vault
      float a = ang + t * 0.5;
      float r = 1.65 + r0 * 0.8;
      p = vec3(cos(a) * r, sin(a * 3.0 + t) * 0.4, sin(a) * r);
    }
    p.xz = rot2(t * 0.34 + 0.6) * p.xz;
    p.yz = rot2(0.42 + sin(t * 0.28) * 0.14) * p.yz;
    return p;
  }

  // 4: SUPERNOVA PORTAL — Expansive cosmic spiral welcoming download & creation
  float arms = 3.0;
  float armIdx = floor(layer * arms);
  float rad = 0.25 + pow(r0, 0.72) * 2.35 + specVal * 0.35;
  float spiral = ang * 0.22 + (armIdx / arms) * TAU + rad * 1.45 - t * 0.42;
  float y = (elev - 0.5) * (0.28 + rad * 0.18) + sin(rad * 3.0 - t * 1.6) * 0.10;
  vec3 p = vec3(cos(spiral) * rad, y, sin(spiral) * rad);
  p.yz = rot2(0.46) * p.yz;
  return p;
}

vec3 coverCloudPos(vec4 cloudPos, vec4 seed, float t, float specVal) {
  if (cloudPos.w > 0.5) {
    vec3 p = cloudPos.xyz;
    p.z += sin(t * 1.9 + p.x * 2.4 + p.y * 2.1) * 0.05 + specVal * 0.30 + uBass * 0.20;
    p.xz = rot2(sin(t * 0.35) * 0.22) * p.xz;
    return p;
  }
  float rad = 2.0 + seed.x * 1.2 + specVal * 0.28;
  float a = seed.y + t * 0.25;
  return vec3(cos(a) * rad, sin(a) * rad * 0.85, (seed.z - 0.5) * 0.8 - 0.4);
}

vec3 terrainPos(vec4 seed, vec2 extra, float t, out float outElev) {
  float u = seed.x;
  float v = seed.z;
  float h = texture(uTerrainTex, vec2(u, v)).r;
  float x = (u * 2.0 - 1.0) * 3.15;
  float z = mix(1.9, -2.55, v);
  float ridge = h * (1.75 + uBass * 0.45);
  float ripple = sin(x * 2.5 + t * 1.6) * cos(z * 1.8 - t * 1.2) * 0.05;
  if (seed.w > 0.90) {
    outElev = 0.25 + h * 0.6;
    return vec3(x * 1.15, 1.35 + extra.y * 0.35, z);
  }
  outElev = h;
  vec3 p = vec3(x, -0.85 + ridge + ripple, z);
  p.yz = rot2(0.32) * p.yz;
  return p;
}

vec3 tesseractPos(vec4 seed, float t, float specVal) {
  float layer = seed.w;
  if (layer < 0.78) {
    int edge = clamp(int(floor((layer / 0.78) * 32.0)), 0, 31);
    int axis = edge / 8;
    int bits = edge - axis * 8;
    float s0 = (bits % 2 == 1) ? 1.0 : -1.0;
    float s1 = ((bits / 2) % 2 == 1) ? 1.0 : -1.0;
    float s2 = ((bits / 4) % 2 == 1) ? 1.0 : -1.0;
    float u = seed.x * 2.0 - 1.0;
    float j = (seed.z - 0.5) * 0.045;
    vec4 p4;
    if (axis == 0) p4 = vec4(u, s0 + j, s1 + j, s2);
    else if (axis == 1) p4 = vec4(s0 + j, u, s1 + j, s2);
    else if (axis == 2) p4 = vec4(s0 + j, s1 + j, u, s2);
    else p4 = vec4(s0 + j, s1 + j, s2, u);
    p4.xw = rot2(t * 0.45 + uBass * 0.30) * p4.xw;
    p4.yz = rot2(t * 0.28 + uMid * 0.20) * p4.yz;
    p4.xz = rot2(t * 0.20) * p4.xz;
    float proj = 2.35 / max(0.55, 3.1 - p4.w);
    return p4.xyz * proj * (1.0 + specVal * 0.16);
  }
  float a = seed.y + t * 0.8;
  float r = 0.32 + seed.x * 0.52 + specVal * 0.2;
  return vec3(cos(a) * r, (seed.z - 0.5) * 0.8, sin(a) * r);
}

vec3 jellyfishPos(vec4 seed, float t, float specVal) {
  float layer = seed.w;
  float swimY = sin(t * 1.9) * 0.16;
  if (layer < 0.52) {
    float u = seed.x;
    float phi = u * PI * 0.54;
    float pulse = sin(t * 1.9 - u * 1.8) * (0.12 + uBass * 0.18 + uBeat * 0.10);
    float rib = 1.0 + sin(seed.y * 12.0) * 0.055 * u;
    float rad = sin(phi) * (1.28 + pulse) * rib;
    float y = cos(phi) * 0.92 + 0.42 + swimY + (seed.z - 0.5) * 0.05;
    vec3 p = vec3(cos(seed.y) * rad, y, sin(seed.y) * rad);
    p.xz = rot2(t * 0.18) * p.xz;
    return p;
  } else if (layer < 0.90) {
    float tIdx = floor(((layer - 0.52) / 0.38) * 16.0);
    float baseAng = (tIdx / 16.0) * TAU;
    float ringR = mod(tIdx, 2.0) < 0.5 ? 0.88 : 0.48;
    float u = seed.x;
    float sway = sin(u * 5.2 - t * 2.2 + tIdx * 0.7) * (0.28 + u * 0.34 + specVal * 0.24);
    float swirl = baseAng + cos(u * 3.1 - t * 1.3 + tIdx) * 0.26 * u + t * 0.18;
    float r = max(0.05, ringR * (1.0 - u * 0.24) + sway * 0.45) + (seed.z - 0.5) * 0.06;
    float y = 0.46 - u * (2.35 + specVal * 0.38) + swimY;
    return vec3(cos(swirl) * r, y, sin(swirl) * r);
  }
  float a = seed.y + t * 0.24;
  float rad = 1.55 + seed.x * 1.35;
  return vec3(cos(a) * rad, (seed.z - 0.5) * 3.0, sin(a) * rad);
}

vec3 lotusPos(vec4 seed, float t, float specVal) {
  float layer = seed.w;
  if (layer < 0.86) {
    float tierF = (layer < 0.24) ? 0.0 : ((layer < 0.54) ? 1.0 : 2.0);
    float petals = (tierF < 0.5) ? 8.0 : ((tierF < 1.5) ? 12.0 : 16.0);
    float maxR = (tierF < 0.5) ? 1.05 : ((tierF < 1.5) ? 1.72 : 2.35);
    float tiltBase = (tierF < 0.5) ? 0.35 : ((tierF < 1.5) ? 0.62 : 0.92);
    float pIdx = floor(fract(seed.y * 2.75) * petals);
    float baseAng = (pIdx / petals) * TAU + tierF * 0.28 + t * (0.14 - tierF * 0.03);
    float u = seed.x;
    float widthP = sin(pow(max(0.001, u), 0.72) * PI) * (0.36 - tierF * 0.04);
    float lat = (seed.z - 0.5) * 2.0 * widthP;
    float bloomOpen = min(1.48, tiltBase + uBass * 0.38 + uBeat * 0.22 + sin(t * 1.4 - tierF) * 0.06);
    float r = u * maxR * sin(bloomOpen) * (1.0 + specVal * 0.14);
    float y = u * maxR * cos(bloomOpen) + sin(u * PI) * 0.24 - 0.52;
    float ca = cos(baseAng);
    float sa = sin(baseAng);
    vec3 p = vec3(ca * r - sa * lat, y, sa * r + ca * lat);
    p.yz = rot2(0.32) * p.yz;
    return p;
  }
  float rise = fract(seed.x + t * 0.18);
  float rad = 0.14 + rise * 0.65;
  float a = seed.y + t * 0.7;
  return vec3(cos(a) * rad, mix(-0.45, 1.85, rise), sin(a) * rad);
}

vec3 lorenzPos(vec4 seed, float t, float specVal) {
  float wing = step(0.5, seed.w) * 2.0 - 1.0;
  float orbitAng = seed.y + t * (1.2 + uMid * 0.6) * wing + seed.x * TAU;
  float loopR = 0.35 + pow(seed.x, 0.72) * (1.18 + uBass * 0.28 + specVal * 0.25);
  float px = wing * 0.95 + sin(orbitAng) * loopR * 0.88;
  float py = 0.12 + cos(orbitAng) * loopR * 0.88;
  float pz = wing * cos(orbitAng) * loopR * 0.52 + (seed.z - 0.5) * 0.24;
  vec3 lv = vec3(px * 9.0, pz * 10.0, (py + 1.8) * 12.0);
  float ldt = 0.0085 + uBeat * 0.004;
  for (int k = 0; k < 3; k++) {
    vec3 d = vec3(10.0 * (lv.y - lv.x), lv.x * (28.0 - lv.z) - lv.y, lv.x * lv.y - 2.6667 * lv.z);
    lv += d * ldt;
  }
  vec3 p = vec3(lv.x * 0.115, (lv.z - 23.0) * 0.095, lv.y * 0.095);
  p.xz = rot2(t * 0.22) * p.xz;
  return p;
}

vec3 torusknotPos(vec4 seed, float t, float specVal) {
  float theta = seed.x * TAU + t * (0.28 + uMid * 0.14);
  float pt = 3.0 * theta;
  float qt = 5.0 * theta;
  float majorR = 1.42 + uBass * 0.18;
  float minorR = 0.50 + specVal * 0.24 + uBeat * 0.10;
  float rad = majorR + minorR * cos(qt);
  vec3 spine = vec3(rad * cos(pt), minorR * sin(qt) * 1.15, rad * sin(pt));
  vec3 radDir = normalize(vec3(cos(pt), sin(qt) * 0.4, sin(pt)) + vec3(0.001));
  float twist = theta * 1.5 + t * 0.9;
  float vSpan = (seed.z * 2.0 - 1.0) * (0.25 + uBass * 0.16 + specVal * 0.12);
  vec3 ribbon = (radDir * cos(twist) + vec3(0.0, 1.0, 0.0) * sin(twist)) * vSpan;
  vec3 p = spine + ribbon + vec3(cos(seed.y), sin(seed.y), 0.0) * 0.03;
  p.xz = rot2(t * 0.24) * p.xz;
  p.yz = rot2(0.36 + sin(t * 0.3) * 0.15) * p.yz;
  return p;
}

vec3 saturnPos(vec4 seed, float t, float specVal) {
  float layer = seed.w;
  if (layer < 0.32) {
    float theta = seed.y + t * 0.26;
    float cosPhi = clamp(seed.z * 2.0 - 1.0, -1.0, 1.0);
    float sinPhi = sqrt(max(0.0, 1.0 - cosPhi * cosPhi));
    float rEq = (0.90 + uBass * 0.14) * (1.0 + sin(cosPhi * 18.0 + t * 0.9) * 0.025 + specVal * 0.14);
    vec3 p = vec3(rEq * sinPhi * cos(theta), rEq * 0.90 * cosPhi, rEq * sinPhi * sin(theta));
    p.yz = rot2(0.466) * p.yz;
    return p;
  } else if (layer < 0.90) {
    float slot = (layer - 0.32) / 0.58;
    float isOuter = step(0.52, slot);
    float lt = isOuter > 0.5 ? (slot - 0.52) / 0.48 : slot / 0.52;
    float baseR = mix(1.24 + lt * 0.48, 1.92 + lt * 0.66, isOuter);
    float a = seed.y + t * (0.55 / pow(baseR, 1.5));
    float rr = baseR * (1.0 + uBass * 0.08 + specVal * 0.09);
    vec3 p = vec3(cos(a) * rr, (seed.z - 0.5) * 0.045, sin(a) * rr);
    p.yz = rot2(0.466 + sin(t * 0.22) * 0.07) * p.yz;
    p.xz = rot2(t * 0.08) * p.xz;
    return p;
  }
  float mIdx = floor(fract(seed.x * 7.3) * 3.0);
  float mR = 2.75 + mIdx * 0.35;
  float mA = t * (0.42 - mIdx * 0.09) + mIdx * 2.1;
  vec3 p = vec3(cos(mA) * mR, sin(mA * 2.0) * 0.12, sin(mA) * mR) + vec3(cos(seed.y), seed.z - 0.5, sin(seed.y)) * 0.11;
  p.yz = rot2(0.466) * p.yz;
  return p;
}

vec3 auroraCurtainPos(vec4 seed, float t, float specVal) {
  float sIdx = floor(seed.w * 3.0);
  float xBase = (seed.x * 2.0 - 1.0) * 3.1;
  float wave1 = sin(xBase * 1.45 + t * (0.72 + sIdx * 0.14) + sIdx * 2.1) * 0.52;
  float wave2 = cos(xBase * 2.8 - t * 1.1 + sIdx * 1.3) * (0.22 + uBass * 0.16);
  float foldZ = (sIdx - 1.0) * 0.72 + wave1 + wave2;
  float ribbonDrop = -0.78 + sin(xBase * 1.15 - t * 0.8 + sIdx) * 0.18;
  float curH = 1.85 * (0.72 + specVal * 0.85 + uBass * 0.25 + uBeat * 0.18);
  float y = ribbonDrop + pow(seed.z, 0.85) * curH;
  float x = xBase + sin(seed.z * PI + t * 1.2 + sIdx) * 0.12;
  vec3 p = vec3(x, y, foldZ);
  p.xz = rot2(sin(t * 0.18) * 0.28) * p.xz;
  return p;
}

vec3 hourglassPos(vec4 seed, float t, float specVal) {
  float layer = seed.w;
  vec3 p;
  if (layer < 0.56) {
    float yn = seed.x * 2.0 - 1.0;
    float y = yn * 1.85;
    float sh = pow(abs(yn), 1.35);
    float rad = (0.13 + 1.28 * sh * (1.0 - 0.14 * sh * sh)) * (1.0 + uBass * 0.06 + specVal * 0.08);
    float a = seed.y + t * 0.18;
    p = vec3(cos(a) * rad, y, sin(a) * rad);
  } else if (layer < 0.78) {
    float fall = fract(seed.x + t * (0.45 + uMid * 0.22));
    float y = 0.36 - fall * 1.82;
    float spread = 0.03 + max(0.0, fall - 0.65) * 0.24 + uBeat * 0.09 * fall;
    float a = seed.y + t * 2.2;
    p = vec3(cos(a) * spread, y, sin(a) * spread);
  } else {
    float rr = seed.x * (1.05 + uBass * 0.14);
    float coneY = -1.78 + (1.0 - seed.x) * (0.85 + uBeat * 0.18) + (seed.z - 0.5) * 0.05;
    float a = seed.y + t * 0.28;
    p = vec3(cos(a) * rr, coneY, sin(a) * rr);
  }
  p.xz = rot2(t * 0.22) * p.xz;
  p.yz = rot2(0.18 + sin(t * 0.35) * 0.09) * p.yz;
  return p;
}

vec3 harpPos(vec4 seed, float t, float specVal) {
  float layer = seed.w;
  vec3 p;
  if (layer < 0.22) {
    float u = seed.x;
    float x = (u * 2.0 - 1.0) * 2.55;
    float topY = 1.65 - 1.38 * pow(u, 0.72) + sin(u * PI * 1.4) * 0.28;
    float y = layer < 0.14 ? topY + (seed.z - 0.5) * 0.09 : -1.45 + (seed.z - 0.5) * 0.08;
    p = vec3(x, y, sin(seed.y) * 0.06);
  } else if (layer < 0.92) {
    float sIdx = floor(((layer - 0.22) / 0.70) * 24.0);
    float u = sIdx / 23.0;
    float x0 = (u * 2.0 - 1.0) * 2.55;
    float topY = 1.65 - 1.38 * pow(u, 0.72) + sin(u * PI * 1.4) * 0.28;
    float y = mix(-1.45, topY, seed.x);
    int sBin = int(clamp(floor(u * 26.0), 0.0, 31.0));
    float sSpec = uSpectrum[sBin];
    float freq = 5.5 + sIdx * 0.72;
    float amp = (0.035 + sSpec * 0.24 + uBass * 0.06) * (1.15 - u * 0.45);
    float dispX = (sin(seed.x * PI) * sin(t * freq + sIdx * 0.8) + sin(seed.x * TAU) * cos(t * freq * 1.9 + sIdx) * 0.28) * amp;
    float dispZ = sin(seed.x * PI) * cos(t * freq * 0.9 + sIdx * 1.1) * amp * 0.65;
    p = vec3(x0 + dispX, y, dispZ);
  } else {
    float rise = fract(seed.x + t * 0.25);
    p = vec3((seed.z * 2.0 - 1.0) * 2.4, mix(-1.1, 1.9, rise), sin(seed.y + t) * 0.45);
  }
  p.xz = rot2(sin(t * 0.22) * 0.26) * p.xz;
  return p;
}

vec3 astrolabePos(vec4 seed, float t, float specVal) {
  float layer = seed.w;
  if (layer < 0.20) {
    float theta = seed.y + t * 0.5;
    float phi = acos(clamp(seed.z * 2.0 - 1.0, -1.0, 1.0));
    float r = (0.28 + seed.x * 0.34) * (1.0 + uBass * 0.38 + uBeat * 0.24);
    return vec3(r * sin(phi) * cos(theta), r * cos(phi), r * sin(phi) * sin(theta));
  } else if (layer < 0.90) {
    float rIdx = floor(((layer - 0.20) / 0.70) * 4.0);
    float rad = (1.25 + rIdx * 0.36) * (1.0 + uBass * 0.10 + specVal * 0.09);
    float tick = floor(seed.x * 12.0) / 12.0 * TAU;
    float a = mix(seed.y, tick, step(0.84, seed.z) * 0.85);
    vec3 p = vec3(cos(a) * rad, (seed.z - 0.5) * 0.085, sin(a) * rad);
    float sx = (rIdx < 0.5) ? 0.22 : ((rIdx < 1.5) ? -0.30 : ((rIdx < 2.5) ? 0.38 : -0.14));
    float sy = (rIdx < 0.5) ? 0.42 : ((rIdx < 1.5) ? 0.18 : ((rIdx < 2.5) ? -0.26 : 0.32));
    float sz = (rIdx < 0.5) ? 0.12 : ((rIdx < 1.5) ? 0.36 : ((rIdx < 2.5) ? 0.14 : -0.28));
    p.yz = rot2(t * sx + rIdx * 0.6) * p.yz;
    p.xz = rot2(t * sy) * p.xz;
    p.xy = rot2(t * sz + rIdx * 0.4) * p.xy;
    return p;
  }
  float orbIdx = floor(fract(seed.x * 9.1) * 4.0);
  float orbA = t * (0.55 - orbIdx * 0.10) + orbIdx * 1.57;
  return vec3(cos(orbA) * 2.48, sin(orbA * 2.0) * 0.28, sin(orbA) * 2.48) + vec3(cos(seed.y), seed.z - 0.5, sin(seed.y)) * 0.12;
}

vec3 crystalTreePos(vec4 seed, float t, float specVal) {
  float layer = seed.w;
  if (layer < 0.24) {
    float h = clamp(seed.x, 0.0, 1.0);
    float y = -1.9 + h * 2.25;
    float rootFlare = pow(max(0.0, 1.0 - h * 2.6), 2.0) * 0.65;
    float crownFlare = pow(max(0.0, (h - 0.72) / 0.28), 2.0) * 0.22;
    float flute = 1.0 + sin(seed.y * 6.0 + h * 4.5) * 0.12;
    float radius = (0.14 + (1.0 - h) * 0.18 + rootFlare + crownFlare) * flute * (1.0 + uBass * 0.12);
    float twist = seed.y + h * 1.4 + t * 0.18;
    return vec3(cos(twist) * radius, y, sin(twist) * radius);
  }
  if (layer < 0.56) {
    float bIdx = floor(clamp(seed.z * 6.0, 0.0, 5.0));
    float bFrac = clamp(seed.x, 0.0, 1.0);
    float baseAngle = bIdx * 1.04719755 + t * 0.18 + sin(t * 0.7 + bIdx) * 0.05;
    float sway = sin(t * 1.4 + bIdx * 1.7 + bFrac * 3.0) * 0.08 * bFrac;
    float reach = (0.16 + bFrac * 1.72) * (1.0 + specVal * 0.14);
    float archY = 0.25 + sin(bFrac * 2.136) * 1.38 + (mod(bIdx, 2.0) < 0.5 ? 0.12 : -0.06) * bFrac;
    float spread = (1.0 - bFrac * 0.65) * 0.11;
    return vec3(cos(baseAngle) * reach + cos(seed.y) * spread + sway, archY, sin(baseAngle) * reach + sin(seed.y) * spread);
  }
  if (layer < 0.88) {
    float cIdx = floor(clamp(seed.z * 7.0, 0.0, 6.0));
    float bloom = 1.0 + uBass * 0.30 + uBeat * 0.26 + specVal * 0.18;
    vec3 center = vec3(0.0, 1.92, 0.0);
    if (cIdx < 5.5) {
      float baseAngle = cIdx * 1.04719755 + t * 0.18;
      center = vec3(cos(baseAngle) * 1.62, 1.48 + (mod(cIdx, 2.0) < 0.5 ? 0.14 : -0.08), sin(baseAngle) * 1.62);
    }
    float shellR = (0.28 + pow(seed.x, 0.55) * 0.66) * bloom;
    float phi = acos(clamp(fract(seed.z * 7.31) * 2.0 - 1.0, -1.0, 1.0));
    float theta = seed.y + t * 0.25;
    return center + vec3(shellR * sin(phi) * cos(theta), shellR * cos(phi) * 0.72, shellR * sin(phi) * sin(theta));
  }
  float orbitA = seed.y + t * (0.28 + seed.x * 0.22);
  float orbitR = 1.15 + seed.x * 1.65;
  float y = -1.75 + fract(seed.z - t * 0.08) * 3.85 + sin(t * 2.1 + seed.y * 3.0) * 0.12;
  return vec3(cos(orbitA) * orbitR, y, sin(orbitA) * orbitR);
}

vec3 coralReefPos(vec4 seed, float t, float specVal) {
  float layer = seed.w;
  if (layer < 0.28) {
    float rad = sqrt(clamp(seed.x, 0.0, 1.0)) * 2.55;
    float theta = seed.y + t * 0.08;
    float x = cos(theta) * rad;
    float z = sin(theta) * rad;
    float ripple = sin(x * 1.9 + t * 1.15) * 0.14 + cos(z * 1.7 - t * 0.95) * 0.12 + uBass * 0.14 * cos(rad * 2.4 - t * 2.0);
    float y = -1.65 + ripple + (1.0 - min(1.0, rad / 2.6)) * 0.26;
    return vec3(x, y, z);
  }
  if (layer < 0.64) {
    float fIdx = floor(clamp(seed.z * 7.0, 0.0, 6.0));
    float h = clamp(seed.x, 0.0, 1.0);
    float baseAngle = fIdx * 0.8975979 + t * 0.08;
    float baseDist = 0.85 + (mod(fIdx, 2.0) < 0.5 ? 0.45 : 0.08);
    float bx = cos(baseAngle) * baseDist;
    float bz = sin(baseAngle) * baseDist;
    float fanHeight = (1.65 + mod(fIdx, 3.0) * 0.28) * (1.0 + specVal * 0.18 + uBass * 0.12);
    float fanSpread = (0.12 + pow(h, 0.72) * 0.85) * (1.0 + specVal * 0.15);
    float ruffle = sin(seed.y * 5.0 + h * 4.0 + fIdx) * 0.14 * h;
    float currentSway = sin(t * 1.35 + fIdx * 1.2 + h * 2.6) * 0.18 * h;
    float tangentX = -sin(baseAngle);
    float tangentZ = cos(baseAngle);
    float bladeOffset = cos(seed.y) * fanSpread;
    float depthCurl = sin(seed.y) * 0.16 * h + ruffle;
    return vec3(
      bx + tangentX * bladeOffset + cos(baseAngle) * depthCurl + currentSway,
      -1.52 + h * fanHeight + abs(sin(seed.y * 3.0)) * 0.08 * h,
      bz + tangentZ * bladeOffset + sin(baseAngle) * depthCurl
    );
  }
  if (layer < 0.86) {
    float aIdx = floor(clamp(seed.z * 5.0, 0.0, 4.0));
    float ringAngle = aIdx * 1.25663706 + 0.42 + t * 0.08;
    float ringDist = aIdx < 0.5 ? 0.0 : 1.08;
    float cx = cos(ringAngle) * ringDist;
    float cz = sin(ringAngle) * ringDist;
    float tentacleFrac = clamp(seed.x, 0.0, 1.0);
    float pulse = 1.0 + uBass * 0.32 + uBeat * 0.28 + specVal * 0.16;
    float openR = (0.14 + tentacleFrac * 0.52) * pulse;
    float sway = sin(t * 2.1 + seed.y * 3.0 + aIdx) * 0.09 * tentacleFrac;
    float y = -1.36 + sin(tentacleFrac * 2.4504) * 0.74 * pulse + (aIdx < 0.5 ? 0.16 : 0.0);
    return vec3(cx + cos(seed.y) * openR + sway, y, cz + sin(seed.y) * openR);
  }
  float rise = fract(seed.z + t * (0.11 + seed.x * 0.08));
  float y = -1.55 + rise * 3.65;
  float spiralA = seed.y + t * 0.32 + rise * 2.4;
  float rad = (0.45 + seed.x * 1.95) * (1.0 + uBeat * 0.08);
  return vec3(cos(spiralA) * rad + sin(t * 1.8 + seed.z * 9.0) * 0.12, y, sin(spiralA) * rad);
}

vec3 fluxTorusPos(vec4 seed, float t, float specVal) {
  float layer = seed.w;
  if (layer < 0.34) {
    float phi = seed.y + t * 0.42;
    float theta = seed.z * TAU + phi * 5.0 - t * 1.4;
    float minorR = (0.28 + seed.x * 0.20) * (1.0 + uBass * 0.28 + uBeat * 0.22);
    float majorR = 1.62 + sin(phi * 3.0 + t * 1.8) * 0.06;
    float radial = majorR + cos(theta) * minorR;
    return vec3(cos(phi) * radial, sin(theta) * minorR * 1.12, sin(phi) * radial);
  }
  if (layer < 0.66) {
    float cIdx = floor(clamp(seed.z * 12.0, 0.0, 11.0));
    float coilPhi = cIdx * 0.52359878 + t * 0.14;
    float coilR = (0.58 + (seed.x - 0.5) * 0.07) * (1.0 + specVal * 0.24 + uBass * 0.12);
    float ca = cos(seed.y);
    float dRadial = 1.62 + ca * coilR * (ca < 0.0 ? 0.78 : 1.08);
    return vec3(cos(coilPhi) * dRadial, sin(seed.y) * coilR * 1.32, sin(coilPhi) * dRadial);
  }
  if (layer < 0.86) {
    float jetHeight = 1.85 + uBass * 0.45 + uBeat * 0.55;
    float yNorm = seed.z * 2.0 - 1.0;
    float y = yNorm * jetHeight;
    float flare = 0.16 + pow(abs(yNorm), 2.4) * (0.42 + uBeat * 0.28);
    float rad = flare * (0.55 + seed.x * 0.45);
    float spin = seed.y + y * 2.4 + t * 1.1;
    return vec3(cos(spin) * rad, y, sin(spin) * rad);
  }
  float colat = 0.22 + seed.z * 2.70159265;
  float sinC = sin(colat);
  float cosC = cos(colat);
  float shellL = (2.35 + seed.x * 0.65) * (1.0 + specVal * 0.14);
  float dipoleR = shellL * sinC * sinC;
  float az = seed.y + t * 0.22;
  return vec3(dipoleR * sinC * cos(az), dipoleR * cosC * 1.25, dipoleR * sinC * sin(az));
}

vec3 glassFountainPos(vec4 seed, float t, float specVal) {
  float layer = seed.w;
  if (layer < 0.24) {
    float flow = fract(seed.z + t * 0.42);
    float peakY = 1.48 + uBass * 0.55 + uBeat * 0.45;
    float y = -1.68 + flow * (peakY + 1.68);
    float rad = (0.09 + pow(flow, 1.8) * 0.18 + seed.x * 0.07) * (1.0 + uBass * 0.18);
    float spin = seed.y + flow * 3.5 + t * 0.9;
    return vec3(cos(spin) * rad, y, sin(spin) * rad);
  }
  if (layer < 0.64) {
    float arcIdx = floor(clamp(seed.z * 8.0, 0.0, 7.0));
    float isEven = mod(arcIdx, 2.0) < 0.5 ? 1.0 : 0.0;
    float s = fract(seed.x + t * (0.36 + (1.0 - isEven) * 0.06));
    float arcAngle = arcIdx * 0.78539816 + t * 0.16;
    float spreadAng = arcAngle + sin(seed.y * 2.0) * 0.07 * s;
    float vOut = (1.58 + (isEven > 0.5 ? 0.34 : -0.14)) * (1.0 + specVal * 0.22 + uBass * 0.14);
    float vUp = 2.15 + uBass * 0.45 + uBeat * 0.38;
    float startY = 1.38 + uBass * 0.35;
    float radial = 0.14 + vOut * s;
    float y = max(-1.68, startY + vUp * s - 2.675 * s * s);
    return vec3(cos(spreadAng) * radial, y, sin(spreadAng) * radial);
  }
  if (layer < 0.86) {
    float ripplePhase = fract(seed.x + t * 0.26);
    float rad = 0.35 + ripplePhase * 2.35;
    float ringWave = sin(rad * 7.5 - t * 4.2) * (0.08 + uBass * 0.14);
    float dRim = (rad - 1.55) / 0.32;
    float splashCrown = exp(-dRim * dRim) * (0.22 + uBeat * 0.42 + specVal * 0.22) * seed.z;
    float theta = seed.y + t * 0.12;
    return vec3(cos(theta) * rad, -1.68 + ringWave + splashCrown, sin(theta) * rad);
  }
  float mistCycle = fract(seed.z + t * 0.10);
  float rad = (0.75 + seed.x * 2.05) * (1.0 + specVal * 0.12);
  float theta = seed.y + t * (0.24 - seed.x * 0.08);
  float y = -1.43 + mistCycle * 3.55 + sin(t * 1.9 + seed.y * 2.0) * 0.14;
  return vec3(cos(theta) * rad, y, sin(theta) * rad);
}

vec3 starMandalaPos(vec4 seed, float t, float specVal) {
  float layer = seed.w;
  if (layer < 0.28) {
    float theta = seed.y + t * 0.22;
    float petal = 0.52 + 0.48 * cos(theta * 9.0);
    float rad = (0.35 + seed.x * 1.15) * petal * (1.0 + uBass * 0.24 + uBeat * 0.20);
    float z = sin(theta * 9.0 + t * 1.4) * 0.24 * seed.x + (seed.z - 0.5) * 0.18;
    return vec3(cos(theta) * rad, sin(theta) * rad, z);
  }
  if (layer < 0.62) {
    float oIdx = floor(clamp(seed.z * 9.0, 0.0, 8.0));
    float orbAngle = oIdx * 0.69813170 - t * 0.18;
    float ringR = (1.58 + (mod(oIdx, 2.0) < 0.5 ? 0.18 : -0.10)) * (1.0 + specVal * 0.16 + uBass * 0.10);
    vec3 center = vec3(cos(orbAngle) * ringR, sin(orbAngle) * ringR, sin(orbAngle * 2.0 + t * 0.9) * 0.34);
    float jewelR = (0.14 + pow(seed.x, 0.55) * 0.20) * (1.0 + uBeat * 0.32 + specVal * 0.15);
    float phi = acos(clamp(fract(seed.z * 13.7) * 2.0 - 1.0, -1.0, 1.0));
    float az = seed.y + t * 0.6;
    return center + vec3(jewelR * sin(phi) * cos(az), jewelR * cos(phi), jewelR * sin(phi) * sin(az));
  }
  if (layer < 0.86) {
    float theta = seed.y - t * 0.14;
    float lace = abs(sin(theta * 9.0));
    float rad = (1.92 + lace * 0.42 + (seed.x - 0.5) * 0.14) * (1.0 + specVal * 0.18 + uBass * 0.12);
    float z = cos(theta * 18.0 - t * 1.2) * 0.22 + (seed.z - 0.5) * 0.28;
    return vec3(cos(theta) * rad, sin(theta) * rad, z);
  }
  float rise = fract(seed.z + t * 0.09);
  float swirl = seed.y + t * 0.26 + rise * 2.1;
  float rad = 0.85 + seed.x * 1.95;
  return vec3(cos(swirl) * rad, -1.95 + rise * 3.9, sin(swirl) * rad - 0.55);
}

void main() {
  int specIdx = int(clamp(floor(aSeed.x * 31.0), 0.0, 31.0));
  float specVal = uSpectrum[specIdx];

  int fA = int(uFormA);
  int fB = int(uFormB);
  float terrA = 0.0;
  float terrB = 0.0;
  vec3 pA = (fA == 5)
    ? coverCloudPos(aCloudPos, aSeed, uTime, specVal)
    : ((fA == 6) ? terrainPos(aSeed, aExtra, uTime, terrA) : ((fA == 7) ? tesseractPos(aSeed, uTime, specVal) : ((fA == 8) ? jellyfishPos(aSeed, uTime, specVal) : ((fA == 9) ? lotusPos(aSeed, uTime, specVal) : ((fA == 10) ? lorenzPos(aSeed, uTime, specVal) : ((fA == 11) ? torusknotPos(aSeed, uTime, specVal) : ((fA == 12) ? saturnPos(aSeed, uTime, specVal) : ((fA == 13) ? auroraCurtainPos(aSeed, uTime, specVal) : ((fA == 14) ? hourglassPos(aSeed, uTime, specVal) : ((fA == 15) ? harpPos(aSeed, uTime, specVal) : ((fA == 16) ? astrolabePos(aSeed, uTime, specVal) : ((fA == 17) ? crystalTreePos(aSeed, uTime, specVal) : ((fA == 18) ? coralReefPos(aSeed, uTime, specVal) : ((fA == 19) ? fluxTorusPos(aSeed, uTime, specVal) : ((fA == 20) ? glassFountainPos(aSeed, uTime, specVal) : ((fA == 21) ? starMandalaPos(aSeed, uTime, specVal) : formationPos(fA, aSeed, aExtra, uTime, specVal)))))))))))))))));
  vec3 pB = (fB == 5)
    ? coverCloudPos(aCloudPos, aSeed, uTime, specVal)
    : ((fB == 6) ? terrainPos(aSeed, aExtra, uTime, terrB) : ((fB == 7) ? tesseractPos(aSeed, uTime, specVal) : ((fB == 8) ? jellyfishPos(aSeed, uTime, specVal) : ((fB == 9) ? lotusPos(aSeed, uTime, specVal) : ((fB == 10) ? lorenzPos(aSeed, uTime, specVal) : ((fB == 11) ? torusknotPos(aSeed, uTime, specVal) : ((fB == 12) ? saturnPos(aSeed, uTime, specVal) : ((fB == 13) ? auroraCurtainPos(aSeed, uTime, specVal) : ((fB == 14) ? hourglassPos(aSeed, uTime, specVal) : ((fB == 15) ? harpPos(aSeed, uTime, specVal) : ((fB == 16) ? astrolabePos(aSeed, uTime, specVal) : ((fB == 17) ? crystalTreePos(aSeed, uTime, specVal) : ((fB == 18) ? coralReefPos(aSeed, uTime, specVal) : ((fB == 19) ? fluxTorusPos(aSeed, uTime, specVal) : ((fB == 20) ? glassFountainPos(aSeed, uTime, specVal) : ((fB == 21) ? starMandalaPos(aSeed, uTime, specVal) : formationPos(fB, aSeed, aExtra, uTime, specVal)))))))))))))))));
  float m = smoothstep(0.0, 1.0, uMorph);
  vec3 pos = mix(pA, pB, m);
  float cloudBlend = mix(float(fA == 5), float(fB == 5), m) * step(0.5, aCloudPos.w);
  float terrainBlend = mix(float(fA == 6), float(fB == 6), m);
  float terrainElev = mix(terrA, terrB, m);
  float contourLine = smoothstep(0.84, 0.98, abs(sin(terrainElev * 18.0))) * terrainBlend;

  // v1.7.1 Lyric Chinese Contour Particle Sculpting (Gather -> Hold -> Stardust Scatter)
  float isSculpted = step(0.5, aMorphTarget.w) * uSculptStrength;
  if (aMorphTarget.w > 0.5 && (uSculptStrength > 0.005 || uSculptDisperse > 0.005)) {
    vec3 targetPos = aMorphTarget.xyz;
    targetPos.z += sin(uTime * 2.4 + aSeed.y * 4.0) * 0.04 + uBeat * 0.08;
    vec3 burstDir = normalize(vec3(targetPos.x, targetPos.y - 0.3, aSeed.z - 0.5) + vec3(0.001));
    vec3 dispersed = targetPos + burstDir * (1.35 * uSculptDisperse) + vec3(sin(uTime + aExtra.y * 6.0), cos(uTime + aSeed.y), 0.0) * (0.45 * uSculptDisperse);
    pos = mix(pos, dispersed, clamp(uSculptStrength, 0.0, 1.0));
  }

  // Subtle seasonal layer on the top 10% of particles (snow / festival lantern / sakura drift)
  float isSeasonal = step(0.90, aSeed.w) * step(0.5, uSeason);
  if (isSeasonal > 0.5) {
    float sx = (aSeed.x * 2.0 - 1.0) * 3.4 + sin(uTime * 0.6 + aExtra.y * 6.0) * 0.35;
    float fallDir = (abs(uSeason - 2.0) < 0.5) ? 1.0 : -1.0; // lanterns rise, snow & sakura gently fall
    float sy = mod(aSeed.z * 4.4 + uTime * (0.36 + aExtra.x * 0.28) * fallDir, 4.4) - 2.2;
    float sz = (aSeed.y / TAU - 0.5) * 2.2;
    pos = vec3(sx, sy, sz);
  }

  // v1.7.4 Gravitational-Well Beat Breathing + 3-Tier Volumetric Depth Layering + v2.10.0 Gyro Liquid Tilt Flow
  float pLen = length(pos) + 0.001;
  float well = 1.0 / (0.7 + pLen * pLen * 0.45);
  pos += (pos / pLen) * (uGravityRecoil * (0.24 + 0.14 * aSeed.w) - uGravityPull * 0.22 * well);
  if (length(uGyro) > 0.002) {
    pos.xz = rot2(uGyro.x * 0.38) * pos.xz;
    pos.yz = rot2(uGyro.y * 0.26) * pos.yz;
    pos.xy += vec2(uGyro.x, -uGyro.y) * (0.22 + 0.16 * aSeed.w);
  }

  // Perspective projection + 3-tier foreground bokeh / mid starlight / far parallax dust
  float aspect = uRes.x / max(uRes.y, 1.0);
  float camZ = 4.25 - uGravityRecoil * 0.26;
  float zDepth = camZ - pos.z;
  float bokeh = smoothstep(2.45, 1.45, zDepth) * (1.0 - isSculpted) * (1.0 - cloudBlend);
  float farDust = smoothstep(4.75, 6.4, zDepth);
  float persp = 2.05 / max(0.65, zDepth);
  vec2 ndc = vec2(pos.x * persp / aspect, pos.y * persp)
    + (uMouse - 0.5) * (bokeh * 0.14 - farDust * 0.05) * uMouseOn
    + vec2(uGyro.x, -uGyro.y) * (0.08 + bokeh * 0.14 - farDust * 0.04);

  // === MOUSE & TOUCH GRAVITY PHYSICS (Vortex Swirl + Hover Orbit Ring) ===
  vec2 mouseNdc = uMouse * 2.0 - 1.0;
  vec2 delta = ndc - mouseNdc;
  vec2 deltaAspect = vec2(delta.x * aspect, delta.y);
  float distM = length(deltaAspect);

  if (uMouseOn > 0.01 && distM < 0.68) {
    float influence = smoothstep(0.68, 0.0, distM) * uMouseOn;
    // 1. Gravitational attraction + tangential vortex swirl + hold-to-charge singularity pull
    vec2 dir = deltaAspect / max(0.001, distM);
    vec2 tangent = vec2(-dir.y, dir.x);
    float velMag = clamp(length(uMouseVel) * 18.0, 0.0, 1.6);
    vec2 swirlPull = (-dir * (0.09 + velMag * 0.06 + uCharge * 0.42) + tangent * (0.11 + velMag * 0.14 + uCharge * 0.25)) * influence;

    // 2. When cursor dwells in place, pull nearby particles into a crisp luminous orbit ring
    float ringRadius = mix(0.18, 0.06, uCharge) + 0.03 * sin(uTime * 3.0 + aExtra.y * 10.0);
    float ringAngle = atan(deltaAspect.y, deltaAspect.x) + uTime * (1.8 + aExtra.x * 0.9 + uCharge * 2.8) * max(uDwell, uCharge);
    vec2 ringTarget = mouseNdc + vec2(cos(ringAngle) * ringRadius / aspect, sin(ringAngle) * ringRadius);
    float ringMix = smoothstep(0.46, 0.04, distM) * max(uDwell * 0.72, uCharge * 0.88);

    ndc += vec2(swirlPull.x / aspect, swirlPull.y);
    ndc = mix(ndc, ringTarget, ringMix);
  }

  // === CLICK SUPERNOVA BURSTS ===
  float burstFlash = 0.0;
  for (int i = 0; i < 6; i++) {
    vec4 b = uBursts[i];
    if (b.z >= 0.0 && b.z < 1.0) {
      vec2 bd = vec2((ndc.x - b.x) * aspect, ndc.y - b.y);
      float d = length(bd);
      float ringR = b.z * 0.95;
      float shock = exp(-pow((d - ringR) * 10.0, 2.0)) * (1.0 - b.z) * b.w;
      vec2 pushDir = bd / max(0.002, d);
      ndc += vec2(pushDir.x / aspect, pushDir.y) * shock * 0.18;
      burstFlash += shock;
    }
  }

  gl_Position = vec4(ndc, 0.0, 1.0);

  float baseSize = mix(1.35, 3.8, pow(aExtra.x, 2.6)) + bokeh * 6.5;
  float pSize = baseSize * (0.72 + persp * 0.55) * (1.0 + uBeat * 0.35 + burstFlash * 1.1);
  if (isSeasonal > 0.5) pSize *= 1.45;
  gl_PointSize = clamp(pSize * uPointScale * (uRes.y / 900.0 + 0.35), 1.1, 20.0);

  vColorMix = mix(clamp(aSeed.w * 0.85 + specVal * 0.35 + burstFlash * 0.5, 0.0, 1.0), clamp(terrainElev * 1.25, 0.0, 1.0), terrainBlend);
  vDepth = clamp((pos.z + 2.2) / 4.4, 0.15, 1.0);
  vBokeh = bokeh;
  vCloudColor = aCloudColor.rgb;
  vCloudMix = cloudBlend * (1.0 - isSculpted * 0.8);
  vAlpha = (0.28 + 0.55 * vDepth + uBeat * 0.16 + burstFlash * 0.45 + isSculpted * 0.42 + cloudBlend * 0.35 + contourLine * 0.38) * (0.75 + 0.25 * aExtra.x) * (1.0 - bokeh * 0.42) * (1.0 - farDust * 0.32) * uDensityAlpha;
  vSpark = step(0.93, aExtra.x) + burstFlash * 0.7 + isSculpted * 0.35 + contourLine * 0.5;
}
`;

const PARTICLE_FRAG = `#version 300 es
precision highp float;

in float vColorMix;
in float vAlpha;
in float vDepth;
in float vSpark;
in float vBokeh;
in vec3 vCloudColor;
in float vCloudMix;

uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;

out vec4 fragColor;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r2 = dot(c, c);
  if (r2 > 0.25) discard;

  float core = exp(-r2 * mix(22.0, 5.5, vBokeh));
  float halo = exp(-r2 * mix(7.5, 2.4, vBokeh)) * 0.55;
  float bokehRim = smoothstep(0.11, 0.21, r2) * smoothstep(0.25, 0.20, r2) * vBokeh * 0.65;
  // Crisp starlight cross flare on bright hero sparks
  float flare = 0.0;
  if (vSpark > 0.5 && vBokeh < 0.4) {
    float ax = exp(-abs(c.y) * 28.0) * exp(-abs(c.x) * 6.5);
    float ay = exp(-abs(c.x) * 28.0) * exp(-abs(c.y) * 6.5);
    flare = (ax + ay) * 0.52;
  }

  vec3 col = vColorMix < 0.5
    ? mix(uColorA, uColorB, vColorMix * 2.0)
    : mix(uColorB, uColorC, (vColorMix - 0.5) * 2.0);
  col = mix(col, vCloudColor, clamp(vCloudMix * 0.94, 0.0, 1.0));
  col = mix(col, vec3(0.96, 0.99, 1.0), core * (0.65 - vCloudMix * 0.42 - vBokeh * 0.3) + bokehRim * 0.4);

  float intensity = (core * (1.0 - vBokeh * 0.4) + halo + flare + bokehRim) * vAlpha;
  fragColor = vec4(col * intensity, intensity);
}
`;

const WEB_TRAIL_FRAG = `#version 300 es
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
  fragColor = vec4((base + bloom * uBloomLift) * uDecay, 1.0);
}
`;

export const ATMOSPHERE_PRESETS = {
  dawn: {
    id: 'dawn',
    label: '清晨雾蓝',
    badge: '清晨 · 雾蓝微光',
    sky: [0.014, 0.028, 0.062],
    tintPalette: [[0.42, 0.84, 1.0], [0.54, 0.66, 1.0], [0.78, 0.92, 1.0]],
    season: 0,
  },
  afternoon: {
    id: 'afternoon',
    label: '午后暖金',
    badge: '午后 · 暖金流光',
    sky: [0.036, 0.022, 0.024],
    tintPalette: [[1.0, 0.78, 0.42], [0.98, 0.52, 0.46], [0.46, 0.74, 1.0]],
    season: 0,
  },
  dusk: {
    id: 'dusk',
    label: '暮色霞光',
    badge: '黄昏 · 暮色星云',
    sky: [0.034, 0.015, 0.044],
    tintPalette: [[1.0, 0.52, 0.68], [0.76, 0.44, 1.0], [1.0, 0.76, 0.46]],
    season: 0,
  },
  night: {
    id: 'night',
    label: '深夜深空紫',
    badge: '深夜 · 深空极紫',
    sky: [0.008, 0.011, 0.032],
    tintPalette: [[0.32, 0.86, 1.0], [0.58, 0.45, 1.0], [0.96, 0.48, 0.84]],
    season: 0,
  },
  winter_snow: {
    id: 'winter_snow',
    label: '冬日圣诞飘雪',
    badge: '冬日 · 星芒飘雪',
    sky: [0.010, 0.018, 0.046],
    tintPalette: [[0.56, 0.90, 1.0], [0.72, 0.78, 1.0], [0.96, 0.98, 1.0]],
    season: 1,
  },
  spring_festival: {
    id: 'spring_festival',
    label: '春节红金灯火',
    badge: '新春 · 红金灯海',
    sky: [0.044, 0.010, 0.016],
    tintPalette: [[1.0, 0.34, 0.36], [1.0, 0.78, 0.32], [1.0, 0.54, 0.44]],
    season: 2,
  },
  sakura: {
    id: 'sakura',
    label: '春日落樱',
    badge: '春日 · 琉璃落樱',
    sky: [0.026, 0.014, 0.036],
    tintPalette: [[1.0, 0.64, 0.82], [0.76, 0.58, 1.0], [0.58, 0.88, 1.0]],
    season: 3,
  },
};

export function detectLocalAtmosphere(now = new Date()) {
  const m = now.getMonth() + 1;
  const d = now.getDate();
  const h = now.getHours();

  // Holiday / Solar-term priority
  if ((m === 12 && d >= 18) || (m === 1 && d <= 8)) {
    return ATMOSPHERE_PRESETS.winter_snow;
  }
  if ((m === 1 && d >= 20) || (m === 2 && d <= 20)) {
    return ATMOSPHERE_PRESETS.spring_festival;
  }
  if (m === 3 || m === 4) {
    return ATMOSPHERE_PRESETS.sakura;
  }
  // Time-of-day diurnal cycle
  if (h >= 5 && h < 11) return ATMOSPHERE_PRESETS.dawn;
  if (h >= 11 && h < 17) return ATMOSPHERE_PRESETS.afternoon;
  if (h >= 17 && h < 20) return ATMOSPHERE_PRESETS.dusk;
  return ATMOSPHERE_PRESETS.night;
}

export class WebGLStageEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.isMobile = window.innerWidth <= 768;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
    const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches || false;
    this.perfBudget = resolveParticleBudget({
      width: window.innerWidth,
      height: window.innerHeight,
      dpr: window.devicePixelRatio || 1,
      cores: navigator.hardwareConcurrency || 4,
      deviceMemory: navigator.deviceMemory || 4,
      reducedMotion: this.reducedMotion,
      coarsePointer,
    });
    this.particleCount = this.perfBudget.particleCount;
    this.heroProfile = resolveHeroParticleProfile(this.perfBudget);
    this.activeDrawCount = this.heroProfile.activeDrawCount;
    this.perfTierLabel = this.perfBudget.label;
    this.dprCap = this.perfBudget.dprCap;
    this.fpsGovernor = this.isMobile
      ? new MobileFpsGovernor({
          initialCount: this.activeDrawCount,
          minCount: Math.max(4000, Math.round(this.activeDrawCount * 0.55)),
        })
      : null;
    try {
      window.__AETHER_WEB_PARTICLES__ = {
        tier: this.heroProfile.tier,
        rawParticleCount: this.heroProfile.rawParticleCount,
        activeDrawCount: this.activeDrawCount,
        densityScale: this.heroProfile.densityScale,
        brightnessScale: this.heroProfile.brightnessScale,
        nebulaDimScale: this.heroProfile.nebulaDimScale,
        pointSizeScale: this.heroProfile.pointSizeScale,
        reductionPct: this.heroProfile.reductionPct,
        isMobile: this.isMobile,
      };
    } catch {
      // ignore non-browser test envs
    }
    this.onPerformanceTierChange = null;
    this.gyro = { x: 0, y: 0, tx: 0, ty: 0, active: false };

    this.time = 0;
    this.formA = 0;
    this.formB = 0;
    this.morph = 0;
    this.manualFormation = null;

    this.palette = {
      a: [0.32, 0.86, 1.0],
      b: [0.58, 0.45, 1.0],
      c: [0.96, 0.48, 0.84],
    };
    this.targetPalette = {
      a: [...this.palette.a],
      b: [...this.palette.b],
      c: [...this.palette.c],
    };
    this.skyTint = [0.010, 0.016, 0.040];
    this.targetSkyTint = [...this.skyTint];
    this.season = 0;

    this.mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, vx: 0, vy: 0, active: 0, dwell: 0, charge: 0, charging: false, lastMoveAt: 0 };
    this.bursts = Array.from({ length: 6 }, () => ({ x: 0, y: 0, age: -1, strength: 0 }));
    this.burstIdx = 0;
    this.burstFlat = new Float32Array(24);
    this.spectrum32 = new Float32Array(32);

    this.lyricSculptEnabled = true;
    this.sculptTextKey = '';
    this.sculptHasData = false;
    this.sculptStrength = 0;
    this.sculptTargetStrength = 0;
    this.sculptDisperse = 0;
    this.sculptTargetDisperse = 0;
    this.morphTargetData = new Float32Array(this.particleCount * 4);
    this.cloudPosData = new Float32Array(this.particleCount * 4);
    this.cloudColData = new Float32Array(this.particleCount * 4);
    this._sculptCanvas = null;
    this._cloudCanvas = null;
    this.terrainCols = 64;
    this.terrainRows = 32;
    this.terrainData = new Uint8Array(64 * 32);
    this.terrainScratch = new Float32Array(64);
    this.terrainAccum = 0;

    // v1.7.4 Gravity well spring + GPU fluid trails
    this.gwDisp = 0;
    this.gwVel = 0;
    this.gwBass = 0;
    this.fluidTrailsEnabled = Boolean(this.perfBudget.fluidTrails);
    this.trailIdx = 0;
    this.trailReady = false;
    this.trailFbos = [null, null];
    this.trailTexs = [null, null];
    this.trailW = 0;
    this.trailH = 0;

    this.ready = false;
    this.fallback2d = null;
    this._contextListenersBound = false;
    this._initGL();
    if (!this.ready) this._initFallback2D();
    this.resize();
  }

  _compile(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn('Shader compile error:', gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  _link(gl, vsSrc, fsSrc) {
    const vs = this._compile(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = this._compile(gl, gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('Program link error:', gl.getProgramInfoLog(prog));
      return null;
    }
    return prog;
  }

  _initGL() {
    try {
      const gl = this.canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        powerPreference: 'high-performance',
      });
      if (!gl) return;
      this.gl = gl;

      this.nebulaProg = this._link(gl, NEBULA_VERT, NEBULA_FRAG);
      this.partProg = this._link(gl, PARTICLE_VERT, PARTICLE_FRAG);
      this.trailProg = this._link(gl, NEBULA_VERT, WEB_TRAIL_FRAG);
      if (!this.nebulaProg || !this.partProg) return;
      this.uTrail = this.trailProg
        ? {
            tex: gl.getUniformLocation(this.trailProg, 'uTex'),
            decay: gl.getUniformLocation(this.trailProg, 'uDecay'),
            prismShift: gl.getUniformLocation(this.trailProg, 'uPrismShift'),
            bloomLift: gl.getUniformLocation(this.trailProg, 'uBloomLift'),
          }
        : null;

      this.nebulaVao = gl.createVertexArray();
      this.partVao = gl.createVertexArray();
      gl.bindVertexArray(this.partVao);

      const n = this.particleCount;
      const seeds = new Float32Array(n * 4);
      const extras = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        seeds[i * 4 + 0] = Math.random();
        seeds[i * 4 + 1] = Math.random() * Math.PI * 2;
        seeds[i * 4 + 2] = Math.random();
        seeds[i * 4 + 3] = i / n;
        extras[i * 2 + 0] = Math.random();
        extras[i * 2 + 1] = Math.random() * Math.PI * 2;
      }

      const b0 = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b0);
      gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);

      const b1 = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b1);
      gl.bufferData(gl.ARRAY_BUFFER, extras, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);

      this.morphTargetBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.morphTargetBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.morphTargetData, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0);

      this.cloudPosBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.cloudPosBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.cloudPosData, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0);

      this.cloudColBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.cloudColBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.cloudColData, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);

      this.terrainTex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.terrainTex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 64, 32, 0, gl.RED, gl.UNSIGNED_BYTE, this.terrainData);

      this.uNeb = {
        res: gl.getUniformLocation(this.nebulaProg, 'uRes'),
        time: gl.getUniformLocation(this.nebulaProg, 'uTime'),
        bass: gl.getUniformLocation(this.nebulaProg, 'uBass'),
        mid: gl.getUniformLocation(this.nebulaProg, 'uMid'),
        treble: gl.getUniformLocation(this.nebulaProg, 'uTreble'),
        beat: gl.getUniformLocation(this.nebulaProg, 'uBeat'),
        mouse: gl.getUniformLocation(this.nebulaProg, 'uMouse'),
        dwell: gl.getUniformLocation(this.nebulaProg, 'uDwell'),
        gyro: gl.getUniformLocation(this.nebulaProg, 'uGyro'),
        colA: gl.getUniformLocation(this.nebulaProg, 'uColorA'),
        colB: gl.getUniformLocation(this.nebulaProg, 'uColorB'),
        colC: gl.getUniformLocation(this.nebulaProg, 'uColorC'),
        sky: gl.getUniformLocation(this.nebulaProg, 'uSkyTint'),
        mobile: gl.getUniformLocation(this.nebulaProg, 'uMobile'),
        dimScale: gl.getUniformLocation(this.nebulaProg, 'uDimScale'),
      };

      this.uPart = {
        res: gl.getUniformLocation(this.partProg, 'uRes'),
        time: gl.getUniformLocation(this.partProg, 'uTime'),
        bass: gl.getUniformLocation(this.partProg, 'uBass'),
        mid: gl.getUniformLocation(this.partProg, 'uMid'),
        treble: gl.getUniformLocation(this.partProg, 'uTreble'),
        beat: gl.getUniformLocation(this.partProg, 'uBeat'),
        energy: gl.getUniformLocation(this.partProg, 'uEnergy'),
        formA: gl.getUniformLocation(this.partProg, 'uFormA'),
        formB: gl.getUniformLocation(this.partProg, 'uFormB'),
        morph: gl.getUniformLocation(this.partProg, 'uMorph'),
        mouse: gl.getUniformLocation(this.partProg, 'uMouse'),
        mouseVel: gl.getUniformLocation(this.partProg, 'uMouseVel'),
        mouseOn: gl.getUniformLocation(this.partProg, 'uMouseOn'),
        dwell: gl.getUniformLocation(this.partProg, 'uDwell'),
        charge: gl.getUniformLocation(this.partProg, 'uCharge'),
        gyro: gl.getUniformLocation(this.partProg, 'uGyro'),
        season: gl.getUniformLocation(this.partProg, 'uSeason'),
        sculptStrength: gl.getUniformLocation(this.partProg, 'uSculptStrength'),
        sculptDisperse: gl.getUniformLocation(this.partProg, 'uSculptDisperse'),
        gravityPull: gl.getUniformLocation(this.partProg, 'uGravityPull'),
        gravityRecoil: gl.getUniformLocation(this.partProg, 'uGravityRecoil'),
        terrainTex: gl.getUniformLocation(this.partProg, 'uTerrainTex'),
        bursts: gl.getUniformLocation(this.partProg, 'uBursts[0]'),
        spec: gl.getUniformLocation(this.partProg, 'uSpectrum[0]'),
        colA: gl.getUniformLocation(this.partProg, 'uColorA'),
        colB: gl.getUniformLocation(this.partProg, 'uColorB'),
        colC: gl.getUniformLocation(this.partProg, 'uColorC'),
        densityAlpha: gl.getUniformLocation(this.partProg, 'uDensityAlpha'),
        pointScale: gl.getUniformLocation(this.partProg, 'uPointScale'),
      };

      if (!this._contextListenersBound) {
        this._contextListenersBound = true;
        this.canvas.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          this.ready = false;
          this.trailReady = false;
          this.trailFbos = [null, null];
          this.trailTexs = [null, null];
          this.trailW = 0;
          this.trailH = 0;
          this.terrainTex = null;
        });
        this.canvas.addEventListener('webglcontextrestored', () => {
          this.trailReady = false;
          this.trailFbos = [null, null];
          this.trailTexs = [null, null];
          this.trailW = 0;
          this.trailH = 0;
          this.terrainTex = null;
          this._initGL();
          if (this.ready) {
            this.resize();
          }
        });
      }
      this.ready = true;
    } catch {
      this.ready = false;
    }
  }

  _initFallback2D() {
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    this.fallback2d = {
      ctx,
      pts: Array.from({ length: 900 }, (_, i) => ({
        a: Math.random() * Math.PI * 2,
        r: 40 + Math.random() * 340,
        sp: (i % 2 ? 1 : -1) * (0.2 + Math.random() * 0.5),
        sz: 1 + Math.random() * 2.2,
      })),
    };
  }

  resize() {
    this.isMobile = window.innerWidth <= 768;
    const dpr = Math.min(window.devicePixelRatio || 1, this.dprCap || (this.isMobile ? 1.35 : 2));
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    if (this.ready && this.gl) {
      this.gl.viewport(0, 0, w, h);
      this._ensureTrailBuffers(w, h);
    }
  }

  setGyroFlow(gx, gy, active = true) {
    this.gyro.active = Boolean(active);
    this.gyro.tx = this.gyro.active ? Math.max(-1, Math.min(1, Number(gx) || 0)) : 0;
    this.gyro.ty = this.gyro.active ? Math.max(-1, Math.min(1, Number(gy) || 0)) : 0;
  }

  _ensureTrailBuffers(w, h) {
    if (!this.gl || !this.fluidTrailsEnabled || !this.trailProg || w <= 0 || h <= 0) return;
    if (this.trailReady && this.trailW === w && this.trailH === h) return;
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
      this.trailW = w;
      this.trailH = h;
      this.trailReady = true;
    } catch {
      this.trailReady = false;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
  }

  setScrollFormation(floatIndex) {
    if (this.manualFormation !== null) return;
    const clamped = Math.max(0, Math.min(4, floatIndex));
    this.formA = Math.floor(clamped);
    this.formB = Math.min(4, this.formA + 1);
    this.morph = clamped - this.formA;
  }

  setManualFormation(idxOrNull) {
    if (idxOrNull === null || idxOrNull === undefined) {
      this.manualFormation = null;
      return;
    }
    this.manualFormation = Math.max(0, Math.min(17, Number(idxOrNull)));
    this.formA = this.manualFormation;
    this.formB = this.manualFormation;
    this.morph = 0;
  }

  updateCoverPointCloudFromDataUrl(dataUrl) {
    if (!dataUrl || typeof Image === 'undefined' || typeof document === 'undefined') return;
    const img = new Image();
    img.onload = () => {
      const S = 88;
      if (!this._cloudCanvas) {
        this._cloudCanvas = document.createElement('canvas');
        this._cloudCanvas.width = S;
        this._cloudCanvas.height = S;
      }
      const ctx = this._cloudCanvas.getContext('2d', { willReadFrequently: true });
      ctx.clearRect(0, 0, S, S);
      ctx.drawImage(img, 0, 0, S, S);
      const data = ctx.getImageData(0, 0, S, S).data;
      const hits = [];
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const i = (y * S + x) * 4;
          const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
          const luma = 0.299 * r + 0.587 * g + 0.114 * b;
          if (luma < 0.04) continue;
          hits.push(x, y, r, g, b, luma);
        }
      }
      const nHits = Math.floor(hits.length / 6);
      if (!nHits) return;
      const pos = this.cloudPosData;
      const col = this.cloudColData;
      pos.fill(0);
      col.fill(0);
      const count = Math.floor(this.particleCount * 0.74);
      const golden = 0.61803398875;
      for (let i = 0; i < count; i++) {
        const pick = Math.floor(((i * golden) % 1) * nHits) * 6;
        const off = i * 4;
        pos[off + 0] = ((hits[pick] - S * 0.5) / (S * 0.5)) * 1.65;
        pos[off + 1] = ((S * 0.5 - hits[pick + 1]) / (S * 0.5)) * 1.65;
        pos[off + 2] = (hits[pick + 5] - 0.5) * 0.85 + 0.2;
        pos[off + 3] = 1.0;
        col[off + 0] = hits[pick + 2];
        col[off + 1] = hits[pick + 3];
        col[off + 2] = hits[pick + 4];
        col[off + 3] = hits[pick + 5];
      }
      if (this.ready && this.gl && !this.gl.isContextLost()) {
        if (this.cloudPosBuf) {
          this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.cloudPosBuf);
          this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, pos);
        }
        if (this.cloudColBuf) {
          this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.cloudColBuf);
          this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, col);
        }
      }
    };
    img.src = dataUrl;
  }

  setPalette(a, b, c) {
    this.targetPalette = { a: [...a], b: [...b], c: [...c] };
  }

  setAtmosphere(preset) {
    if (!preset) return;
    this.targetSkyTint = [...preset.sky];
    this.season = preset.season || 0;
  }

  setPointer(normX, normY, active = true) {
    const ny = 1.0 - normY;
    const dx = normX - this.mouse.tx;
    const dy = ny - this.mouse.ty;
    if (Math.hypot(dx, dy) > 0.004) {
      this.mouse.lastMoveAt = performance.now();
      this.mouse.dwell = Math.max(0, this.mouse.dwell - 0.14);
    }
    this.mouse.vx = this.mouse.vx * 0.65 + dx * 0.35;
    this.mouse.vy = this.mouse.vy * 0.65 + dy * 0.35;
    this.mouse.tx = normX;
    this.mouse.ty = ny;
    if (active) this.mouse.active = 1.0;
  }

  triggerBurst(clientX, clientY, strength = 1.0) {
    const ndcX = (clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ndcY = 1 - (clientY / Math.max(1, window.innerHeight)) * 2;
    this.bursts[this.burstIdx] = { x: ndcX, y: ndcY, age: 0, strength };
    this.burstIdx = (this.burstIdx + 1) % this.bursts.length;
  }

  beginCharge(clientX, clientY) {
    this.setPointer(clientX / Math.max(1, window.innerWidth), clientY / Math.max(1, window.innerHeight), true);
    this.mouse.charging = true;
  }

  releaseCharge(clientX, clientY) {
    const power = 1.1 + this.mouse.charge * 1.45;
    this.mouse.charging = false;
    this.mouse.charge = 0;
    this.triggerBurst(clientX, clientY, power);
    return power;
  }

  cancelCharge() {
    this.mouse.charging = false;
    this.mouse.charge = 0;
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
    const clean = String(text || '').trim().slice(0, 14);
    if (!clean) {
      this.sculptTargetStrength = 0;
      this.sculptTargetDisperse = 0;
      return;
    }
    if (clean !== this.sculptTextKey && typeof document !== 'undefined') {
      this.sculptTextKey = clean;
      const W = 640, H = 160;
      if (!this._sculptCanvas) {
        this._sculptCanvas = document.createElement('canvas');
        this._sculptCanvas.width = W;
        this._sculptCanvas.height = H;
      }
      const ctx = this._sculptCanvas.getContext('2d', { willReadFrequently: true });
      ctx.clearRect(0, 0, W, H);
      const len = Array.from(clean).length;
      const fs = Math.max(38, Math.min(82, Math.floor((W * 0.88) / Math.max(4, len * 0.98))));
      ctx.font = `800 ${fs}px "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(clean, W / 2, H / 2, W * 0.92);
      const data = ctx.getImageData(0, 0, W, H).data;
      const hits = [];
      for (let y = 0; y < H; y += 2) {
        for (let x = 0; x < W; x += 2) {
          if (data[(y * W + x) * 4 + 3] >= 84) hits.push(x, y);
        }
      }
      const out = this.morphTargetData;
      out.fill(0);
      const hitCount = hits.length >> 1;
      this.sculptHasData = hitCount > 0;
      if (hitCount > 0) {
        const sculptCount = Math.floor(this.particleCount * 0.32);
        const golden = 0.61803398875;
        for (let i = 0; i < sculptCount; i++) {
          const pick = Math.floor(((i * golden) % 1) * hitCount);
          const px = hits[pick * 2];
          const py = hits[pick * 2 + 1];
          const off = i * 4;
          out[off + 0] = ((px - W * 0.5) / (W * 0.5)) * 2.45;
          out[off + 1] = ((H * 0.5 - py) / (H * 0.5)) * 0.64 + 0.58;
          out[off + 2] = 0.45 + ((i % 11) - 5) * 0.015;
          out[off + 3] = 1.0;
        }
      }
      if (this.ready && this.gl && !this.gl.isContextLost() && this.morphTargetBuf) {
        this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.morphTargetBuf);
        this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, out);
      }
      this.sculptStrength = Math.min(this.sculptStrength, 0.14);
      this.sculptDisperse = 0;
    }
    if (!this.sculptHasData) return;
    const p = Math.max(0, Math.min(1, Number(lineProgress) || 0));
    if (p < 0.22) {
      const t = p / 0.22;
      this.sculptTargetStrength = 1 - Math.pow(1 - t, 3);
      this.sculptTargetDisperse = 0;
    } else if (p <= 0.80) {
      this.sculptTargetStrength = 1.0;
      this.sculptTargetDisperse = 0;
    } else {
      const t = (p - 0.80) / 0.20;
      const ease = t * t * (3 - 2 * t);
      this.sculptTargetStrength = Math.max(0, 1 - ease * 0.92);
      this.sculptTargetDisperse = ease;
    }
  }

  render(dt, audio = {}) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.time += safeDt * (0.9 + (audio.energy || 0) * 0.4);

    if (this.fpsGovernor) {
      const gov = this.fpsGovernor.recordFrame(safeDt);
      if (gov.changed) {
        this.activeDrawCount = Math.min(this.particleCount, gov.activeCount);
        this.perfTierLabel = '移动省电降档';
        this.onPerformanceTierChange?.({
          activeDrawCount: this.activeDrawCount,
          tierLabel: this.perfTierLabel,
          fps: gov.fps,
        });
      }
    }

    const gyroLerp = Math.min(1, safeDt * 7.5);
    this.gyro.x += (this.gyro.tx - this.gyro.x) * gyroLerp;
    this.gyro.y += (this.gyro.ty - this.gyro.y) * gyroLerp;

    // Smooth palette & sky transitions
    const lerp = Math.min(1, safeDt * 2.8);
    for (const k of ['a', 'b', 'c']) {
      for (let i = 0; i < 3; i++) {
        this.palette[k][i] += (this.targetPalette[k][i] - this.palette[k][i]) * lerp;
      }
    }
    for (let i = 0; i < 3; i++) {
      this.skyTint[i] += (this.targetSkyTint[i] - this.skyTint[i]) * lerp;
    }

    // Pointer physics + dwell detection (hover still for >380ms -> particles orbit cursor!)
    this.mouse.x += (this.mouse.tx - this.mouse.x) * Math.min(1, safeDt * 11);
    this.mouse.y += (this.mouse.ty - this.mouse.y) * Math.min(1, safeDt * 11);
    this.mouse.vx *= 0.9;
    this.mouse.vy *= 0.9;
    if (this.mouse.charging) {
      this.mouse.active = 1.0;
      this.mouse.charge = Math.min(1.0, this.mouse.charge + safeDt * 0.85);
      this.mouse.dwell = Math.min(1.0, this.mouse.dwell + safeDt * 2.0);
    } else {
      this.mouse.charge = Math.max(0, this.mouse.charge - safeDt * 4.0);
      const idleMs = performance.now() - this.mouse.lastMoveAt;
      if (this.mouse.active > 0.2 && idleMs > 320) {
        this.mouse.dwell = Math.min(1.0, this.mouse.dwell + safeDt * 1.6);
      } else {
        this.mouse.dwell = Math.max(0.0, this.mouse.dwell - safeDt * 2.2);
      }
      this.mouse.active = Math.max(0, this.mouse.active - safeDt * 0.08);
    }

    for (let i = 0; i < 6; i++) {
      const b = this.bursts[i];
      if (b.age >= 0) {
        b.age += safeDt * 1.15;
        if (b.age > 1.0) b.age = -1;
      }
      this.burstFlat[i * 4 + 0] = b.x;
      this.burstFlat[i * 4 + 1] = b.y;
      this.burstFlat[i * 4 + 2] = b.age;
      this.burstFlat[i * 4 + 3] = b.strength;
    }

    if (audio.bins32) {
      for (let i = 0; i < 32; i++) {
        this.spectrum32[i] += (audio.bins32[i] - this.spectrum32[i]) * 0.28;
      }
    } else {
      for (let i = 0; i < 32; i++) this.spectrum32[i] *= 0.94;
    }

    if (!this.ready || !this.gl || this.gl.isContextLost()) {
      this._renderFallback2D(audio);
      return;
    }

    const gl = this.gl;
    const bass = audio.bass || 0;
    const mid = audio.mid || 0;
    const treble = audio.treble || 0;
    const beat = audio.beatPulse || 0;
    const energy = audio.energy || 0;

    // Gravity-well damped-spring breather
    this.gwBass += (bass - this.gwBass) * Math.min(1, safeDt * 6.5);
    if (beat > 0.72) this.gwVel += beat * 0.42;
    const gwAcc = -54 * (this.gwDisp + this.gwBass * 0.22) - 8.2 * this.gwVel;
    this.gwVel = Math.max(-7, Math.min(7, this.gwVel + gwAcc * safeDt));
    this.gwDisp = Math.max(-0.5, Math.min(0.85, this.gwDisp + this.gwVel * safeDt));
    const gwPull = Math.max(0, -this.gwDisp + this.gwBass * 0.26);
    const gwRecoil = Math.max(0, this.gwDisp);

    // Scroll 64x32 spectrogram terrain texture smoothly (~28Hz); only upload to GPU when formation #6 (Terrain) is active!
    const terrainActive = this.formA === 6 || this.formB === 6;
    this.terrainAccum += safeDt;
    if (this.terrainAccum >= 0.036) {
      this.terrainAccum = 0;
      const C = 64, R = 32;
      this.terrainData.copyWithin(C, 0, (R - 1) * C);
      for (let x = 0; x < C; x++) {
        const dist = Math.abs((x / (C - 1)) * 2 - 1);
        const sIdx = Math.min(31, Math.floor(dist * 31));
        const lift = 0.52 + 0.48 * Math.sin(dist * Math.PI * 0.85);
        this.terrainScratch[x] = Math.min(1, (this.spectrum32[sIdx] * lift + beat * 0.22) * 1.25);
      }
      for (let x = 0; x < C; x++) {
        const v = this.terrainScratch[Math.max(0, x - 1)] * 0.22 + this.terrainScratch[x] * 0.56 + this.terrainScratch[Math.min(C - 1, x + 1)] * 0.22;
        this.terrainData[x] = Math.max(0, Math.min(255, Math.round(v * 255)));
      }
      this._terrainTexDirty = true;
    }
    if (terrainActive && this._terrainTexDirty && this.terrainTex) {
      this._terrainTexDirty = false;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.terrainTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 32, gl.RED, gl.UNSIGNED_BYTE, this.terrainData);
    }

    const sLerp = Math.min(1, safeDt * 6.0);
    this.sculptStrength += (this.sculptTargetStrength - this.sculptStrength) * sLerp;
    this.sculptDisperse += (this.sculptTargetDisperse - this.sculptDisperse) * sLerp;

    if (this.fluidTrailsEnabled && this.trailReady && this.trailProg && this.uTrail) {
      const rIdx = this.trailIdx;
      const wIdx = 1 - rIdx;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.trailFbos[wIdx]);
      gl.viewport(0, 0, this.trailW, this.trailH);
      gl.disable(gl.BLEND);
      gl.useProgram(this.trailProg);
      gl.bindVertexArray(this.nebulaVao);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.trailTexs[rIdx]);
      gl.uniform1i(this.uTrail.tex, 1);
      gl.uniform1f(this.uTrail.decay, 0.78);
      if (this.uTrail.prismShift) gl.uniform1f(this.uTrail.prismShift, 0.0);
      if (this.uTrail.bloomLift) gl.uniform1f(this.uTrail.bloomLift, 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this._drawParts(gl, bass, mid, treble, beat, energy, gwPull, gwRecoil);

      const prismShift = Math.min(0.0068, 0.0008 + Math.tanh(beat * 0.85) * 0.0044);
      const bloomLift = Math.min(0.38, 0.12 + Math.tanh(energy * 0.9) * 0.14 + Math.tanh(beat * 0.85) * 0.12);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      this._drawNebula(gl, bass, mid, treble, beat);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(this.trailProg);
      gl.bindVertexArray(this.nebulaVao);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.trailTexs[wIdx]);
      gl.uniform1i(this.uTrail.tex, 1);
      gl.uniform1f(this.uTrail.decay, 1.0);
      if (this.uTrail.prismShift) gl.uniform1f(this.uTrail.prismShift, prismShift);
      if (this.uTrail.bloomLift) gl.uniform1f(this.uTrail.bloomLift, bloomLift);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
      this.trailIdx = wIdx;
    } else {
      this._drawNebula(gl, bass, mid, treble, beat);
      this._drawParts(gl, bass, mid, treble, beat, energy, gwPull, gwRecoil);
    }
  }

  _drawParts(gl, bass, mid, treble, beat, energy, gwPull, gwRecoil) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.partProg);
    gl.bindVertexArray(this.partVao);
    gl.uniform2f(this.uPart.res, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.uPart.time, this.time);
    gl.uniform1f(this.uPart.bass, bass);
    gl.uniform1f(this.uPart.mid, mid);
    gl.uniform1f(this.uPart.treble, treble);
    gl.uniform1f(this.uPart.beat, beat);
    gl.uniform1f(this.uPart.energy, energy);
    gl.uniform1f(this.uPart.formA, this.formA);
    gl.uniform1f(this.uPart.formB, this.formB);
    gl.uniform1f(this.uPart.morph, this.morph);
    gl.uniform2f(this.uPart.mouse, this.mouse.x, this.mouse.y);
    gl.uniform2f(this.uPart.mouseVel, this.mouse.vx, this.mouse.vy);
    gl.uniform1f(this.uPart.mouseOn, this.mouse.active);
    gl.uniform1f(this.uPart.dwell, this.mouse.dwell);
    gl.uniform1f(this.uPart.charge, this.mouse.charge);
    if (this.uPart.gyro) gl.uniform2f(this.uPart.gyro, this.gyro.x, this.gyro.y);
    gl.uniform1f(this.uPart.season, this.season);
    gl.uniform1f(this.uPart.sculptStrength, this.sculptStrength);
    gl.uniform1f(this.uPart.sculptDisperse, this.sculptDisperse);
    gl.uniform1f(this.uPart.gravityPull, gwPull);
    gl.uniform1f(this.uPart.gravityRecoil, gwRecoil);
    if (this.uPart.terrainTex) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.terrainTex);
      gl.uniform1i(this.uPart.terrainTex, 0);
    }
    gl.uniform4fv(this.uPart.bursts, this.burstFlat);
    gl.uniform1fv(this.uPart.spec, this.spectrum32);
    gl.uniform3fv(this.uPart.colA, this.palette.a);
    gl.uniform3fv(this.uPart.colB, this.palette.b);
    gl.uniform3fv(this.uPart.colC, this.palette.c);
    if (this.uPart.densityAlpha) gl.uniform1f(this.uPart.densityAlpha, this.heroProfile.brightnessScale);
    if (this.uPart.pointScale) gl.uniform1f(this.uPart.pointScale, this.heroProfile.pointSizeScale);
    gl.drawArrays(gl.POINTS, 0, Math.min(this.particleCount, this.activeDrawCount));
    gl.bindVertexArray(null);
  }

  _drawNebula(gl, bass, mid, treble, beat) {
    gl.disable(gl.BLEND);
    gl.useProgram(this.nebulaProg);
    gl.bindVertexArray(this.nebulaVao);
    gl.uniform2f(this.uNeb.res, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.uNeb.time, this.time);
    gl.uniform1f(this.uNeb.bass, bass);
    gl.uniform1f(this.uNeb.mid, mid);
    gl.uniform1f(this.uNeb.treble, treble);
    gl.uniform1f(this.uNeb.beat, beat);
    gl.uniform2f(this.uNeb.mouse, this.mouse.x, this.mouse.y);
    gl.uniform1f(this.uNeb.dwell, this.mouse.dwell);
    if (this.uNeb.gyro) gl.uniform2f(this.uNeb.gyro, this.gyro.x, this.gyro.y);
    gl.uniform3fv(this.uNeb.colA, this.palette.a);
    gl.uniform3fv(this.uNeb.colB, this.palette.b);
    gl.uniform3fv(this.uNeb.colC, this.palette.c);
    gl.uniform3fv(this.uNeb.sky, this.skyTint);
    gl.uniform1f(this.uNeb.mobile, this.isMobile ? 1.0 : 0.0);
    if (this.uNeb.dimScale) gl.uniform1f(this.uNeb.dimScale, this.heroProfile.nebulaDimScale);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  _renderFallback2D(audio) {
    if (!this.fallback2d) return;
    const { ctx, pts } = this.fallback2d;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.fillStyle = `rgb(${Math.round(this.skyTint[0] * 255)}, ${Math.round(this.skyTint[1] * 255)}, ${Math.round(this.skyTint[2] * 255)})`;
    ctx.fillRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const [r, g, b] = this.palette.a.map((v) => Math.round(v * 255));
    const drawN = Math.max(24, Math.round(pts.length * this.heroProfile.densityScale));
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(0.75 * this.heroProfile.brightnessScale).toFixed(3)})`;
    for (let i = 0; i < drawN; i++) {
      const p = pts[i];
      const a = p.a + this.time * p.sp * 0.4;
      const rad = p.r * (1 + (audio.beatPulse || 0) * 0.12);
      ctx.fillRect(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad * 0.6, p.sz, p.sz);
    }
  }
}
