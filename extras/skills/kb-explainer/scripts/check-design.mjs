#!/usr/bin/env node
// 设计系统体检：node extras/skills/kb-explainer/scripts/check-design.mjs [templates 文件夹 | 项目文件夹]
// 新加主题或组件后跑一遍，保证“换主题只改 theme.css”这件事一直成立：
//   1. 每个 palette-*.css、type-*.css、motion-*.css 都定义了契约里的全部 token；
//   2. 组件页只用 token：不写死颜色（#hex、rgb(数字)）和字体名；
//   3. 组件页加载 kb.css 和 kb.js，写了 data-duration（遮罩除外）；
//   4. 页面里用到的图标名在 icons.js 里都有；
//   5. 每页最后一个动作之后留够停留时间（见 holdFor），观众来得及看。
// 传项目文件夹（里面有 film.html 和 scenes/）时，先按上面检查 scenes/，再查项目本身：
//   6. film.html 里 .kb-bg 的滤镜和 scenes/theme.css 选的配色的 --bg-filter 一致（换主题后常忘改）；
//   7. film.html 里没有手写 <track kind="captions">（Studio 会按 .vtt 自动加字幕轨，手写会叠出两层）；
//   8. film.html 里每个 <iframe src="scenes/…#t=in,out"> 的 out 不超过该页的 data-duration（否则后半段动画会被截断卡住），且 src 不带 ? 查询参数。
// 没问题时什么都不打印、退出码 0；有问题逐条列出、退出码 1。
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** token 契约：主题文件必须提供的变量。组件只能依赖这些和 kb.css 里的版式 token。 */
export const CONTRACT = {
  palette: ['--palette', '--ink-rgb', '--accent-rgb', '--c-accent', '--c-text', '--c-dim', '--c-faint', '--c-warn', '--c-ok',
    '--big-fill', '--card-bg', '--card-line', '--mask-tint', '--mask-top', '--mask-mid', '--mask-bottom', '--vignette', '--grain', '--bg-filter'],
  type: ['--type', '--f-display', '--f-body', '--f-label', '--f-mono', '--f-num', '--w-display', '--w-num', '--display-track', '--display-scale'],
  motion: ['--m-fx', '--m-in', '--m-y', '--m-pop', '--m-back', '--m-stagger'],
};
/** 最后一个动作开始后至少停留多久：2 秒；短于 5 秒的镜头留 40%（砸字这类短镜头） */
export const holdFor = (duration) => Math.min(2, duration * 0.4);
const ACTIONS = ['in', 'stamp', 'strike', 'draw', 'grow', 'count', 'type', 'scramble', 'path'];
/** 页面里最晚开始的动作时间（data-stagger 按子元素个数估不出来，不算在内） */
export function lastAction(html) {
  let last = 0;
  for (const a of ACTIONS) for (const m of html.matchAll(new RegExp(`data-${a}="([\\d.]+)"`, 'g'))) last = Math.max(last, Number(m[1]));
  for (const a of ['swap', 'steps']) for (const m of html.matchAll(new RegExp(`data-${a}="([\\d.,\\s]+)"`, 'g'))) last = Math.max(last, ...m[1].split(',').map(Number));
  return last;
}

/** 可以写死颜色的文件：遮罩（只用 token，但保留检查豁免以便以后加滤镜）和设计系统本身 */
const RAW_OK = new Set(['mask.html']);

