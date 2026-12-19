/* 视觉诗的诗句层：把 .vp-line 里的字变成一笔一笔写出来的字（或晕染显出来的字），画面只由 t 决定。
   用法见 poem.html / line.html。笔画数据放在项目的 assets/strokes/<字>.json（scripts/strokes.mjs 下载）。 */
import { plan, medianLength, extendMedian, DEFAULTS } from './vp-timeline.js';

const root = document.querySelector('.vp-poem');
const D = root.dataset;
const base = D.strokes || '../assets/strokes/';
const mode = D.reveal === 'ink' ? 'ink' : 'write';
const look = D.look || 'plain';
const PUNCT = /[，。、；：？！“”‘’「」『』《》（）〈〉—…·,.;:?!()\s]/;
const SVGNS = 'http://www.w3.org/2000/svg';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const brush = (p) => p * 0.55 + 0.45 * (0.5 - 0.5 * Math.cos(Math.PI * p)); // 起笔收笔略慢
function rng(seed) { // mulberry32：同一个种子永远同一串数
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const cssNum = (name, fallback) => { const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)); return Number.isFinite(v) ? v : fallback; };

function options() {
  const o = { mode };
  for (const k of Object.keys(DEFAULTS)) if (D[k] != null && D[k] !== '') o[k] = Number(D[k]);
  return o;
}

async function loadStroke(ch) {
  try { const r = await fetch(base + encodeURIComponent(ch) + '.json'); return r.ok ? await r.json() : null; } catch { return null; }
}

function filters() {
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.style.position = 'absolute';
  svg.innerHTML = `
    <filter id="vp-ink-rough" x="-8%" y="-8%" width="116%" height="116%">
      <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="5" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="16" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <filter id="vp-seal-rough" x="-6%" y="-6%" width="112%" height="112%">
      <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="1" seed="7" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -7 0 0 0 4.4" result="m"/>
      <feComposite in="SourceGraphic" in2="m" operator="in" result="s"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="11" result="w"/>
      <feDisplacementMap in="s" in2="w" scale="5" xChannelSelector="R" yChannelSelector="G"/>
    </filter>`;
  document.body.prepend(svg);
}

let uid = 0;
function glyphSvg(data) {
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', '0 0 1024 1024');
  const id = `vp${uid++}`;
  const strokes = data.medians.map((m, i) => {
    const pts = extendMedian(m);
    return { d: 'M' + pts.map((p) => p.join(' ')).join(' L'), len: medianLength(pts), outline: data.strokes[i] };
  });
  svg.innerHTML = `<defs>${strokes.map((s, i) => `<clipPath id="${id}c${i}"><path d="${s.outline}"/></clipPath>`).join('')}</defs>
    <g transform="translate(0 900) scale(1 -1)">
      <g class="halo">${strokes.map((s) => `<path d="${s.d}" stroke-width="150" stroke-dasharray="${s.len} ${s.len}" stroke-dashoffset="${s.len}" opacity="0"/>`).join('')}</g>
      <g class="core">${strokes.map((s, i) => `<path d="${s.d}" clip-path="url(#${id}c${i})" stroke-width="210" stroke-dasharray="${s.len} ${s.len}" stroke-dashoffset="${s.len}" opacity="0"/>`).join('')}</g>
    </g>`;
  return { svg, lens: strokes.map((s) => s.len), core: [...svg.querySelectorAll('.core path')], halo: [...svg.querySelectorAll('.halo path')], haloG: svg.querySelector('.halo') };
}

const state = { ready: false };

