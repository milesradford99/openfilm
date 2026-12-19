/* 生成场景的公共工具：种子随机数、一维噪声、离屏画布、循环周期。
   场景页的约定：
   - 画面只由 t 决定；所有运动都以 data-loop 秒为周期（默认 24），第 0 秒和第 loop 秒是同一张画面，
     所以同一个场景可以无缝循环成任意时长（以后的白噪音长视频直接复用）。
   - data-seed 换一个数就是另一种排布（雨滴、雪花、山形）。
   - 场景没有自己的 duration：在 film.html 里用 #t=0,秒数 说它放多久。 */

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** 平滑的一维值噪声，返回 [-1, 1]，period 可选（让噪声首尾相接） */
export function noise1(seed, size = 256) {
  const r = rng(seed);
  const v = Array.from({ length: size }, () => r() * 2 - 1);
  return (x) => {
    const i = Math.floor(x), f = x - i, a = v[((i % size) + size) % size], b = v[(((i + 1) % size) + size) % size];
    const s = f * f * (3 - 2 * f);
    return a + (b - a) * s;
  };
}

/** 分形噪声：几层不同频率叠加 */
export function fbm(seed, octaves = 4) {
  const ns = Array.from({ length: octaves }, (_, i) => noise1(seed * 31 + i * 7));
  return (x) => { let s = 0, amp = 1, f = 1, norm = 0; for (const n of ns) { s += n(x * f) * amp; norm += amp; amp *= 0.5; f *= 2.03; } return s / norm; };
}

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

/** 把一张画布模糊后返回新画布；大半径先缩小再模糊，省时间 */
export function blurred(src, radius, scale = 0.25) {
  const w = src.width * scale, h = src.height * scale;
  const small = canvas(w, h), sx = small.getContext('2d');
  sx.filter = `blur(${radius * scale}px)`;
  sx.drawImage(src, -radius * scale * 2, -radius * scale * 2, w + radius * scale * 4, h + radius * scale * 4);
  const out = canvas(src.width, src.height), ox = out.getContext('2d');
  ox.imageSmoothingQuality = 'high';
  ox.drawImage(small, 0, 0, src.width, src.height);
  return out;
}

/** 胶片颗粒：一张静态噪点图，按帧换偏移 */
export function grain(w, h, seed, amount = 18) {
  const c = canvas(w / 2, h / 2), x = c.getContext('2d');
  const img = x.createImageData(c.width, c.height), r = rng(seed);
  for (let i = 0; i < img.data.length; i += 4) { const v = 128 + (r() - 0.5) * 2 * amount; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
  x.putImageData(img, 0, 0);
  return c;
}

export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
export const mod = (a, n) => ((a % n) + n) % n;

/** 读主题里的 R G B token，返回 [r, g, b] */
export function rgbToken(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim().split(/[\s,]+/).map(Number);
  return v.length >= 3 && v.every(Number.isFinite) ? v.slice(0, 3) : fallback;
}

/** 场景页的标准接线：建一张铺满舞台的画布，setup 里做一次性的准备，draw(ctx, t) 每帧画一张 */
export function scene({ setup, draw }) {
  const root = document.querySelector('[data-scene]') || document.body;
  const D = root.dataset;
  const W = Math.round(innerWidth), H = Math.round(innerHeight);
  const c = canvas(W, H);
  c.style.cssText = 'position:absolute;inset:0;width:100vw;height:100vh;display:block';
  root.append(c);
  const ctx = c.getContext('2d');
  const env = { W, H, D, loop: Number(D.loop || 24), seed: Number(D.seed || 1), layer: D.layer || 'all', unit: Math.min(W, H) / 1080 };
  let ready = false;
  window.film = {
    ready: (async () => { await document.fonts?.ready; await setup(env); ready = true; draw(ctx, 0, env); })(),
    frame(t) { if (ready) draw(ctx, t, env); },
  };
}
