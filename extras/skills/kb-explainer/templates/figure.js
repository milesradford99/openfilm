// 人物骨架：用 SVG 画的扁平小人，关节由代码驱动，画面只取决于 t。
// 一个人 = 一棵关节树（髋 → 躯干 → 颈 → 头；肩 → 上臂 → 前臂 → 手；髋 → 大腿 → 小腿）。
// 动作写成“姿势关键帧”：在关键帧之间缓动插值；走路是程序生成的步态。
// 颜色全部来自主题 token，换主题人物跟着变。用法见 references/characters.md。
import { clamp, easeInOut, lerp } from './kb.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.append(e);
  return e;
};

/** 关节角度（度）。正数的含义：body 向前倾、head 向前低头、ua 上臂向前抬、fa 前臂向前弯、th 大腿向前抬、sh 小腿向后弯。
 *  y：髋部离地高度的变化（坐下、跪下时往下沉，正数往下）。look：眼珠左右（-1 到 1，1 是朝前）。brow：眉毛（-1 皱眉担心，0 平，1 挑眉）。 */
export const POSES = {
  stand:   { body: 0, head: 0, uaL: 4, faL: 8, uaR: -4, faR: 8, thL: 2, shL: 2, thR: -2, shR: 2, y: 0 },
  sit:     { body: -6, head: 0, uaL: 10, faL: 40, uaR: 14, faR: 50, thL: 88, shL: 88, thR: 84, shR: 84, y: 92 },
  sitPhone:{ body: 4, head: 22, uaL: 20, faL: 70, uaR: 26, faR: 86, thL: 88, shL: 88, thR: 84, shR: 84, y: 92 },
  sitFlip: { body: -4, head: 4, uaL: 10, faL: 40, uaR: 8, faR: 60, thL: 88, shL: 88, thR: 84, shR: 84, y: 92 },
  shrug:   { body: -2, head: -10, uaL: 6, faL: 96, uaR: 10, faR: 100, thL: 2, shL: 2, thR: -2, shR: 2, y: 0 },
  think:   { body: 2, head: 10, uaL: 8, faL: 12, uaR: 30, faR: 128, thL: 2, shL: 2, thR: -2, shR: 2, y: 0 },
  reach:   { body: 10, head: 6, uaL: 4, faL: 8, uaR: 82, faR: 10, thL: 4, shL: 4, thR: -4, shR: 4, y: 0 },
  hold:    { body: 0, head: 14, uaL: 4, faL: 8, uaR: 34, faR: 96, thL: 2, shL: 2, thR: -2, shR: 2, y: 0 },
  kneel:   { body: 0, head: -8, uaL: 30, faL: 60, uaR: 52, faR: 40, thL: 90, shL: 90, thR: -8, shR: 96, y: 70 },
  cuffed:  { body: 6, head: 18, uaL: -20, faL: 60, uaR: -20, faR: 60, thL: 2, shL: 2, thR: -2, shR: 2, y: 0 },
  climb:   { body: 30, head: -4, uaL: 70, faL: 20, uaR: 100, faR: 30, thL: 70, shL: 90, thR: -10, shR: 20, y: 30 },
};
const KEYS = ['body', 'head', 'uaL', 'faL', 'uaR', 'faR', 'thL', 'shL', 'thR', 'shR', 'y', 'look', 'brow'];

const SIZE = { torso: 150, neck: 14, head: 44, ua: 74, fa: 70, th: 96, sh: 92, shoulder: 132, armW: 22, legW: 28 };