async function build() {
  filters();
  const lineEls = [...root.querySelectorAll('.vp-line')];
  const texts = lineEls.map((el) => [...el.textContent.replace(/\s+/g, '')]);
  const need = mode === 'write' ? [...new Set(texts.flat().filter((c) => !PUNCT.test(c)))] : [];
  const data = Object.fromEntries(await Promise.all(need.map(async (c) => [c, await loadStroke(c)])));
  const missing = need.filter((c) => !data[c]);
  if (missing.length) console.warn(`[visual-poem] 没有笔画数据，改用晕染显字：${missing.join('')}（运行 scripts/strokes.mjs 下载）`);

  const r = rng(Number(D.seed || 7));
  const lines = lineEls.map((el, li) => {
    el.setAttribute('aria-label', texts[li].join(''));
    el.textContent = '';
    const chars = texts[li].map((ch) => {
      const span = document.createElement('span');
      span.className = 'vp-ch' + (PUNCT.test(ch) ? ' punct' : '');
      const d = data[ch];
      const c = { span, ch };
      if (d) { const g = glyphSvg(d); span.append(g.svg); Object.assign(c, g); }
      else { const t = document.createElement('span'); t.className = 'vp-glyph'; t.textContent = ch; span.append(t); c.text = t; t.style.opacity = '0'; }
      if (look === 'glass' && !PUNCT.test(ch) && r() < 0.2) { // 玻璃上的字，有些会往下淌
        const drip = document.createElementNS(SVGNS, 'svg');
        drip.setAttribute('class', 'vp-drip'); drip.setAttribute('viewBox', '0 0 100 100');
        drip.setAttribute('width', '100%'); drip.setAttribute('height', '100%');
        const x = 30 + r() * 40;
        drip.innerHTML = `<line x1="${x}" y1="90" x2="${x}" y2="90" stroke-width="${1.4 + r() * 1}" opacity=".32"/><circle cx="${x}" cy="90" r="0" opacity=".5"/>`;
        span.append(drip);
        c.drip = { el: drip, line: drip.firstElementChild, dot: drip.lastElementChild, delay: 0.6 + r() * 2.2, len: 14 + r() * 50, tau: 2.5 + r() * 3.5, r: 2.2 + r() * 1.4 };
      }
      el.append(span);
      return c;
    });
    return { el, chars, accent: el.hasAttribute('data-accent') };
  });

  const p = plan(lines.map((l) => ({ accent: l.accent, chars: l.chars.map((c) => (c.lens ? { strokes: c.lens } : null)) })), options());
  const want = Number(D.duration);
  if (want > p.duration) { const extra = want - p.duration; p.fadeAt += extra; p.duration = want; }
  Object.assign(state, { lines, p, seal: root.querySelector('.vp-seal'), head: root.querySelector('.vp-head'), anyAccent: lines.some((l) => l.accent),
    halo: cssNum('--halo', 0.34), dry: cssNum('--halo-dry', 0.06), ready: true });
  window.vpPlan = p; // 调试和外部脚本可读
  window.film.duration = p.duration;
}

function frame(t) {
  if (!state.ready) return;
  const { lines, p, seal, halo, dry } = state;
  const dim = state.anyAccent ? smooth((t - p.sealAt) / 1.4) : 0;
  lines.forEach((l, li) => {
    l.el.style.opacity = String(l.accent ? 1 : 1 - 0.5 * dim);
    l.chars.forEach((c, ci) => {
      const pc = p.lines[li].chars[ci];
      if (c.core) {
        pc.strokes.forEach((s, si) => {
          const q = brush(clamp((t - s.t0) / (s.t1 - s.t0)));
          const off = c.lens[si] * (1 - q);
          const on = q > 0 ? '1' : '0';
          c.core[si].setAttribute('stroke-dashoffset', off); c.core[si].setAttribute('opacity', on);
          c.halo[si].setAttribute('stroke-dashoffset', off); c.halo[si].setAttribute('opacity', on);
        });
        // 墨刚落下时晕得深，写完后慢慢收干
        const h = t < pc.t0 ? 0 : t < pc.t1 ? halo : dry + (halo - dry) * Math.exp(-(t - pc.t1) / 0.9);
        c.haloG.style.opacity = String(h);
      } else if (c.text) {
        const q = clamp((t - pc.t0) / (pc.t1 - pc.t0));
        const e = smooth(q);
        c.text.style.opacity = String(e);
        c.text.style.filter = q >= 1 ? 'none' : `blur(${((1 - e) ** 2 * 0.14).toFixed(4)}em)`;
        c.text.style.transform = `scale(${(1 + 0.08 * (1 - e)).toFixed(4)})`;
      }
      if (c.drip) {
        const ts = pc.t1 + c.drip.delay;
        const g = t < ts ? 0 : 1 - Math.exp(-(t - ts) / c.drip.tau);
        const y2 = 90 + c.drip.len * g;
        c.drip.line.setAttribute('y2', y2.toFixed(2));
        c.drip.dot.setAttribute('cy', y2.toFixed(2));
        c.drip.dot.setAttribute('r', g > 0 ? (c.drip.r * (0.6 + 0.4 * g)).toFixed(2) : '0');
      }
    });
  });
  if (seal) {
    const q = clamp((t - p.sealAt) / 0.22);
    seal.style.opacity = String(q > 0 ? 0.25 + 0.75 * q : 0);
    seal.style.transform = `scale(${(1.28 - 0.28 * smooth(q)).toFixed(4)}) rotate(-2deg)`;
  }
  root.style.opacity = String(1 - smooth((t - p.fadeAt) / p.options.outro));
}

window.film = {
  frame,
  ready: (async () => { await document.fonts.ready; await build(); frame(0); })(),
};
