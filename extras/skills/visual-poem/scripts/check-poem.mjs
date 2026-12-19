#!/usr/bin/env node
/* 视觉诗交付前的体检。用法：node check-poem.mjs <项目文件夹> [--text 发布文案.txt]
   查这些：
   1. 古诗和 data/poems.json 逐字比对（防错字）；不在清单里的诗提醒去校对
   2. 逐笔书写的页面，每个汉字都有笔画数据
   3. 每句字数：竖排不超过 8 个字，横排不超过 9 个字（含标点）
   4. 印章 1–4 个字；一页最多一句 data-accent
   5. film.html 里场景片段至少和诗句页一样长，否则结尾会黑
   6. 诗句、落款和发布文案里没有功效宣传词（疗愈、治愈、助眠神器……）
   有错退出码为 1。 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { linesOfProject, planOfPage } from './lib/poem-pages.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const dir = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--text');
if (!dir) { console.error('用法：node check-poem.mjs <项目文件夹> [--text 发布文案.txt]'); process.exit(2); }
const textFile = argv.includes('--text') ? argv[argv.indexOf('--text') + 1] : null;

const BANNED = ['疗愈', '治愈', '治疗', '抑郁', '焦虑症', '失眠', '秒睡', '助眠神器', '432Hz', '432hz', '催眠', '安神', '降压', 'PTSD'];
const errors = [], warns = [];
const { poems } = JSON.parse(await fs.readFile(path.join(here, '../data/poems.json'), 'utf8'));
const strip = (s) => s.replace(/[，。、；：？！,.;:?!\s]/g, '');

const pages = await linesOfProject(dir);
if (!pages.length) errors.push('项目里没有诗句页（含 class="vp-poem" 的页面）');
const durations = {};
let checked = 0;
for (const pg of pages) {
  const name = path.relative(dir, pg.file);
  // 模板原样复制进来但没用上的页，不查
  const film = await fs.readFile(path.join(dir, 'film.html'), 'utf8').catch(() => '');
  if (film && !film.includes(name.replace(/\\/g, '/'))) continue;
  const vertical = pg.attrs.layout === 'vertical';
  const text = pg.lines.map((l) => l.chars.join(''));
  if (pg.title) {
    const known = poems.find((p) => p.title === pg.title);
    if (!known) warns.push(`${name}：《${pg.title}》不在 data/poems.json 里，发布前对照两个来源逐字校对`);
    else {
      if (known.author !== pg.author.replace(/^[—\-\s]+/, '')) errors.push(`${name}：《${pg.title}》作者应为 ${known.author}，页面写的是 ${pg.author}`);
      const a = known.lines.map(strip), b = text.map(strip);
      if (a.join('|') !== b.join('|')) errors.push(`${name}：《${pg.title}》和通行本不一致\n    通行本：${a.join(' / ')}\n    页面：  ${b.join(' / ')}`);
    }
  }
  if (pg.attrs.reveal !== 'ink') {
    const dirStrokes = path.join(path.dirname(pg.file), pg.attrs.strokes || '../assets/strokes/');
    const miss = [];
    for (const c of new Set(text.join('').split('').filter((c) => /\p{Script=Han}/u.test(c)))) {
      try { await fs.access(path.join(dirStrokes, `${c}.json`)); } catch { miss.push(c); }
    }
    if (miss.length) errors.push(`${name}：缺笔画数据 ${miss.join('')}，运行 node ${path.join(here, 'strokes.mjs')} ${dir}`);
  }
  const max = vertical ? 8 : 9;
  text.forEach((t, i) => { if ([...t].length > max) warns.push(`${name}：第 ${i + 1} 句 ${[...t].length} 个字，${vertical ? '竖排' : '横排'}建议不超过 ${max} 个`); });
  if (pg.seal && ([...pg.seal].length < 1 || [...pg.seal].length > 4)) errors.push(`${name}：印章“${pg.seal}”应为 1–4 个字`);
  const acc = pg.lines.filter((l) => l.accent).length;
  if (acc > 1) errors.push(`${name}：${acc} 句都标了 data-accent，一页只留一句`);
  const all = [text.join(''), pg.title, pg.author, pg.seal].join('');
  for (const w of BANNED) if (all.includes(w)) errors.push(`${name}：出现功效宣传词“${w}”`);
  durations[name.replace(/\\/g, '/')] = pg;
  checked++;
}

// film.html：场景要盖住诗句页的全长，否则结尾会黑
try {
  const film = await fs.readFile(path.join(dir, 'film.html'), 'utf8');
  const clips = [...film.matchAll(/<iframe[^>]*src="([^"#]+)(?:#t=([\d.]+),([\d.]+))?"[^>]*>/g)].map((m) => ({ src: m[1], len: m[3] ? Number(m[3]) - Number(m[2]) : null }));
  const scenes = clips.filter((c) => !durations[c.src]);
  for (const c of clips.filter((c) => durations[c.src])) {
    const p = await planOfPage(path.join(dir, c.src), durations[c.src]);
    const len = c.len ?? p.duration;
    console.log(`${c.src}：${p.duration}s（写完 ${p.writeEnd.toFixed(1)}s${durations[c.src].seal ? `，盖章 ${p.sealAt.toFixed(1)}s` : ''}）`);
    for (const s of scenes) if (s.len == null) errors.push(`film.html：场景 ${s.src} 没写 #t=0,秒数`); else if (s.len + 0.05 < len) errors.push(`film.html：场景 ${s.src} 只有 ${s.len}s，短于诗句页的 ${len}s`);
  }
  if (!clips.some((c) => durations[c.src])) warns.push('film.html 里没有诗句页');
  if (/<track[^>]+captions/.test(film)) warns.push('film.html 里有字幕轨：视觉诗的字就在画面上，不需要再加字幕');
} catch (e) { errors.push(e.code === 'ENOENT' ? '没有 film.html' : String(e.message || e)); }

if (textFile) {
  const t = await fs.readFile(textFile, 'utf8');
  for (const w of BANNED) if (t.includes(w)) errors.push(`发布文案：出现功效宣传词“${w}”`);
  if (!/AI|人工智能/.test(t)) warns.push('发布文案：没有写 AI 生成的说明（按《人工智能生成合成内容标识办法》，平台发布时也要勾选 AI 标识）');
}

for (const w of warns) console.log(`! ${w}`);
for (const e of errors) console.log(`✗ ${e}`);
if (!errors.length) console.log(`✓ ${checked} 个诗句页检查通过${warns.length ? `（${warns.length} 条提醒）` : ''}`);
process.exit(errors.length ? 1 : 0);