/** 外观：hair 发型（short 短发、bun 丸子头、none）；top 上衣、legs 裤子的颜色写 CSS 颜色（用 token）；acc 是否戴面具等。 */
export function makeFigure(parent, { id, hair = 'short', top = 'var(--fig-top)', legs = 'var(--fig-legs)', skin = 'var(--fig-skin)', mask = false } = {}) {
  const root = el('g', { id, class: 'fig' }, parent);
  const hip = el('g', {}, root);
  // 每段肢体先画一圈底色描边，再画本色，近侧胳膊压在身上时也分得清
  const OL = 'rgb(var(--ink-rgb))';
  const limb = (p, len, w, color) => { el('line', { x1: 0, y1: 0, x2: 0, y2: len, stroke: OL, 'stroke-width': w + 7, 'stroke-linecap': 'round' }, p); return el('line', { x1: 0, y1: 0, x2: 0, y2: len, stroke: color, 'stroke-width': w, 'stroke-linecap': 'round' }, p); };
  // 远侧的腿和胳膊先画（在身体后面），颜色略暗
  const far = `color-mix(in srgb, ${legs} 78%, rgb(var(--ink-rgb)))`;
  const farTop = `color-mix(in srgb, ${top} 78%, rgb(var(--ink-rgb)))`;
  const farSkin = `color-mix(in srgb, ${skin} 78%, rgb(var(--ink-rgb)))`;
  const thL = el('g', {}, hip); limb(thL, SIZE.th, SIZE.legW, far);
  const shL = el('g', { transform: `translate(0 ${SIZE.th})` }, thL); limb(shL, SIZE.sh, SIZE.legW, far);
  el('path', { d: `M -10 ${SIZE.sh - 6} h 40 a 10 10 0 0 1 0 14 h -40 z`, fill: far }, shL);
  const torso = el('g', {}, hip);
  const uaL = el('g', { transform: `translate(0 ${-SIZE.shoulder})` }, torso); limb(uaL, SIZE.ua, SIZE.armW, farTop);
  const faL = el('g', { transform: `translate(0 ${SIZE.ua})` }, uaL); limb(faL, SIZE.fa, SIZE.armW, farSkin);
  const thR = el('g', {}, hip); limb(thR, SIZE.th, SIZE.legW, legs);
  const shR = el('g', { transform: `translate(0 ${SIZE.th})` }, thR); limb(shR, SIZE.sh, SIZE.legW, legs);
  el('path', { d: `M -10 ${SIZE.sh - 6} h 40 a 10 10 0 0 1 0 14 h -40 z`, fill: legs }, shR);
  hip.append(torso); // 躯干压在远侧肢体上面、近侧腿下面也行：这里让躯干在近侧腿之上
  el('rect', { x: -38, y: -SIZE.torso - 10, width: 76, height: SIZE.torso + 22, rx: 34, fill: top, stroke: OL, 'stroke-width': 3.5 }, torso);
  const head = el('g', { transform: `translate(0 ${-SIZE.torso - SIZE.neck})` }, torso);
  el('rect', { x: -9, y: -6, width: 18, height: SIZE.neck + 10, fill: skin }, head);
  const face = el('g', { transform: `translate(4 ${-SIZE.head + 4})` }, head);
  if (hair === 'bun') el('circle', { cx: -30, cy: -38, r: 20, fill: 'var(--fig-hair)' }, face);
  el('circle', { cx: 0, cy: 0, r: SIZE.head, fill: skin, stroke: OL, 'stroke-width': 3.5 }, face);
  if (hair === 'short') el('path', { d: 'M -46 -2 C -50 -40 -20 -56 6 -50 C 30 -46 46 -32 44 -14 C 30 -24 6 -26 -16 -22 C -26 -18 -34 -8 -38 6 Z', fill: 'var(--fig-hair)' }, face);
  if (hair === 'bun') el('path', { d: 'M -46 6 C -52 -36 -18 -56 10 -48 C 34 -42 46 -24 42 -8 C 22 -22 -6 -26 -26 -16 C -36 -8 -40 4 -40 14 Z', fill: 'var(--fig-hair)' }, face);
  if (mask) el('rect', { x: -6, y: -14, width: 54, height: 18, rx: 8, fill: 'rgb(var(--ink-rgb))' }, face);
  const eyes = el('g', {}, face);
  const eyeA = el('ellipse', { cx: 14, cy: -4, rx: 4.5, ry: 6, fill: mask ? 'var(--c-text)' : 'rgb(var(--ink-rgb))' }, eyes);
  const eyeB = el('ellipse', { cx: 32, cy: -4, rx: 4, ry: 5.5, fill: mask ? 'var(--c-text)' : 'rgb(var(--ink-rgb))' }, eyes);
  const brows = el('g', {}, face);
  const browA = el('line', { x1: 6, y1: -18, x2: 20, y2: -18, stroke: 'rgb(var(--ink-rgb))', 'stroke-width': 3.5, 'stroke-linecap': 'round' }, brows);
  const browB = el('line', { x1: 26, y1: -17, x2: 38, y2: -17, stroke: 'rgb(var(--ink-rgb))', 'stroke-width': 3.5, 'stroke-linecap': 'round' }, brows);
  const uaR = el('g', { transform: `translate(0 ${-SIZE.shoulder})` }, torso); limb(uaR, SIZE.ua, SIZE.armW, top);
  const faR = el('g', { transform: `translate(0 ${SIZE.ua})` }, uaR); limb(faR, SIZE.fa, SIZE.armW, skin);
  const handR = el('g', { transform: `translate(0 ${SIZE.fa})` }, faR);
  const handL = el('g', { transform: `translate(0 ${SIZE.fa})` }, faL);
  const parts = { root, hip, torso, head, face, eyes, thL, shL, thR, shR, uaL, faL, uaR, faR };

  return {
    root, handR, handL, face,
    /** 每帧调用：pose 是角度表；x、y 是脚底中心在舞台上的位置；facing 1 朝右、-1 朝左；s 缩放 */
    set(p, { x = 0, y = 0, facing = 1, s = 1, blink = 0 } = {}) {
      const g = (k) => p[k] ?? 0;
      const legH = SIZE.th + SIZE.sh;
      root.setAttribute('transform', `translate(${x} ${y}) scale(${s * facing} ${s})`);
      hip.setAttribute('transform', `translate(0 ${-legH + g('y')})`);
      torso.setAttribute('transform', `rotate(${g('body')})`);
      head.setAttribute('transform', `translate(0 ${-SIZE.torso - SIZE.neck}) rotate(${g('head')})`);
      const rot = (e, base, a) => e.setAttribute('transform', `${base} rotate(${a})`);
      rot(parts.thL, '', -g('thL')); rot(parts.thR, '', -g('thR'));
      rot(parts.shL, `translate(0 ${SIZE.th})`, g('shL')); rot(parts.shR, `translate(0 ${SIZE.th})`, g('shR'));
      rot(parts.uaL, `translate(0 ${-SIZE.shoulder})`, -g('uaL')); rot(parts.uaR, `translate(0 ${-SIZE.shoulder})`, -g('uaR'));
      rot(parts.faL, `translate(0 ${SIZE.ua})`, -g('faL')); rot(parts.faR, `translate(0 ${SIZE.ua})`, -g('faR'));
      const lk = clamp(g('look'), -1, 1) * 6;
      eyes.setAttribute('transform', `translate(${lk + 22} -4) scale(1 ${(1 - 0.9 * blink).toFixed(3)}) translate(-22 4)`);
      const b = g('brow');
      browA.setAttribute('transform', `translate(0 ${-b * 4}) rotate(${b < 0 ? 14 * b : 0} 13 -18)`);
      browB.setAttribute('transform', `translate(0 ${-b * 4}) rotate(${b < 0 ? -14 * b : 0} 32 -17)`);
    },
  };
}

