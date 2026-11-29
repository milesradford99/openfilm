#!/usr/bin/env node
// @ts-check
/**
 * catbus-collect：用 catbus（https://github.com/cv-cat/catbus，外部命令行工具，不打包进来）从视频平台搜索、下载素材，
 * 存进 OpenFilm 的个人素材库（Saved/网络素材/），每个文件旁边放一份来源记录（同名 .source.json）。
 *
 *   search <平台> <关键词> [--limit n] [--sort …] [--time …]   搜索，列出候选
 *   take <平台> <条目> --usage 参考|引用|已授权 [--license 文字] [--from 秒 --to 秒] [--tags a,b] [--note 文字]
 *                                                             下载一条，入库并写来源记录
 *   list [关键词] [--usage …]                                  列出库里的网络素材
 *   check <项目文件夹> [--write-sources]                        出片前自查：项目 assets/ 里有没有不能进成片的素材
 *
 * 用途等级：
 *   参考    只用来学结构、节奏、选题，不能进成片。
 *   引用    介绍、评论某个作品时的短引用（几秒），成片里要标出处。
 *   已授权  自己的作品、CC 等明确允许再使用的作品、买了授权的素材；--license 写清楚是什么授权。
 *
 * 找 catbus 的顺序：环境变量 CATBUS_BIN（可以是 "node /path/to/catbus/dist/cli/main.js"）→ PATH 里的 catbus → npx catbus-cli。
 * 素材库位置：环境变量 OPENFILM_SAVED → OpenFilm 设置里选的 Saved 文件夹 → 默认位置。网络素材放在 Saved/网络素材/ 下，
 * OpenFilm 的 `openfilm get my-media` 按文件名和文件夹名就能搜到。
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, realpathSync } from 'node:fs';
import { appendFile, copyFile, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const USAGES = ['参考', '引用', '已授权'];
const USAGE_ALIASES = { reference: '参考', quote: '引用', cleared: '已授权', licensed: '已授权' };
const VIDEO = new Set(['.mp4', '.mov', '.webm', '.mkv', '.m4v', '.flv']);
const AUDIO = new Set(['.m4a', '.mp3', '.aac', '.opus', '.ogg', '.wav', '.flac', '.weba']);
const IMAGE = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.heic', '.avif']);
const LIB_DIR = '网络素材';
const SIDE = '.source.json';

const kindOf = (/** @type {string} */ f) => {
  const e = extname(f).toLowerCase();
  return VIDEO.has(e) ? 'video' : AUDIO.has(e) ? 'audio' : IMAGE.has(e) ? 'image' : null;
};

/** 素材库根目录（Saved）。优先用 OpenFilm 自己的算法，取不到时退回环境变量和默认位置。 */
export async function savedRoot() {
  if (process.env.OPENFILM_SAVED) return resolve(process.env.OPENFILM_SAVED);
  try {
    const here = dirname(fileURLToPath(import.meta.url));
    const mod = await import(pathToFileURL(join(here, '../../../../packages/openfilm/src/locations.mjs')).href);
    return mod.savedRoot();
  } catch {
    const base = process.platform === 'darwin' ? 'Movies' : 'Videos';
    return join(homedir(), base, 'OpenFilm', 'Saved');
  }
}

export const libraryDir = async () => join(await savedRoot(), LIB_DIR);

/** 解析命令行：位置参数和 --name value / --flag。 */
export function parseArgs(/** @type {string[]} */ argv) {
  /** @type {string[]} */ const pos = [];
  /** @type {Record<string, string | true>} */ const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=', 2);
      if (v !== undefined) flags[k] = v;
      else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) flags[k] = argv[++i];
      else flags[k] = true;
    } else pos.push(a);
  }
  return { pos, flags };
}

export const normUsage = (/** @type {unknown} */ u) => {
  if (typeof u !== 'string') return null;
  const v = USAGE_ALIASES[/** @type {keyof typeof USAGE_ALIASES} */ (u.toLowerCase())] || u;
  return USAGES.includes(v) ? v : null;
};

