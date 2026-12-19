#!/usr/bin/env node
/* 下载项目里诗句用到的汉字笔画数据，存到 <项目>/assets/strokes/<字>.json。
   用法：node strokes.mjs <项目文件夹> [--force]
   数据来自 hanzi-writer-data（Make Me a Hanzi 派生，Arphic Public License），已下载过的字跳过。 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { linesOfProject } from './lib/poem-pages.mjs';

const VERSION = '2.0.1';
const CDN = `https://cdn.jsdelivr.net/npm/hanzi-writer-data@${VERSION}/`;

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith('--'));
if (!dir) { console.error('用法：node strokes.mjs <项目文件夹> [--force]'); process.exit(2); }
const force = args.includes('--force');

const pages = await linesOfProject(dir);
const chars = [...new Set(pages.flatMap((p) => p.lines.flatMap((l) => l.chars)).filter((c) => /\p{Script=Han}/u.test(c)))];
const out = path.join(dir, 'assets', 'strokes');
await fs.mkdir(out, { recursive: true });

let got = 0, kept = 0;
const missing = [];
for (const c of chars) {
  const file = path.join(out, `${c}.json`);
  if (!force) { try { await fs.access(file); kept++; continue; } catch {} }
  const r = await fetch(CDN + encodeURIComponent(c) + '.json').catch(() => null);
  if (!r?.ok) { missing.push(c); continue; }
  const j = await r.json();
  await fs.writeFile(file, JSON.stringify({ strokes: j.strokes, medians: j.medians }));
  got++;
}
await fs.writeFile(path.join(out, 'SOURCE.md'),
  `# 笔画数据来源\n\n- hanzi-writer-data ${VERSION}（${CDN}），派生自 Make Me a Hanzi（https://github.com/skishore/makemeahanzi）。\n` +
  `- 许可：Arphic Public License（字形轮廓来自文鼎 AR PL KaitiM GB / UKai）。允许商用和再分发，再分发数据本身时须附带许可全文：https://raw.githubusercontent.com/skishore/makemeahanzi/master/APL/ARPHICPL.TXT\n` +
  `- 视频里渲染出来的画面不属于再分发数据。\n`);
console.log(`笔画数据：新下载 ${got} 个，已有 ${kept} 个，共 ${chars.length} 个字 → ${path.relative(process.cwd(), out) || out}`);
if (missing.length) console.log(`没有数据（会改用晕染显字）：${missing.join('')}`);