/** 姿势插值：keys = [[t, 姿势名或角度表, 过渡秒数?], …]，在每个关键帧开始用 dur 秒缓动到它 */
export function poseAt(t, keys, dur = 0.45) {
  const resolve = (p) => (typeof p === 'string' ? POSES[p] : Array.isArray(p) ? Object.assign({}, ...p.map(resolve)) : { ...(POSES[p.from] || {}), ...p });
  let cur = { ...resolve(keys[0][1]) };
  for (let i = 1; i < keys.length; i++) {
    const [kt, kp, kd = dur] = keys[i];
    if (t <= kt) break;
    const e = easeInOut(clamp((t - kt) / kd));
    const nx = resolve(kp);
    const out = { ...cur };
    for (const k of KEYS) if (k in nx || k in cur) out[k] = lerp(cur[k] ?? 0, nx[k] ?? cur[k] ?? 0, e);
    cur = out;
  }
  return cur;
}

/** 数值关键帧：[[t, 值, 过渡秒数?], …] */
export function valAt(t, keys, dur = 0.6) {
  let v = keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [kt, kv, kd = dur] = keys[i];
    if (t <= kt) break;
    v = lerp(v, kv, easeInOut(clamp((t - kt) / kd)));
  }
  return v;
}

/** 走路：在 [t0, t1] 里从 x0 走到 x1，返回 { x, pose } ；步频 stride 秒一步 */
export function walk(t, t0, t1, x0, x1, base = POSES.stand, stride = 0.5) {
  const p = clamp((t - t0) / (t1 - t0));
  const x = lerp(x0, x1, p);
  if (p <= 0 || p >= 1) return { x, pose: { ...base }, walking: false };
  const ph = ((t - t0) / stride) * Math.PI;
  const s = Math.sin(ph), c = Math.cos(ph);
  return { x, walking: true, pose: { ...base,
    thL: 24 * s, thR: -24 * s, shL: 8 + 22 * Math.max(0, -c), shR: 8 + 22 * Math.max(0, c),
    uaL: -20 * s, uaR: 20 * s, faL: 14, faR: 14, body: 3, y: -4 * Math.abs(c) + 4 } };
}

/** 眨眼：每隔 period 秒眨一次，返回 0 到 1 */
export const blinkAt = (t, period = 3.3, offset = 0) => { const k = ((t + offset) % period) / period; return k < 0.04 ? Math.sin((k / 0.04) * Math.PI) : 0; };
/** 呼吸：微小的起伏，叠加在 body 上 */
export const breathe = (t, amp = 1.2, offset = 0) => Math.sin((t + offset) * 2.2) * amp;