function catbusCommand() {
  if (process.env.CATBUS_BIN) {
    const parts = process.env.CATBUS_BIN.trim().split(/\s+/);
    return { cmd: parts[0], pre: parts.slice(1) };
  }
  const onPath = (process.env.PATH || '').split(process.platform === 'win32' ? ';' : ':')
    .some((d) => d && (existsSync(join(d, 'catbus')) || existsSync(join(d, 'catbus.cmd'))));
  if (onPath) return { cmd: 'catbus', pre: [] };
  return { cmd: 'npx', pre: ['-y', 'catbus-cli'] };
}

/** 跑一条 catbus 命令，返回解析好的 JSON 信封。stderr 原样转给用户看（登录提示、进度）。 */
export function runCatbus(/** @type {string[]} */ args, { quiet = false } = {}) {
  const { cmd, pre } = catbusCommand();
  return new Promise((done, fail) => {
    const child = spawn(cmd, [...pre, ...args], { stdio: ['ignore', 'pipe', quiet ? 'ignore' : 'inherit'], shell: process.platform === 'win32' });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.on('error', (e) => fail(new Error(`没法启动 catbus（${cmd}）：${e.message}。先装好它：npm i -g catbus-cli，或设 CATBUS_BIN。`)));
    child.on('close', () => {
      const line = out.trim().split('\n').filter(Boolean).pop() || '';
      try { done(JSON.parse(line)); } catch { fail(new Error(`catbus 没有返回 JSON：${out.slice(0, 300)}`)); }
    });
  });
}

const failEnvelope = (/** @type {any} */ env) => {
  const e = env?.error || {};
  return new Error(`catbus 报错 ${e.code || ''}：${e.message || '未知错误'}${e.hint ? `\n下一步：${e.hint}` : ''}`);
};

function run(/** @type {string} */ cmd, /** @type {string[]} */ args) {
  return new Promise((done) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.on('error', () => done({ code: -1, out }));
    child.on('close', (code) => done({ code, out }));
  });
}

async function probe(/** @type {string} */ file) {
  const r = /** @type {{ code: number, out: string }} */ (await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file]));
  if (r.code !== 0) return null;
  try {
    const j = JSON.parse(r.out);
    const v = (j.streams || []).find((s) => s.codec_type === 'video');
    const a = (j.streams || []).some((s) => s.codec_type === 'audio');
    return { duration: j.format?.duration ? Number(Number(j.format.duration).toFixed(2)) : null, width: v?.width ?? null, height: v?.height ?? null, hasVideo: !!v, hasAudio: a };
  } catch { return null; }
}

export async function sha256(/** @type {string} */ file) {
  const h = createHash('sha256');
  await new Promise((done, fail) => createReadStream(file).on('data', (d) => h.update(d)).on('end', done).on('error', fail));
  return h.digest('hex');
}

