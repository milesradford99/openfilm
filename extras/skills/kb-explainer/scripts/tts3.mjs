// 豆包 TTS 3.0 分片配音（行内情绪标签）：node tts3.mjs <script.md> <项目文件夹> [--only 01,02] [--voice 音色id] [--instructions 语气说明]
// script.md 里每片写成：**01** `[curious]` 正文……；Key 读环境变量 DOUBAO_TTS3_API_KEY。
// 每片一个 mp3 + 同名 .vtt（逐字时间），指纹相同的片跳过；付费调用记进 ledger.json。
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
const { spokenLines, vttOf } = await import(new URL('../../../../packages/openfilm/studio/server/transcripts.mjs', import.meta.url).href).catch(() => import(process.env.OPENFILM_TRANSCRIPTS || 'openfilm/studio/server/transcripts.mjs'));

const [scriptPath, project] = process.argv.slice(2);
if (!scriptPath || !project) { console.error('用法：node tts3.mjs <script.md> <项目文件夹> [--only 01,02] [--voice 音色id] [--instructions 语气说明]'); process.exit(2); }
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const only = arg('--only')?.split(',');
const voice = arg('--voice') || 'multi_male_kuailexiaodong_v3_uranus_bigtts'; // 快乐小东 3.0
const model = 'doubao-seed-tts-3.0';
const instructions = arg('--instructions'); // 整体语气，如“语气平稳自然，不夸张”
const key = process.env.DOUBAO_TTS3_API_KEY;
if (!key) { console.error('DOUBAO_TTS3_API_KEY missing'); process.exit(2); }

const src = readFileSync(scriptPath, 'utf8');
const segs = [...src.matchAll(/^\*\*(\d+)\*\* `(\[[^\]]+\])` (.+)$/gm)].map((m) => ({ id: m[1], text: `${m[2]} ${m[3].trim()}`, chars: m[3].trim().length }));
const dir = join(project, 'assets/audio/vo'); mkdirSync(dir, { recursive: true });
const manPath = join(dir, 'manifest.json'), ledPath = join(dir, 'ledger.json');
const man = existsSync(manPath) ? JSON.parse(readFileSync(manPath, 'utf8')) : {};
const led = existsSync(ledPath) ? JSON.parse(readFileSync(ledPath, 'utf8')) : [];
const settings = { output_format: { format: 'mp3', sample_rate: 44100, bit_rate: 160000 }, ...(instructions ? { voice_settings: { instructions: [instructions] } } : {}) };

for (const s of segs) {
  if (only && !only.includes(s.id)) continue;
  const fp = createHash('sha256').update(JSON.stringify({ text: s.text, voice, model, settings })).digest('hex').slice(0, 8);
  const name = `${s.id}_${fp}`;
  if (man[s.id]?.fp === fp && existsSync(join(dir, `${name}.mp3`))) { console.log(`skip ${s.id}`); continue; }
  const res = await fetch(`https://voice.cn-beijing.volces.com/api/v3/text-to-speech/${voice}/streaming`, {
    method: 'POST', headers: { 'X-Api-Key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: s.text, model_id: model, enable_subtitle: true, ...settings }),
  });
  const body = await res.text();
  const chunks = [], words = [];
  let final = false, err = null;
  for (const line of body.split('\n')) {
    if (!line.trim()) continue;
    let ev; try { ev = JSON.parse(line); } catch { continue; }
    if (ev.event === 'audio') chunks.push(Buffer.from(ev.audio, 'base64'));
    else if (ev.event === 'alignment') for (const w of ev.words || []) words.push({ token: w.word, startSec: w.startTime, endSec: w.endTime });
    else if (ev.event === 'final') final = true;
    else if (ev.event === 'error') err = ev.error;
  }
  if (err || !chunks.length) { console.error(`fail ${s.id} http ${res.status}`, err || body.slice(0, 300)); process.exit(1); }
  const audio = Buffer.concat(chunks);
  writeFileSync(join(dir, `${name}.mp3`), audio);
  const lastEnd = words.length ? Math.round(Math.max(...words.map((w) => w.endSec ?? w.startSec)) * 1000) + 200 : undefined;
  writeFileSync(join(dir, `${name}.vtt`), vttOf(spokenLines(s.text, words, lastEnd)));
  man[s.id] = { fp, file: `${name}.mp3`, text: s.text, voice, model, settings, words, chars: s.chars, final, at: new Date().toISOString() };
  const total = led.reduce((a, r) => a + r.chars, 0) + s.chars;
  led.push({ at: new Date().toISOString(), id: s.id, chars: s.chars, sent: s.text.length, total });
  writeFileSync(manPath, JSON.stringify(man, null, 1)); writeFileSync(ledPath, JSON.stringify(led, null, 1));
  console.log(`ok ${s.id} ${audio.length}B words=${words.length} final=${final}`);
}
