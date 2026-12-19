/* 从项目的画面页里读出诗句页（含 .vp-poem 的页面）：每行的字、哪句是重点、时间参数。
   只认 poem.html / line.html 这种写法，不做完整的 HTML 解析。 */
import fs from 'node:fs/promises';
import path from 'node:path';

const decode = (s) => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

export function parsePoemPage(html) {
  const body = html.replace(/<!--[\s\S]*?-->/g, '');
  const main = body.match(/<main[^>]*class="[^"]*\bvp-poem\b[^"]*"([^>]*)>/);
  if (!main) return null;
  const attrs = {};
  for (const m of main[0].matchAll(/data-([\w-]+)(?:="([^"]*)")?/g)) attrs[camel(m[1])] = m[2] ?? '';
  const lines = [];
  for (const m of body.matchAll(/<p\s+class="vp-line"([^>]*)>([\s\S]*?)<\/p>/g)) {
    lines.push({ accent: /\bdata-accent\b/.test(m[1]), chars: [...decode(m[2]).replace(/\s+/g, '')] });
  }
  const title = decode(body.match(/class="vp-title"[^>]*>([\s\S]*?)</)?.[1] ?? '');
  const author = decode(body.match(/class="vp-author"[^>]*>([\s\S]*?)</)?.[1] ?? '');
  const seal = decode(body.match(/class="vp-seal[^"]*"[^>]*>([\s\S]*?)</)?.[1] ?? '');
  return { attrs, lines, title, author, seal };
}

/** 项目根目录和 scenes/ 里的所有诗句页 */
export async function linesOfProject(dir) {
  const out = [];
  for (const sub of ['.', 'scenes']) {
    const d = path.join(dir, sub);
    let names = [];
    try { names = await fs.readdir(d); } catch { continue; }
    for (const n of names.filter((n) => n.endsWith('.html'))) {
      const file = path.join(d, n);
      const p = parsePoemPage(await fs.readFile(file, 'utf8'));
      if (p) out.push({ file, ...p });
    }
  }
  return out;
}

/** 诗句页的时间表（和画面里 vp.js 算的一致）：读笔画数据，调 templates/vp-timeline.js */
export async function planOfPage(file, page) {
  const { plan, medianLength, extendMedian, DEFAULTS } = await import(new URL('../../templates/vp-timeline.js', import.meta.url));
  const PUNCT = /[，。、；：？！“”‘’「」『』《》（）〈〉—…·,.;:?!()\s]/;
  const strokesDir = path.join(path.dirname(file), page.attrs.strokes || '../assets/strokes/');
  const lines = [];
  for (const l of page.lines) {
    const chars = [];
    for (const c of l.chars) {
      if (PUNCT.test(c) || page.attrs.reveal === 'ink') { chars.push(null); continue; }
      try { const j = JSON.parse(await fs.readFile(path.join(strokesDir, `${c}.json`), 'utf8')); chars.push({ strokes: j.medians.map((m) => medianLength(extendMedian(m))) }); }
      catch { chars.push(null); }
    }
    lines.push({ accent: l.accent, chars });
  }
  const o = { mode: page.attrs.reveal === 'ink' ? 'ink' : 'write' };
  for (const k of Object.keys(DEFAULTS)) if (page.attrs[k] != null && page.attrs[k] !== '') o[k] = Number(page.attrs[k]);
  const p = plan(lines, o);
  const want = Number(page.attrs.duration);
  if (want > p.duration) { p.fadeAt += want - p.duration; p.duration = want; }
  return p;
}
