#!/usr/bin/env node
/* 给视觉诗生成声音：全部由代码合成，没有任何外部素材，没有授权问题。
   用法：
     node ambience.mjs <项目文件夹> --scene rain|snow|ink [--page scenes/poem.html] [--duration 秒] [--music qin] [--seed 1]
   输出到 <项目>/assets/audio/：
     ambience.wav  环境声底（雨声 / 风雪 / 江风水声），首尾淡入淡出
     brush.wav     笔声：每一笔一下，和画面上的笔画同一张时间表（读 --page 指的诗句页）；最后有一声盖章
     music.wav     （可选，--music qin）稀疏的五声音阶拨弦，像远处有人弹琴
   film.html 里三条各放一条声音轨，音量用 openfilm film look --loudness=-16 --apply 一次调好。 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { SR, rng, biquad, pink, brown, slow, reverb, stereo, fade, level, rmsDb, writeWav } from './lib/dsp.mjs';
import { parsePoemPage, planOfPage } from './lib/poem-pages.mjs';

const { strokeEvents } = await import(new URL('../templates/vp-timeline.js', import.meta.url));

const argv = process.argv.slice(2);
const dir = argv.find((a, i) => !a.startsWith('--') && !(argv[i - 1] || '').startsWith('--'));
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
if (!dir) { console.error('用法：node ambience.mjs <项目文件夹> --scene rain|snow|ink [--page scenes/poem.html] [--duration 秒] [--music qin] [--seed 1]'); process.exit(2); }
const sceneName = opt('scene', 'rain');
const seed = Number(opt('seed', 1));
const pagePath = opt('page');

// 1. 时间表：从诗句页算出每一笔的时间（和 vp.js 用同一份 vp-timeline.js）
let p = null, look = 'plain', hasSeal = false;
if (pagePath) {
  const page = parsePoemPage(await fs.readFile(path.join(dir, pagePath), 'utf8'));
  if (!page) throw new Error(`${pagePath} 里没有 .vp-poem`);
  look = page.attrs.look || 'plain';
  hasSeal = !!page.seal;
  p = await planOfPage(path.join(dir, pagePath), page);
}
const duration = Number(opt('duration', p ? p.duration : 30));
const out = path.join(dir, 'assets', 'audio');
await fs.mkdir(out, { recursive: true });

// 2. 环境声
function rain(seconds) {
  const r = rng(seed * 11 + 1), buf = stereo(seconds), [L, R] = buf, n = L.length;
  const pkL = pink(r), pkR = pink(r), bw = brown(r);
  const lpL = biquad('lowpass', 5200, 0.6), lpR = biquad('lowpass', 5200, 0.6), hpL = biquad('highpass', 180), hpR = biquad('highpass', 180), rum = biquad('lowpass', 140, 0.7);
  const gust = slow(r, 0.12);
  for (let i = 0; i < n; i++) {
    const g = 0.72 + 0.28 * gust(i / SR), b = rum(bw()) * 0.5;
    L[i] = hpL(lpL(pkL())) * g + b; R[i] = hpR(lpR(pkR())) * g + b;
  }
  // 打在玻璃和窗台上的雨点：很多很短的“嗒”，随机落在左右
  const tick = (t0, amp, fc, pan, len) => {
    const bp = biquad('bandpass', fc, 1.4), s0 = Math.round(t0 * SR), m = Math.round(len * SR);
    for (let k = 0; k < m && s0 + k < n; k++) { const e = Math.exp(-k / (m / 5)); const v = bp(r() * 2 - 1) * e * amp; L[s0 + k] += v * (1 - pan); R[s0 + k] += v * pan; }
  };
  for (let t = 0; t < seconds; t += -Math.log(1 - r()) / 55) tick(t, 0.25 + r() * 0.6, 1500 + r() * 5000, r(), 0.004 + r() * 0.01);
  // 偶尔一滴大水珠落在窗台：短促的“叮”
  for (let t = 1 + r() * 2; t < seconds; t += 1.2 + r() * 2.8) {
    const f0 = 900 + r() * 1300, s0 = Math.round(t * SR), m = Math.round(0.09 * SR), pan = 0.2 + r() * 0.6, amp = 0.05 + r() * 0.06;
    let ph = 0;
    for (let k = 0; k < m && s0 + k < n; k++) { const f = f0 * (1 + 0.5 * Math.exp(-k / (0.006 * SR))); ph += (2 * Math.PI * f) / SR; const v = Math.sin(ph) * Math.exp(-k / (0.018 * SR)) * amp; L[s0 + k] += v * (1 - pan); R[s0 + k] += v * pan; }
  }
  return buf;
}

function snow(seconds) {
  const r = rng(seed * 13 + 2), buf = stereo(seconds), [L, R] = buf, n = L.length;
  const bwL = brown(r), bwR = brown(r), pkL = pink(r), pkR = pink(r);
  const g1 = slow(r, 0.07), g2 = slow(r, 0.11), sweep = slow(r, 0.05);
  let bpL = biquad('bandpass', 500, 0.7), bpR = biquad('bandpass', 520, 0.7);
  const lp = biquad('lowpass', 900, 0.7), lp2 = biquad('lowpass', 900, 0.7);
  for (let i = 0; i < n; i++) {
    if (i % 480 === 0) { const f = 280 + 600 * sweep(i / SR); bpL = biquad('bandpass', f, 0.7); bpR = biquad('bandpass', f * 1.07, 0.7); }
    const gl = 0.25 + 0.75 * g1(i / SR) ** 2, gr = 0.25 + 0.75 * g2(i / SR) ** 2;
    L[i] = (lp(bwL()) * 0.6 + bpL(pkL()) * 1.6) * gl; R[i] = (lp2(bwR()) * 0.6 + bpR(pkR()) * 1.6) * gr;
  }
  return buf;
}

function ink(seconds) {
  const r = rng(seed * 17 + 3), buf = stereo(seconds), [L, R] = buf, n = L.length;
  const bwL = brown(r), bwR = brown(r), pkL = pink(r), pkR = pink(r);
  const lpL = biquad('lowpass', 420, 0.7), lpR = biquad('lowpass', 420, 0.7), air = biquad('bandpass', 700, 0.5), air2 = biquad('bandpass', 760, 0.5);
  const lap = slow(r, 0.35), lap2 = slow(r, 0.31), wind = slow(r, 0.06);
  for (let i = 0; i < n; i++) {
    const t = i / SR, w = 0.3 + 0.7 * wind(t) ** 2;
    L[i] = lpL(bwL()) * (0.3 + 0.7 * lap(t) ** 3) + air(pkL()) * 0.5 * w; // 江水拍岸 + 江风
    R[i] = lpR(bwR()) * (0.3 + 0.7 * lap2(t) ** 3) + air2(pkR()) * 0.5 * w;
  }
  return buf;
}

// 3. 笔声：每一笔是一段带通噪声，长短和画面上的笔画一致；最后一声盖章
function brush(seconds, events, sealAt) {
  const r = rng(seed * 19 + 4), buf = stereo(seconds), [L, R] = buf, n = L.length;
  const glass = look === 'glass';
  for (const e of events) {
    const fc = (glass ? 1400 : 2600) * (0.8 + r() * 0.5), bp = biquad('bandpass', fc, 0.9), hp = biquad('highpass', 500);
    const s0 = Math.round(e.t0 * SR), m = Math.round((e.t1 - e.t0 + 0.06) * SR), atk = 0.012 * SR, rel = 0.07 * SR;
    const amp = (e.kind === 'ink' ? 0.25 : 0.6 + r() * 0.4) * (e.accent ? 1.1 : 1), tex = slow(r, 40), pan = 0.42 + r() * 0.16;
    for (let k = 0; k < m && s0 + k < n; k++) {
      const env = Math.min(1, k / atk) * Math.min(1, (m - k) / rel) * (0.7 + 0.3 * Math.sin((Math.PI * k) / m));
      const v = hp(bp(r() * 2 - 1)) * env * amp * (0.5 + 0.5 * tex(k / SR));
      L[s0 + k] += v * (1 - pan) * 2; R[s0 + k] += v * pan * 2;
    }
  }
  if (sealAt != null) { // 盖章：一声闷响
    const s0 = Math.round(sealAt * SR), m = Math.round(0.35 * SR), lp = biquad('lowpass', 700);
    let ph = 0;
    for (let k = 0; k < m && s0 + k < n; k++) {
      ph += (2 * Math.PI * (52 + 40 * Math.exp(-k / (0.03 * SR)))) / SR;
      const v = Math.sin(ph) * Math.exp(-k / (0.07 * SR)) * 0.9 + lp(r() * 2 - 1) * Math.exp(-k / (0.012 * SR)) * 0.5;
      L[s0 + k] += v; R[s0 + k] += v;
    }
  }
  return buf;
}

// 4. 琴：Karplus-Strong 拨弦，羽调五声音阶，稀疏地弹，带混响
function qin(seconds, startAt = 1, endAt = seconds - 2) {
  const r = rng(seed * 23 + 5), buf = stereo(seconds), [L, R] = buf, n = L.length;
  const scale = [110, 130.81, 146.83, 164.81, 196, 220, 261.63, 293.66, 329.63]; // A2 C3 D3 E3 G3 A3 C4 D4 E4
  const dry = new Float32Array(n);
  const pluck = (t0, f, amp) => {
    const N = Math.round(SR / f), line = new Float32Array(N), lp = biquad('lowpass', 1800);
    for (let i = 0; i < N; i++) line[i] = lp(r() * 2 - 1);
    const s0 = Math.round(t0 * SR), m = Math.round(4.5 * SR);
    let j = 0;
    for (let k = 0; k < m && s0 + k < n; k++) { const a = line[j], b = line[(j + 1) % N]; line[j] = (a + b) * 0.5 * 0.9985; dry[s0 + k] += a * amp; j = (j + 1) % N; }
  };
  let t = startAt, idx = 4 + Math.floor(r() * 3);
  while (t < endAt) {
    idx = Math.max(0, Math.min(scale.length - 1, idx + [-2, -1, -1, 1, 1, 2, 0][Math.floor(r() * 7)]));
    pluck(t, scale[idx], 0.5 + r() * 0.3);
    if (r() < 0.25) pluck(t + 0.04, scale[idx] * (r() < 0.5 ? 2 : 1.5), 0.25); // 偶尔带一个八度或五度
    t += 1.6 + r() * 2.2;
  }
  const body = biquad('peak', 180, 1, 4), rv = reverb({ wet: 0.38 });
  for (let i = 0; i < n; i++) { const [a, b] = rv(body(dry[i])); L[i] = a; R[i] = b; }
  return buf;
}

const gens = { rain, snow, ink };
if (!gens[sceneName]) throw new Error(`没有这个场景声：${sceneName}（可选 rain / snow / ink）`);
const amb = gens[sceneName](duration);
fade(amb, 1.2, Math.min(2.5, duration / 6));
level(amb, -23); // 三条声音的相对电平：环境声为底，琴低 2 dB，笔声低 11 dB，只是细节
await writeWav(path.join(out, 'ambience.wav'), amb);
console.log(`环境声（${sceneName}）${duration}s → assets/audio/ambience.wav（RMS ${rmsDb(amb).toFixed(1)} dBFS）`);

if (p && (strokeEvents(p).some((e) => e.kind === 'stroke') || hasSeal)) {
  const ev = strokeEvents(p).filter((e) => e.kind === 'stroke'); // 晕染显字没有笔声
  const br = brush(duration, ev, hasSeal ? p.sealAt : null);
  level(br, -34);
  await writeWav(path.join(out, 'brush.wav'), br);
  console.log(`笔声：${ev.length} 笔${hasSeal ? `，盖章在 ${p.sealAt.toFixed(2)}s` : ''} → assets/audio/brush.wav`);
  console.log(`诗句页时长 ${p.duration}s（写完 ${p.writeEnd.toFixed(2)}s，淡出从 ${p.fadeAt.toFixed(2)}s 开始）`);
}
if (opt('music') === 'qin') {
  const m = qin(duration, 0.8, duration - 3);
  fade(m, 0.5, 2.5);
  level(m, -25);
  await writeWav(path.join(out, 'music.wav'), m);
  console.log('琴声 → assets/audio/music.wav');
}
