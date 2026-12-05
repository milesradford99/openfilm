// 豆包 TTS 2.0 按段配音（复用 OpenFilm 自己的 doubaoTts，读环境变量 DOUBAO_SPEECH_API_KEY）。
// 云端 `openfilm get tts` 显示没连上服务时用它。指纹（文本+音色+模型）没变的段跳过，不重复花钱。
// 用法：node tts2.mjs <segs.json：[{id,text}]> <项目文件夹> [--voice 音色 id，默认快乐小东 2.0]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { doubaoTts } from '../../../../packages/openfilm/studio/server/providers/doubao-tts.mjs';
const [segsPath, dir] = process.argv.slice(2);
const vi = process.argv.indexOf('--voice');
const voice = vi > 0 ? process.argv[vi + 1] : 'zh_male_kuailexiaodong_uranus_bigtts', model = 'seed-tts-2.0';
const vo = join(dir, 'assets/audio/vo'); mkdirSync(vo, { recursive: true });
const mPath = join(vo, 'manifest.json'), lPath = join(vo, 'ledger.json');
const manifest = existsSync(mPath) ? JSON.parse(readFileSync(mPath, 'utf8')) : { voice, model, segments: {} };
const ledger = existsSync(lPath) ? JSON.parse(readFileSync(lPath, 'utf8')) : { calls: [], totalChars: 0 };
const key = process.env.DOUBAO_SPEECH_API_KEY;
const t = (s) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = (s % 60).toFixed(3).padStart(6, '0'); return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${x}`; };
for (const { id, text } of JSON.parse(readFileSync(segsPath, 'utf8'))) {
  const fp = createHash('sha256').update(JSON.stringify({ text, voice, model })).digest('hex').slice(0, 8);
  const name = `${id}_${fp}`;
  if (manifest.segments[id]?.fp === fp && existsSync(join(vo, `${name}.wav`))) { console.log(id, 'skip'); continue; }
  const r = await doubaoTts({ text, voice, out: name }, { key, signal: new AbortController().signal });
  const f = r.files[0], idx = r.index[0];
  writeFileSync(join(dir, f.path), f.bytes);
  const words = idx.words ?? [];
  // 字幕：按句读切 cue
  const cues = []; let cur = null;
  for (const w of words) { if (!cur) cur = { start: w.start, end: w.end, text: '' }; cur.text += w.token; cur.end = w.end; if (/[。！？；，：—]$/.test(w.token) || cur.text.length > 18) { cues.push(cur); cur = null; } }
  if (cur) cues.push(cur);
  writeFileSync(join(vo, `${name}.vtt`), 'WEBVTT\n\n' + cues.map((c) => `${t(c.start)} --> ${t(c.end)}\n${c.text.replace(/[，。；：、]$/,'')}`).join('\n\n') + '\n');
  manifest.segments[id] = { fp, text, file: `${name}.wav`, dur: idx.dur, words, requestId: r.receipt.requestId, at: new Date().toISOString(), chars: [...text].length };
  ledger.calls.push({ at: new Date().toISOString(), id, chars: [...text].length }); ledger.totalChars += [...text].length;
  writeFileSync(mPath, JSON.stringify(manifest, null, 1)); writeFileSync(lPath, JSON.stringify(ledger, null, 1));
  console.log(id, idx.dur?.toFixed(1) + 's', words.length + ' words');
}