export function checkDesign(dir) {
  const problems = [];
  const themes = join(dir, 'themes');
  for (const f of readdirSync(themes).filter((f) => f.endsWith('.css'))) {
    const kind = f.split('-')[0];
    const need = CONTRACT[kind];
    if (!need) { problems.push(`themes/${f}：文件名要以 palette-、type- 或 motion- 开头`); continue; }
    const css = readFileSync(join(themes, f), 'utf8');
    for (const t of need) if (!new RegExp(`${t}\\s*:`).test(css)) problems.push(`themes/${f}：缺少 ${t}`);
  }
  const icons = readFileSync(join(dir, 'icons.js'), 'utf8');
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.html'))) {
    const html = readFileSync(join(dir, f), 'utf8');
    if (!html.includes('href="kb.css"')) problems.push(`${f}：没有加载 kb.css`);
    if (!/from '\.\/kb\.js'/.test(html)) problems.push(`${f}：没有从 ./kb.js 引入 mount`);
    const dm = html.match(/<body[^>]*data-duration="([\d.]+)"/);
    if (f !== 'mask.html' && !dm) problems.push(`${f}：<body> 缺少 data-duration`);
    if (dm) {
      const d = Number(dm[1]), last = lastAction(html), hold = holdFor(d);
      if (last > d - hold + 1e-6) problems.push(`${f}：最后一个动作在 ${last} 秒，离切镜只剩 ${+(d - last).toFixed(2)} 秒，至少留 ${+hold.toFixed(2)} 秒（把动作提前到意群开头，或加长这一镜）`);
    }
    const style = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n') + [...html.matchAll(/style="([^"]*)"/g)].map((m) => m[1]).join('\n');
    if (!RAW_OK.has(f)) {
      for (const m of style.matchAll(/(?<!url\()#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d/g)) problems.push(`${f}：写死了颜色 ${m[0]}…，改用 token（var(--c-…)）`);
      for (const m of style.matchAll(/font-family:\s*(?!var\()["']?[A-Za-z]/g)) problems.push(`${f}：写死了字体 ${m[0]}…，改用 var(--f-…)`);
    }
    for (const m of html.matchAll(/data-icon="([\w-]+)"/g)) if (!icons.includes(`"${m[1]}":`)) problems.push(`${f}：icons.js 里没有图标 ${m[1]}`);
  }
  return problems;
}

const norm = (s) => s.replace(/\s+/g, ' ').replace(/\s*;?\s*$/, '').trim();

/** 查项目：film.html 和 scenes/ 是否配套 */
export function checkProject(dir) {
  const problems = checkDesign(join(dir, 'scenes')).map((p) => `scenes/${p}`);
  const film = readFileSync(join(dir, 'film.html'), 'utf8');
  if (/<track[^>]*kind=["']?captions/.test(film)) problems.push('film.html：手写了 <track kind="captions">，删掉它，Studio 会按配音的 .vtt 自动加字幕轨');
  const pal = readFileSync(join(dir, 'scenes', 'theme.css'), 'utf8').match(/^\s*@import\s+["']?(?:\.\/)?themes\/(palette-[\w-]+\.css)/m);
  const bg = film.match(/\.kb-bg\s*\{[^}]*?filter:\s*([^;}]+)/);
  if (pal && bg) {
    const want = readFileSync(join(dir, 'scenes', 'themes', pal[1]), 'utf8').match(/--bg-filter:\s*([^;]+)/);
    if (want && norm(want[1]) !== norm(bg[1])) problems.push(`film.html：.kb-bg 的滤镜是 ${norm(bg[1])}，当前配色 ${pal[1]} 要的是 ${norm(want[1])}`);
  }
  for (const m of film.matchAll(/<iframe\b[^>]*\bsrc=["']([^"']+)["']/g)) {
    const rawSrc = m[1];
    const [pathPart, hashPart = ''] = rawSrc.split('#');
    if (/^[a-z][a-z0-9+.-]*:/i.test(pathPart)) continue; // https:、data: 这类地址不归这里查
    if (pathPart.includes('?')) {
      problems.push(`film.html：<iframe> 的 src 不能带查询参数（${rawSrc}）：OpenFilm 把 ? 当成文件名的一部分，会找不到页面；要传参数就另存一页`);
      continue;
    }
    const sm = pathPart.match(/^(?:\.\/)?scenes\/([^/]+\.html)$/);
    const tm = hashPart.match(/^t=[\d.]+,([\d.]+)/);
    if (sm && tm) {
      const sceneFile = join(dir, 'scenes', sm[1]);
      if (existsSync(sceneFile)) {
        const out = Number(tm[1]);
        const dm = readFileSync(sceneFile, 'utf8').match(/<body[^>]*data-duration="([\d.]+)"/);
        if (dm && out > Number(dm[1]) + 1e-6) {
          problems.push(`film.html：scenes/${sm[1]} 播到 ${out} 秒，超过页面的 data-duration="${dm[1]}"，后半段动画会卡住（把 data-duration 同步到 >= ${out}）`);
        }
      }
    }
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] || fileURLToPath(new URL('../templates', import.meta.url));
  const problems = existsSync(join(dir, 'film.html')) ? checkProject(dir) : checkDesign(dir);
  for (const p of problems) console.log(p);
  process.exit(problems.length ? 1 : 0);
}
