// Aether Pulse (v2.2.4) — Harman-Target Headphone & Speaker AutoEQ Compensation Profiles
// 5-band parametric EQ compensation curves mapped to AudioEngine bands [60Hz, 230Hz, 910Hz, 3.6kHz, 14kHz].

export const HEADPHONE_AUTOEQ_PROFILES = {
  off: {
    id: 'off',
    label: '关闭校准',
    gains: [0, 0, 0, 0, 0],
    desc: '不应用设备声学补偿',
  },
  airpods_pro: {
    id: 'airpods_pro',
    label: 'AirPods Pro 2',
    gains: [1.5, -1.0, 0.5, 1.5, 2.5],
    desc: '哈曼曲线校准：收紧中低频并提亮高频空气感',
  },
  sony_xm5: {
    id: 'sony_xm5',
    label: 'Sony XM4/5 祛闷',
    gains: [-1.5, -3.5, 0.5, 2.5, 2.0],
    desc: '削减 Sony 头戴式 230Hz 闷糊感，还原通透人声与细节',
  },
  hd600: {
    id: 'hd600',
    label: '开放式大耳补低',
    gains: [4.0, 1.0, -0.5, 0.5, 1.0],
    desc: '补偿 HD600/开放式监听耳机极低频下潜不足',
  },
  laptop_speakers: {
    id: 'laptop_speakers',
    label: '轻薄本外放',
    gains: [-2.0, 3.0, 1.0, 2.5, 1.5],
    desc: '滤除小喇叭无效超低频失真，增强中低频厚实度与人声清晰度',
  },
  car_cabin: {
    id: 'car_cabin',
    label: '车载抗路噪',
    gains: [3.5, -1.5, 1.0, 3.0, 2.0],
    desc: '行车环境下补偿低频弹性与 3.6kHz 人声穿透力',
  },
};

export function resolveAutoEqProfile(id = 'off') {
  return HEADPHONE_AUTOEQ_PROFILES[id] || HEADPHONE_AUTOEQ_PROFILES.off;
}

/**
 * Blend an AutoEQ compensation curve safely with user EQ gains while clamping every band to [-12, +12] dB.
 */
export function blendAutoEqWithUserEq(userGains = [0, 0, 0, 0, 0], profileId = 'off', strength = 1.0) {
  const prof = resolveAutoEqProfile(profileId);
  const rawStrength = Number(strength);
  const w = Math.max(0, Math.min(1, Number.isFinite(rawStrength) ? rawStrength : 1));
  const out = [];
  for (let i = 0; i < 5; i++) {
    const rawBase = Number(userGains?.[i]);
    const base = Number.isFinite(rawBase) ? rawBase : 0;
    const comp = (prof.gains[i] || 0) * w;
    const clamped = Math.max(-12, Math.min(12, Math.round((base + comp) * 2) / 2));
    out.push(clamped);
  }
  return out;
}
