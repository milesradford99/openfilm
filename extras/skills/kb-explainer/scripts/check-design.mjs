#!/usr/bin/env node
// 设计系统体检：node extras/skills/kb-explainer/scripts/check-design.mjs [templates 文件夹]
// 新加主题或组件后跑一遍，保证“换主题只改 theme.css”这件事一直成立：
//   1. 每个 palette-*.css、type-*.css、motion-*.css 都定义了契约里的全部 token；
//   2. 组件页只用 token：不写死颜色（#hex、rgb(数字)）和字体名；
//   3. 组件页加载 kb.css 和 kb.js，写了 data-duration（遮罩除外）；
//   4. 页面里用到的图标名在 icons.js 里都有。
// 没问题时什么都不打印、退出码 0；有问题逐条列出、退出码 1。
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** token 契约：主题文件必须提供的变量。组件只能依赖这些和 kb.css 里的版式 token。 */
export const CONTRACT = {
  palette: ['--palette', '--ink-rgb', '--accent-rgb', '--c-accent', '--c-text', '--c-dim', '--c-faint', '--c-warn', '--c-ok',
    '--big-fill', '--card-bg', '--card-line', '--mask-tint', '--mask-top', '--mask-mid', '--mask-bottom', '--vignette', '--grain', '--bg-filter'],
  type: ['--type', '--f-display', '--f-body', '--f-label', '--f-mono', '--f-num', '--w-display', '--w-num', '--display-track', '--display-scale'],
  motion: ['--m-fx', '--m-in', '--m-y', '--m-pop', '--m-back', '--m-stagger'],
};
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
    if (f !== 'mask.html' && !/<body[^>]*data-duration="[\d.]+"/.test(html)) problems.push(`${f}：<body> 缺少 data-duration`);
    const style = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n') + [...html.matchAll(/style="([^"]*)"/g)].map((m) => m[1]).join('\n');
    if (!RAW_OK.has(f)) {
      for (const m of style.matchAll(/(?<!url\()#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d/g)) problems.push(`${f}：写死了颜色 ${m[0]}…，改用 token（var(--c-…)）`);
      for (const m of style.matchAll(/font-family:\s*(?!var\()["']?[A-Za-z]/g)) problems.push(`${f}：写死了字体 ${m[0]}…，改用 var(--f-…)`);
    }
    for (const m of html.matchAll(/data-icon="([\w-]+)"/g)) if (!icons.includes(`"${m[1]}":`)) problems.push(`${f}：icons.js 里没有图标 ${m[1]}`);
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] || fileURLToPath(new URL('../templates', import.meta.url));
  const problems = checkDesign(dir);
  for (const p of problems) console.log(p);
  process.exit(problems.length ? 1 : 0);
}
