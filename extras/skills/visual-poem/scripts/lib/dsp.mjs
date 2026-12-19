/* 极简的声音合成工具：种子随机数、噪声、双二阶滤波、混响、写 WAV。没有任何依赖。 */
import fs from 'node:fs/promises';

export const SR = 48000;

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** RBJ 双二阶滤波器；type: lowpass | highpass | bandpass | peak */
export function biquad(type, freq, q = 0.707, gainDb = 0) {
  const w = (2 * Math.PI * freq) / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = 10 ** (gainDb / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lowpass') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'highpass') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'bandpass') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => { const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
}

/** 粉红噪声（Paul Kellet 近似） */
export function pink(r) {
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  return () => {
    const w = r() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
    const out = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926;
    return out * 0.11;
  };
}

/** 棕噪声（积分白噪声，带一点泄漏） */
export function brown(r) { let y = 0; return () => { y = (y + 0.02 * (r() * 2 - 1)) / 1.02; return y * 3.5; }; }

/** 平滑的慢变化（阵风、起伏），返回 [0, 1]，rate 为每秒变化次数 */
export function slow(r, rate) {
  const pts = Array.from({ length: 4096 }, () => r());
  return (t) => { const x = t * rate, i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return pts[i % 4096] + (pts[(i + 1) % 4096] - pts[i % 4096]) * s; };
}

/** Freeverb 风格的简单混响（单声道进，立体声出） */
export function reverb({ room = 0.84, damp = 0.3, wet = 0.3 } = {}) {
  const combs = [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116], aps = [225, 556, 441, 341];
  const mk = (spread) => {
    const cs = combs.map((n) => ({ buf: new Float32Array(Math.round((n + spread) * SR / 44100)), i: 0, f: 0 }));
    const as = aps.map((n) => ({ buf: new Float32Array(Math.round((n + spread) * SR / 44100)), i: 0 }));
    return (x) => {
      let out = 0;
      for (const c of cs) { const y = c.buf[c.i]; c.f = y * (1 - damp) + c.f * damp; c.buf[c.i] = x + c.f * room; c.i = (c.i + 1) % c.buf.length; out += y; }
      for (const a of as) { const b = a.buf[a.i]; const y = -out + b; a.buf[a.i] = out + b * 0.5; a.i = (a.i + 1) % a.buf.length; out = y; }
      return out * 0.03;
    };
  };
  const L = mk(0), R = mk(23);
  return (x) => [x * (1 - wet) + L(x) * wet * 6, x * (1 - wet) + R(x) * wet * 6];
}

export function stereo(seconds) { const n = Math.ceil(seconds * SR); return [new Float32Array(n), new Float32Array(n)]; }

/** 首尾淡入淡出 */
export function fade([L, R], inS, outS) {
  const n = L.length, a = Math.round(inS * SR), b = Math.round(outS * SR);
  for (let i = 0; i < n; i++) {
    let g = 1;
    if (i < a) g = Math.sin((i / a) * Math.PI / 2) ** 2;
    if (i > n - b) g = Math.min(g, Math.sin(((n - i) / b) * Math.PI / 2) ** 2);
    L[i] *= g; R[i] *= g;
  }
}

/** 按峰值归一化到 peakDb（dBFS） */
export function normalize([L, R], peakDb = -3) {
  let m = 1e-9;
  for (let i = 0; i < L.length; i++) m = Math.max(m, Math.abs(L[i]), Math.abs(R[i]));
  const g = 10 ** (peakDb / 20) / m;
  for (let i = 0; i < L.length; i++) { L[i] *= g; R[i] *= g; }
}

/** 按 RMS 归一化到 rmsDb（dBFS），峰值不超过 -1 dBFS：几条声音各自按这个对好，film.html 里音量都写 1 就是一份合适的混音 */
export function level(buf, targetRms) {
  const [L, R] = buf;
  let s = 0, m = 1e-9;
  for (let i = 0; i < L.length; i++) { s += L[i] * L[i] + R[i] * R[i]; m = Math.max(m, Math.abs(L[i]), Math.abs(R[i])); }
  const rms = Math.sqrt(s / (2 * L.length)) + 1e-12;
  const g = Math.min(10 ** (targetRms / 20) / rms, 10 ** (-1 / 20) / m);
  for (let i = 0; i < L.length; i++) { L[i] *= g; R[i] *= g; }
}

/** 粗略的响度（未加权 RMS，dBFS），只用来在日志里给个参考 */
export function rmsDb([L, R]) { let s = 0; for (let i = 0; i < L.length; i++) s += L[i] * L[i] + R[i] * R[i]; return 10 * Math.log10(s / (2 * L.length) + 1e-12); }

export async function writeWav(file, [L, R]) {
  const n = L.length, buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767))), 44 + i * 4);
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(R[i] * 32767))), 46 + i * 4);
  }
  await fs.writeFile(file, buf);
}
