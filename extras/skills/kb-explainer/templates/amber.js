// kb-explainer 的动画小工具。规则：画面只取决于 t（OpenFilm 的唯一规则），这里全是纯函数。
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const easeOut = (x) => 1 - Math.pow(1 - clamp(x), 3);
export const easeOutBack = (x) => { x = clamp(x); const c = 1.6; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
/** 0 到 1 的进度：从 start 开始，用 dur 秒走完 */
export const prog = (t, start, dur = 0.4) => clamp((t - start) / dur);

/** 元素入场：淡入加上移（或缩放弹出）。在 frame(t) 里每帧调用。 */
export function enter(el, t, start, { dur = 0.4, y = 30, scale = 1, back = false } = {}) {
  const p = prog(t, start, dur), e = back ? easeOutBack(p) : easeOut(p);
  el.style.opacity = String(clamp(p * 1.6));
  el.style.translate = `0 ${(1 - e) * y}px`;
  el.style.scale = String(scale === 1 ? 1 : scale + (1 - scale) * e);
}
/** 元素出场：在 end 之前 dur 秒淡出 */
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
/** 数字滚动 */
export function countUp(el, t, start, to, { dur = 0.8, from = 0, decimals = 0 } = {}) {
  const v = from + (to - from) * easeOut(prog(t, start, dur));
  el.textContent = v.toFixed(decimals);
}
/** 等字体和图片都加载完再开始画 */
export const ready = () => Promise.all([document.fonts.ready,
  ...[...document.images].map((img) => img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; }))]);

/**
 * 通用驱动：页面里的元素只写属性，不写脚本。
 *   data-in="0.6"        0.6 秒淡入上移；data-pop 加上就是弹出
 *   data-instant         第 0 帧就完整显示（开头页用，平台常拿首帧做封面）；可以再配 data-out
 *   data-out="3.2"       3.2 秒前淡出
 *   data-stamp="2.1"     2.1 秒砸下的印章
 *   data-strike="1.4"    1.4 秒划掉（元素需带 class="kb-strike"）
 *   data-count="1.0" data-to="99.5" data-decimals="1"   数字滚动
 *   data-dur="3.4"      可选，改上面任一动作的时长（秒）；data-linear 让划线匀速（时间轴主线要和节点同步时用）
 * 页面的 film.duration 写在 <body data-duration="5">。时间都按配音的逐词时间戳来定。
 */
export function mount() {
  const els = (sel) => [...document.querySelectorAll(sel)];
  const num = (el, k) => Number(el.dataset[k]);
  /* data-dur 改时长；没写就用各函数的默认值 */
  const dur = (el, opts = {}) => (el.dataset.dur ? { ...opts, dur: Number(el.dataset.dur) } : opts);
  /* 元素只查一次；每帧只算样式 */
  const ins = els('[data-in]'), stamps = els('[data-stamp]'), strikes = els('[data-strike]'), counts = els('[data-count]');
  const instant = els('[data-instant]');
  const outs = els('[data-out]'), outOnly = outs.filter((el) => !el.hasAttribute('data-in') && !el.hasAttribute('data-stamp'));
  window.film = {
    duration: Number(document.body.dataset.duration) || undefined,
    ready: ready(),
    frame(t) {
      /* 只写了 data-out 的元素先回到不透明，往回拖时间轴也画出同一帧 */
      for (const el of outOnly) el.style.opacity = '1';
      for (const el of instant) { el.style.opacity = '1'; el.style.translate = '0 0'; el.style.scale = '1'; }
      for (const el of ins) enter(el, t, num(el, 'in'), dur(el, el.hasAttribute('data-pop') ? { y: 0, scale: .6, back: true } : {}));
      for (const el of stamps) stamp(el, t, num(el, 'stamp'), dur(el));
      for (const el of strikes) strike(el, t, num(el, 'strike'), dur(el, { linear: el.hasAttribute('data-linear') }));
      for (const el of counts) countUp(el, t, num(el, 'count'), num(el, 'to'), dur(el, { decimals: num(el, 'decimals') || 0 }));
      for (const el of outs) leave(el, t, num(el, 'out'), dur(el));
    },
  };
}