const slug = (/** @type {string} */ s) => (s || '').replace(/[\\/:*?"<>|\n\r\t#]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'untitled';

// ---------- search ----------

async function cmdSearch(/** @type {string[]} */ pos, /** @type {Record<string, string | true>} */ flags) {
  const [platform, ...words] = pos;
  if (!platform || !words.length) throw new Error('用法：search <平台> <关键词> [--limit n] [--sort …] [--time …]');
  const args = [platform, 'item', 'search', words.join(' '), '--limit', String(flags.limit || 10)];
  for (const k of ['sort', 'time', 'type']) if (typeof flags[k] === 'string') args.push(`--${k}`, /** @type {string} */ (flags[k]));
  const env = await runCatbus(args);
  if (!env.ok) throw failEnvelope(env);
  const items = env.data || [];
  if (flags.json) { console.log(JSON.stringify(items, null, 2)); return; }
  items.forEach((it, i) => {
    const views = it.stats?.views != null ? ` · ${it.stats.views} 播放` : '';
    console.log(`${i + 1}. ${it.title || '(无标题)'}\n   id ${it.id} · ${it.author?.name || '未知作者'}${views} · ${it.created_at?.slice(0, 10) || ''}\n   ${it.url}`);
  });
  if (!items.length) console.log('没有结果。');
  else console.log(`\n入库：take ${platform} <id> --usage 参考|引用|已授权`);
}

// ---------- take ----------

/** 把 catbus 下载目录里的文件整理成一个素材文件：分轨的视频 + 音频用 ffmpeg 合成一个。 */
async function assemble(/** @type {string} */ dir, /** @type {string} */ out, /** @type {{ from?: number, to?: number }} */ cut) {
  const files = (await readdir(dir)).filter((f) => kindOf(f)).map((f) => join(dir, f));
  const videos = files.filter((f) => kindOf(f) === 'video');
  const audios = files.filter((f) => kindOf(f) === 'audio');
  const images = files.filter((f) => kindOf(f) === 'image');
  const range = [];
  if (cut.from != null) range.push('-ss', String(cut.from));
  if (cut.to != null) range.push('-to', String(cut.to));
  const ff = async (/** @type {string[]} */ inputs, /** @type {string} */ target, reencode = false) => {
    const args = ['-y', '-v', 'error'];
    for (const i of inputs) args.push(...range, '-i', i);
    if (inputs.length > 1) args.push('-map', '0:v:0', '-map', '1:a:0');
    args.push(...(reencode ? ['-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-c:a', 'aac'] : ['-c', 'copy']), target);
    return (/** @type {{ code: number }} */ (await run('ffmpeg', args))).code === 0;
  };
  if (videos.length) {
    // 视频轨：取最大的一个文件（有的平台会多给预览片段）
    const sizes = await Promise.all(videos.map(async (f) => ({ f, s: (await stat(f)).size })));
    const v = sizes.sort((a, b) => b.s - a.s)[0].f;
    const p = await probe(v);
    const a = !p?.hasAudio && audios.length ? audios[0] : null;
    const cutting = cut.from != null || cut.to != null;
    if (!a && !cutting) { await rename(v, out + extname(v)); return out + extname(v); }
    const inputs = a ? [v, a] : [v];
    // 先无损拷贝（剪切点会落在最近的关键帧）；容器不收这些编码时转 mkv；还不行就重编码成 mp4
    if (await ff(inputs, `${out}.mp4`)) return `${out}.mp4`;
    if (await ff(inputs, `${out}.mkv`)) return `${out}.mkv`;
    if (await ff(inputs, `${out}.mp4`, true)) return `${out}.mp4`;
    throw new Error('ffmpeg 合并/剪切失败；先装 ffmpeg，或去掉 --from/--to 再试。');
  }
  if (images.length) { const f = images[0]; await rename(f, out + extname(f)); return out + extname(f); }
  if (audios.length) { const f = audios[0]; await rename(f, out + extname(f)); return out + extname(f); }
  throw new Error('catbus 没有下载到媒体文件。');
}

async function cmdTake(/** @type {string[]} */ pos, /** @type {Record<string, string | true>} */ flags) {
  const [platform, item] = pos;
  const usage = normUsage(flags.usage);
  if (!platform || !item) throw new Error('用法：take <平台> <条目 ID 或链接> --usage 参考|引用|已授权 [--license 文字]');
  if (!usage) throw new Error('必须写 --usage 参考|引用|已授权：先想清楚这条素材能不能进成片。');
  if (usage === '已授权' && typeof flags.license !== 'string') throw new Error('已授权的素材要用 --license 写明授权，例如 "CC BY 4.0" 或 "自己的作品"。');
  const num = (/** @type {unknown} */ v) => (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined);
  const cut = { from: num(flags.from), to: num(flags.to) };

  const tmp = await mkdtemp(join(tmpdir(), 'catbus-collect-'));
  try {
    const env = await runCatbus([platform, 'item', 'download', item, '--dir', tmp, '--meta']);
    if (!env.ok) throw failEnvelope(env);
    const metaFile = (await readdir(tmp)).find((f) => f.endsWith('.json'));
    /** @type {any} */ let meta = {};
    if (metaFile) {
      const raw = JSON.parse(await readFile(join(tmp, metaFile), 'utf8'));
      meta = raw?.data && !Array.isArray(raw.data) ? raw.data : raw;
      await rm(join(tmp, metaFile));
    }
    const id = String(meta.id || item).replace(/^.*[/=]/, '');
    const dest = join(await libraryDir(), usage, platform);
    await mkdir(dest, { recursive: true });
    const stem = `${slug(meta.title)}__${platform}-${slug(id)}${cut.from != null || cut.to != null ? `__${cut.from ?? 0}-${cut.to ?? 'end'}s` : ''}`;
    const built = await assemble(tmp, join(tmp, 'asset'), cut);
    const final = join(dest, stem + extname(built));
    await copyFile(built, final);
    const info = await probe(final);
    const record = {
      schema: 'openfilm-extras/asset-source@1',
      file: basename(final),
      sha256: await sha256(final),
      kind: kindOf(final),
      usage,
      license: typeof flags.license === 'string' ? flags.license : null,
      attribution: `${meta.author?.name || '未知作者'} · ${meta.url || item}`,
      source: { platform, id, url: meta.url || item, title: meta.title || null, author: meta.author ? { name: meta.author.name, url: meta.author.url } : null, published_at: meta.created_at || null },
      clip: cut.from != null || cut.to != null ? cut : null,
      media: info ? { duration: info.duration, width: info.width, height: info.height } : null,
      tags: typeof flags.tags === 'string' ? flags.tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean) : [],
      note: typeof flags.note === 'string' ? flags.note : null,
      fetched_at: new Date().toISOString(),
      fetched_with: 'catbus',
    };
    await writeFile(final + SIDE, JSON.stringify(record, null, 2) + '\n');
    await appendFile(join(await libraryDir(), 'index.jsonl'), JSON.stringify({ ...record, path: relative(await libraryDir(), final) }) + '\n');
    console.log(`已入库（${usage}）：${final}`);
    if (usage === '参考') console.log('这条只能参考，不能进成片。');
    if (usage === '引用') console.log(`进成片时要标出处：${record.attribution}`);
    console.log(`在项目里用：openfilm get my-media --prompt "${slug(meta.title).slice(0, 20)}"，再 --take <id>`);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

// ---------- list / check ----------

/** 库里所有来源记录（读每个 .source.json，index.jsonl 只是方便人看的流水）。 */
export async function readLibrary(root) {
  root = root || await libraryDir();
  /** @type {any[]} */ const out = [];
  const walk = async (/** @type {string} */ d) => {
    for (const e of await readdir(d, { withFileTypes: true }).catch(() => [])) {
      const p = join(d, e.name);
      if (e.isDirectory()) await walk(p);
      else if (e.name.endsWith(SIDE)) {
        try { out.push({ ...JSON.parse(await readFile(p, 'utf8')), path: p.slice(0, -SIDE.length) }); } catch { /* 坏记录跳过 */ }
      }
    }
  };
  await walk(root);
  return out;
}

async function cmdList(/** @type {string[]} */ pos, /** @type {Record<string, string | true>} */ flags) {
  const usage = flags.usage ? normUsage(flags.usage) : null;
  const words = pos.join(' ').toLowerCase();
  const rows = (await readLibrary()).filter((r) => (!usage || r.usage === usage)
    && (!words || [r.file, r.source?.title, r.source?.author?.name, ...(r.tags || []), r.note].join(' ').toLowerCase().includes(words)));
  for (const r of rows) console.log(`[${r.usage}] ${r.file}\n   ${r.attribution}${r.license ? ` · ${r.license}` : ''}${r.media?.duration ? ` · ${r.media.duration}s` : ''}`);
  console.log(rows.length ? `共 ${rows.length} 条` : '库里还没有匹配的网络素材。');
}

/** 项目自查：assets/ 下每个媒体文件按内容指纹对上库里的来源记录。 */
export async function checkProject(/** @type {string} */ project, library) {
  const byHash = new Map((library || await readLibrary()).map((r) => [r.sha256, r]));
  /** @type {{ file: string, record: any }[]} */ const hits = [];
  const walk = async (/** @type {string} */ d) => {
    for (const e of await readdir(d, { withFileTypes: true }).catch(() => [])) {
      const p = join(d, e.name);
      if (e.isDirectory()) { if (!e.name.startsWith('.')) await walk(p); } else if (kindOf(e.name)) {
        const r = byHash.get(await sha256(p));
        if (r) hits.push({ file: relative(project, p), record: r });
      }
    }
  };
  await walk(join(project, 'assets'));
  return {
    blocked: hits.filter((h) => h.record.usage === '参考'),
    quoted: hits.filter((h) => h.record.usage === '引用'),
    cleared: hits.filter((h) => h.record.usage === '已授权'),
  };
}

async function cmdCheck(/** @type {string[]} */ pos, /** @type {Record<string, string | true>} */ flags) {
  const project = resolve(pos[0] || '.');
  const r = await checkProject(project);
  for (const h of r.blocked) console.log(`✗ 不能进成片（参考）：${h.file}\n   来源 ${h.record.attribution}`);
  for (const h of r.quoted) console.log(`! 引用，成片里要标出处：${h.file}\n   ${h.record.attribution}`);
  for (const h of r.cleared) console.log(`✓ 已授权：${h.file}（${h.record.license}）`);
  if (!r.blocked.length && !r.quoted.length && !r.cleared.length) console.log('assets/ 里没有来自网络素材库的文件。');
  if (flags['write-sources']) {
    const lines = [...r.quoted, ...r.cleared].map((h) => `- ${h.file}：${h.record.usage}，${h.record.license || '评论引用'}，${h.record.attribution}`);
    if (lines.length) {
      await appendFile(join(project, 'assets', 'SOURCES.md'), `\n<!-- catbus-collect check ${new Date().toISOString().slice(0, 10)} -->\n${lines.join('\n')}\n`);
      console.log(`已写进 assets/SOURCES.md（${lines.length} 条）`);
    }
  }
  if (r.blocked.length) process.exitCode = 1;
}

// ---------- main ----------

const HELP = `catbus-collect：用 catbus 收集网络素材进 OpenFilm 素材库

  search <平台> <关键词> [--limit n] [--sort …] [--time …] [--json]
  take <平台> <条目> --usage 参考|引用|已授权 [--license 文字] [--from 秒 --to 秒] [--tags a,b] [--note 文字]
  list [关键词] [--usage 参考|引用|已授权]
  check <项目文件夹> [--write-sources]

平台：youtube、bilibili、douyin、xhs、kuaishou、tiktok、x 等（见 catbus platforms）。
国内平台先在本机登录一次：catbus <平台> auth login`;

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const { pos, flags } = parseArgs(rest);
  const commands = { search: cmdSearch, take: cmdTake, list: cmdList, check: cmdCheck };
  const fn = commands[/** @type {keyof typeof commands} */ (command)];
  if (!fn) { console.log(HELP); process.exitCode = command && command !== 'help' && command !== '--help' ? 2 : 0; return; }
  try { await fn(pos, flags); } catch (e) { console.error(/** @type {Error} */ (e).message); process.exitCode = 1; }
}

const entry = (() => { try { return realpathSync(process.argv[1] || ''); } catch { return ''; } })();
if (entry === realpathSync(fileURLToPath(import.meta.url))) main();
