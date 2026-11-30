// kb-explainer 的动画引擎。规则：画面只取决于 t（OpenFilm 的唯一规则），这里全是纯函数。
// 页面里的元素只写 data-* 属性，不写脚本；mount() 每帧把它们算出来。属性一览见文件末尾 mount() 的注释。
import { ICONS } from './icons.js';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, p) => a + (b - a) * p;
export const easeOut = (x) => 1 - Math.pow(1 - clamp(x), 3);
export const easeInOut = (x) => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
export const easeIn = (x) => Math.pow(clamp(x), 3);
export const easeOutExpo = (x) => { x = clamp(x); return x === 1 ? 1 : 1 - Math.pow(2, -10 * x); };
export const easeOutBack = (x, c = 1.6) => { x = clamp(x); return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
/** 0 到 1 的进度：从 start 开始，用 dur 秒走完 */
export const prog = (t, start, dur = 0.4) => clamp((t - start) / dur);
/** 固定种子的伪随机数（同一个种子永远得到同一个数） */
export const rand = (seed) => { let x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };

/** 主题的动效 token（theme.css 里的 motion-*.css），读一次 */
let M = null;
export function motion() {
  if (M) return M;
  const cs = getComputedStyle(document.documentElement);
  const n = (k, d) => { const v = parseFloat(cs.getPropertyValue(k)); return Number.isFinite(v) ? v : d; };
  M = { in: n('--m-in', .45), y: n('--m-y', 30), pop: n('--m-pop', .6), back: n('--m-back', 1.4), stagger: n('--m-stagger', .12),
    fx: cs.getPropertyValue('--m-fx').trim().replace(/"/g, '') || 'rise' };
  return M;
}

/** 入场。fx：rise（默认，从一条看不见的基线里升出来）、up（淡入上移）、down、left、right、zoom、blur（虚焦到清晰）、
 *  fade、pop（弹出）、slam（砸下来带震动）。默认值由主题的 --m-fx 决定。 */
export function enter(el, t, start, { dur, fx, y } = {}) {
  const m = motion(); fx ??= m.fx; dur ??= fx === 'slam' ? .3 : fx === 'rise' ? m.in * 1.5 : m.in; y ??= m.y;
  const p = prog(t, start, dur), e = easeOut(p);
  el.style.opacity = String(clamp(p * 1.6));
  el.style.clipPath = '';
  let tx = 0, ty = 0, s = 1, blur = 0;
  if (fx === 'rise') {
    const d = (1 - easeOutExpo(p)) * el.offsetHeight;
    ty = d; el.style.opacity = String(clamp(p * 4));
    el.style.clipPath = d > .5 ? `inset(-30% -10% ${d}px -10%)` : '';
  }
  else if (fx === 'up') ty = (1 - e) * y;
  else if (fx === 'down') ty = -(1 - e) * y;
  else if (fx === 'left') tx = (1 - e) * y * 2;      // 从右往左进
  else if (fx === 'right') tx = -(1 - e) * y * 2;    // 从左往右进
  else if (fx === 'zoom') s = lerp(1.25, 1, e);
  else if (fx === 'blur') { blur = (1 - e) * 24; s = lerp(1.06, 1, e); }
  else if (fx === 'pop') s = lerp(.6, 1, easeOutBack(p, m.back));
  else if (fx === 'slam') {
    s = lerp(2.4, 1, easeIn(p)); blur = (1 - p) * 10; el.style.opacity = String(p > 0 ? 1 : 0);
    const k = prog(t, start + dur, .25); // 落地后 0.25 秒的震动，由 t 决定
    if (k > 0 && k < 1) { const a = (1 - k) * 10; tx += Math.sin(k * 40) * a; ty += Math.cos(k * 33) * a * .6; }
  }
  el.style.translate = `${tx}px ${ty}px`;
  el.style.scale = String(s);
  el.style.filter = blur > .05 ? `blur(${blur}px)` : '';
}
/** 出场：在 end 之前 dur 秒淡出 */
export function leave(el, t, end, { dur = 0.3 } = {}) {
  const p = prog(t, end - dur, dur);
  if (p > 0) el.style.opacity = String(Math.min(Number(el.style.opacity || 1), 1 - p));
}
/** 印章：放大砸下 */
export function stamp(el, t, start, { dur = 0.25, rotate = -8 } = {}) {
  const p = prog(t, start, dur), e = easeOut(p);
  el.style.opacity = String(p > 0 ? 1 : 0);
  el.style.scale = String(1.8 - 0.8 * e);
  el.style.rotate = `${rotate}deg`;
}
/** 划线：0 到 1 的宽度 */
export function strike(el, t, start, { dur = 0.3, linear = false } = {}) { const p = prog(t, start, dur); el.style.setProperty('--strike', String(linear ? p : easeOut(p))); }
/** 数字滚动；sep 加千分位 */
export function countUp(el, t, start, to, { dur = 0.8, from = 0, decimals = 0, sep = false } = {}) {
  const v = from + (to - from) * easeOut(prog(t, start, dur));
  el.textContent = sep ? v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : v.toFixed(decimals);
}
/** 画线：--draw 从 0 到 1；SVG 线条（写 pathLength="1"）同时用虚线偏移画出来 */
export function draw(el, t, start, { dur = .6, linear = false } = {}) {
  const p = prog(t, start, dur), e = linear ? p : easeInOut(p);
  el.style.setProperty('--draw', String(e));
  if (el instanceof SVGGeometryElement) { el.style.strokeDasharray = '1 1'; el.style.strokeDashoffset = String(1 - e); el.style.opacity = p > 0 ? '' : '0'; }
}
/** 长出来：--grow 从 0 到 1，柱子、进度条在 CSS 里用 scale 或 width 读它 */
export function grow(el, t, start, { dur = .7 } = {}) { el.style.setProperty('--grow', String(easeOut(prog(t, start, dur)))); }
/** 打字机：每秒 cps 个字，打字时和打完后光标闪（闪烁也只看 t） */
export function type(el, t, start, full, { cps = 14 } = {}) {
  const n = Math.floor(clamp((t - start) * cps, 0, full.length));
  el.textContent = full.slice(0, n);
  el.dataset.caret = t >= start && (n < full.length || Math.floor(t * 2.2) % 2 === 0) ? 'on' : 'off';
}
/** 乱码解码：从左到右锁定成目标文字 */
const GLYPHS = '01#%&*+=<>/\\[]{}ABCDEFGHJKLMNPQRSTUVWXYZ数据模型算法信号';
export function scramble(el, t, start, full, { dur = .9 } = {}) {
  if (t < start) { el.textContent = ''; return; }
  const p = prog(t, start, dur), lock = Math.floor(p * full.length), tick = Math.floor(t * 20);
  el.textContent = [...full].map((ch, i) => i < lock || ch === ' ' ? ch : GLYPHS[Math.floor(rand(i * 31 + tick) * GLYPHS.length)]).join('');
}
/** 词语轮换：子元素按时间轮流出现，上一个往上滚走 */
export function swap(el, t, times, { dur = .35 } = {}) {
  const kids = [...el.children];
  let cur = -1; times.forEach((s, i) => { if (t >= s) cur = i; });
  kids.forEach((k, i) => {
    let o = 0, y = 0;
    if (i === cur) { const p = easeOut(prog(t, times[i], dur)); o = p; y = (1 - p) * 60; }
    else if (i === cur - 1) { const p = easeOut(prog(t, times[cur], dur)); o = 1 - p; y = -p * 60; }
    k.style.opacity = String(o); k.style.translate = `0 ${y}%`;
  });
}
/** 关键帧变量：data-keys="0: x=960 y=540 s=1; 2.4: x=600 s=2" 在关键帧之间缓动，写成 CSS 变量 --x --y --s */
export function parseKeys(src) {
  return src.split(';').map((s) => s.trim()).filter(Boolean).map((s) => {
    const [time, rest = ''] = s.split(':');
    const vals = {}; rest.trim().split(/\s+/).filter(Boolean).forEach((kv) => { const [k, v] = kv.split('='); vals[k] = Number(v); });
    return { t: Number(time), vals };
  }).sort((a, b) => a.t - b.t);
}
export function keys(el, t, frames, { dur = .8 } = {}) {
  const state = {};
  for (const f of frames) for (const k in f.vals) if (!(k in state)) state[k] = f.vals[k];
  for (let i = 1; i < frames.length; i++) {
    const f = frames[i], d = Number(el.dataset.dur) || dur, p = easeInOut(prog(t, f.t, d));
    for (const k in f.vals) { const prev = valueBefore(frames, i, k, state[k]); state[k] = lerp(prev, f.vals[k], p); }
    if (t < f.t) break;
  }
  for (const k in state) el.style.setProperty(`--${k}`, String(state[k]));
}
function valueBefore(frames, i, k, d) { for (let j = i - 1; j >= 0; j--) if (k in frames[j].vals) return frames[j].vals[k]; return d; }
/** 沿路径走：元素的中心沿 SVG path 移动，p 为 0 到 1 */
export function along(el, path, p) {
  const L = path.getTotalLength(), pt = path.getPointAtLength(L * clamp(p)), pt2 = path.getPointAtLength(Math.min(L, L * clamp(p) + 1));
  el.style.left = `${pt.x}px`; el.style.top = `${pt.y}px`;
  if (el.hasAttribute('data-turn')) el.style.rotate = `${Math.atan2(pt2.y - pt.y, pt2.x - pt.x)}rad`;
}
/** 胶片颗粒：每 1/12 秒换一次噪点种子，由 t 决定 */
export function grain(el, t) { const turb = el.querySelector('feTurbulence'); if (turb) turb.setAttribute('seed', String(Math.floor(t * 12) % 97)); }

/** 等字体和图片都加载完再开始画 */
// 中文字体是按字切片按需下载的：先把页面里所有字（含还没出场的、SVG 里的）的切片都要下来，第一帧才不会缺字
const preloadGlyphs = () => {
  const text = document.body.textContent.replace(/\s+/g, '');
  const cs = getComputedStyle(document.documentElement);
  const fams = ['--f-display', '--f-body', '--f-label', '--f-num', '--f-mono'].map((k) => cs.getPropertyValue(k).trim()).filter(Boolean);
  return Promise.all([...new Set(fams)].flatMap((f) => ['400', '500', '600', '700', '900'].map((w) => document.fonts.load(`${w} 40px ${f}`, text).catch(() => null))));
};
export const ready = () => Promise.all([preloadGlyphs().then(() => document.fonts.ready),
  ...[...document.images].map((img) => img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; }))]);

/** 单行锚点放不下时缩小字号。只在字体加载后算一次，不随 t 变化，所以不影响确定性。
 *  量的是文字本身的宽度（临时设成 max-content），scale、translate 这些不影响它。 */
export function fit(el) {
  el.style.whiteSpace = 'nowrap';
  const cs = getComputedStyle(el);
  const max = Number(el.dataset.fit) || el.parentElement.clientWidth - parseFloat(cs.marginLeft) - parseFloat(cs.marginRight);
  const keep = el.style.width; el.style.width = 'max-content';
  const w = el.offsetWidth; el.style.width = keep;
  if (!max || w <= max) return;
  const size = parseFloat(cs.fontSize);
  el.style.fontSize = `${Math.max(size * 0.6, size * max / w).toFixed(1)}px`;
}

/** 把 data-split 的文字拆成一个个 span（按字或按词），供 data-stagger 逐个入场 */
function split(el) {
  const mode = el.dataset.split || 'char', text = el.textContent;
  const parts = mode === 'word' ? text.split(/(\s+)/) : [...text];
  el.textContent = '';
  for (const p of parts) { const s = document.createElement('span'); s.textContent = p; s.style.display = 'inline-block'; if (/^\s+$/.test(p)) s.style.whiteSpace = 'pre'; else s.dataset.kid = ''; el.append(s); }
}

/**
 * 通用驱动：页面里的元素只写属性，不写脚本。时间都是页面自己的秒数，按配音的逐词时间戳来定。
 *   data-in="0.6"            0.6 秒入场；data-fx 选入场方式：rise（默认，主题可改）up down left right zoom blur fade pop slam
 *   data-pop                 等于 data-fx="pop"（v0.1 写法）
 *   data-instant             第 0 帧就完整显示（开头页用，平台常拿首帧做封面）；可以再配 data-out
 *   data-out="3.2"           3.2 秒前淡出
 *   data-stagger="0.5"       写在父元素上：子元素从 0.5 秒起依次入场，间隔 data-step（默认用主题的 --m-stagger）
 *   data-split="char|word"   把文字拆成单字或单词，常和 data-stagger 一起用
 *   data-stamp="2.1"         2.1 秒砸下的印章
 *   data-strike="1.4"        1.4 秒划掉（元素需带 class="kb-strike"）
 *   data-draw="1.0"          画线：SVG 线条（pathLength="1"）从头画到尾；.kb-mark 色块从左刷开
 *   data-grow="1.0"          长出来：设 --grow 0→1，柱状图、进度条用
 *   data-count="1.0" data-to="99.5" data-decimals="1" data-from="0" data-sep   数字滚动
 *   data-type="0.5" data-cps="14"   打字机（原文就写在元素里）
 *   data-scramble="0.5"      乱码解码成原文
 *   data-swap="0.5,1.4,2.3"  词语轮换：子元素按这些时间轮流出现
 *   data-keys="0: x=0 s=1; 2: x=300 s=1.4"   关键帧 CSS 变量（镜头推拉、聚光灯移动、示意图状态）
 *   data-steps="1.2,2.4"     状态机：过了第几个时间，元素就带 data-at="1"、"2"，CSS 按它切状态
 *   data-path="1.0" data-along="#p1"   沿 SVG 路径走（路径坐标按页面像素写）；data-turn 让它跟着转向
 *   data-icon="brain"        填入线性图标（icons.js 里的名字）
 *   data-dur="3.4"           改上面任一动作的时长（秒）；data-linear 让划线、画线匀速
 *   data-push / data-push="1.04,1.12"  实拍画框缓推：整镜匀速从第一个比例放大到第二个（设 --push）
 *   data-fit / data-fit="720"  单行锚点：不折行，放不下就缩小字号（宽度默认取父元素减去自身左右 margin，最多缩到 60%）
 * 页面的 film.duration 写在 <body data-duration="5">。
 *
 * mount(extra)：要在 data-* 之外加一点自定义动画（天平偏转、摆锤、图片缓推）时传一个函数，
 * 每帧在内置动作算完之后调用 extra(t)。它也只能用 t 算画面，可以用本文件导出的 lerp、prog、easeOut 这些纯函数。
 *   mount((t) => { arm.style.rotate = `${lerp(0, -8, easeInOut(prog(t, 1.2, .8)))}deg`; });
 */
export function mount(extra) {
  const els = (sel) => [...document.querySelectorAll(sel)];
  const num = (el, k) => Number(el.dataset[k]);
  const dur = (el, opts = {}) => (el.dataset.dur ? { ...opts, dur: Number(el.dataset.dur) } : opts);
  const list = (s) => s.split(',').map(Number);

  for (const el of els('[data-icon]')) el.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[el.dataset.icon] || ''}</svg>`;
  for (const el of els('[data-split]')) split(el);
  for (const el of els('[data-stagger]')) {
    const start = num(el, 'stagger'), step = el.dataset.step ? num(el, 'step') : motion().stagger;
    const kids = el.hasAttribute('data-split') ? [...el.querySelectorAll('[data-kid]')] : [...el.children];
    kids.forEach((k, i) => { if (!k.hasAttribute('data-in')) k.dataset.in = String(+(start + i * step).toFixed(3)); if (el.dataset.fx && !k.dataset.fx) k.dataset.fx = el.dataset.fx; });
  }
  const texts = new Map();
  for (const el of els('[data-type],[data-scramble]')) texts.set(el, el.textContent);

  const ins = els('[data-in]'), stamps = els('[data-stamp]'), strikes = els('[data-strike]'), counts = els('[data-count]');
  const draws = els('[data-draw]'), grows = els('[data-grow]'), types = els('[data-type]'), scrambles = els('[data-scramble]');
  const swaps = els('[data-swap]'), keyed = els('[data-keys]').map((el) => [el, parseKeys(el.dataset.keys)]);
  const steps = els('[data-steps]'), paths = els('[data-path]'), grains = els('[data-grain]');
  const instant = els('[data-instant]');
  const outs = els('[data-out]'), outOnly = outs.filter((el) => !el.hasAttribute('data-in') && !el.hasAttribute('data-stamp'));
  const fits = els('[data-fit]'), pushes = els('[data-push]');
  const total = Number(document.body.dataset.duration) || 5;
  window.film = {
    duration: Number(document.body.dataset.duration) || undefined,
    ready: ready().then(() => { for (const el of fits) fit(el); }),
    frame(t) {
      for (const el of outOnly) el.style.opacity = '1';
      for (const el of instant) { el.style.opacity = '1'; el.style.translate = '0 0'; el.style.scale = '1'; }
      for (const el of ins) enter(el, t, num(el, 'in'), dur(el, { fx: el.dataset.fx || (el.hasAttribute('data-pop') ? 'pop' : undefined) }));
      for (const el of stamps) stamp(el, t, num(el, 'stamp'), dur(el));
      for (const el of strikes) strike(el, t, num(el, 'strike'), dur(el, { linear: el.hasAttribute('data-linear') }));
      for (const el of draws) draw(el, t, num(el, 'draw'), dur(el, { linear: el.hasAttribute('data-linear') }));
      for (const el of grows) grow(el, t, num(el, 'grow'), dur(el));
      for (const el of counts) countUp(el, t, num(el, 'count'), num(el, 'to'), dur(el, { decimals: num(el, 'decimals') || 0, from: num(el, 'from') || 0, sep: el.hasAttribute('data-sep') }));
      for (const el of types) type(el, t, num(el, 'type'), texts.get(el), { cps: num(el, 'cps') || 14 });
      for (const el of scrambles) scramble(el, t, num(el, 'scramble'), texts.get(el), dur(el));
      for (const el of swaps) swap(el, t, list(el.dataset.swap), dur(el));
      for (const [el, frames] of keyed) keys(el, t, frames);
      for (const el of steps) { const at = list(el.dataset.steps).filter((s) => t >= s).length; el.dataset.at = String(at); }
      for (const el of paths) { const p = document.querySelector(el.dataset.along); if (p) along(el, p, (el.hasAttribute('data-linear') ? (x) => x : easeInOut)(prog(t, num(el, 'path'), Number(el.dataset.dur) || 1.2))); }
      for (const el of grains) grain(el, t);
      for (const el of pushes) { const [a = 1.04, b = 1.12] = el.dataset.push ? list(el.dataset.push) : []; el.style.setProperty('--push', lerp(a, b, clamp(t / total)).toFixed(4)); }
      for (const el of outs) leave(el, t, num(el, 'out'), dur(el));
      if (typeof extra === 'function') extra(t);
    },
  };
  return window.film;
}
