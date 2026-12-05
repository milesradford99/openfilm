// 字幕断句：按标点和词语断，不切开词和数字，每条长度尽量均匀。
// 用法：node subtitles.mjs <项目文件夹> [--max 16]
// 读 film.html 里的配音轨（<audio id="vo-xx" src="assets/audio/vo/…" at="…">）和同目录的 manifest.json（tts2.mjs / tts3.mjs 写的，含逐字时间；有 cut 字段时用剪辑后的版本），
// 写 captions/中文.vtt。film.html 顶上要有一条 <track kind="captions" src="captions/中文.vtt">。
//
// 规则（references/voiceover.md「字幕」一节）：
// 1. 先在句读处断（，。！？；：、—…），句读本身不上屏，问号、感叹号保留。
// 2. 一条最多 max 个字（默认 16）。超长的分句平均切成几段，切点只落在词与词之间（Intl.Segmenter 分词），
//    连续的数字和量词（“百分之三十九”“一千多起”“11 亿”）当一个词，不在“的、了、着、吗、们”等前面断，也不在“把、被、和、跟、对、给、在、从”等后面断。
// 3. 太短的分句（少于 6 个字）和同一句里的下一个分句合并，合并后不超过 max；不跨句号、问号、感叹号合并。
// 4. 时间取这条第一个字的开始、最后一个字的结束；不足 0.8 秒的往后延，和下一条的空隙小于 0.3 秒的接上。
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';

const PUNCT = /[，。！？；：、—…,.!?;:（）()]/;      // 在这些地方断
const DROP = /[“”‘’「」《》]/;                          // 引号、书名号不断句，也不上屏
const KEEP = /[？！?!]/;
const NUM = /[0-9０-９零一二三四五六七八九十百千万亿两几多半点之分%％.,，]/;
const NO_BREAK_BEFORE = /[的了着过吗呢吧啊们个起条件位份次年月日号岁人元美分秒级]/;
const NO_BREAK_AFTER = /[把被将和与跟对给向在从及或让]$/;
const MEASURE = /^(小时|分钟|个|年|月|天|次|遍|位|条|件|组|款|万|亿|美元|元|档|成|起|人|家|份|倍)/;
const GOOD_START = /[拿把在给对用让被从向跟而但却也都就还又才再先只其可如因所等直]/;   // 好的下一条开头
// 分词器常切错的常用词，切点不落在它们中间；项目里可用 extraWords 再加
const KEEP_WORDS = ['律所', '律师', '法务', '判例', '合伙人', '大所', '小所', '初稿', '当事人', '工具', '模型', '估值', '编程'];
const GOOD_END = /[了的说是着过里上后时]/;                                     // 好的这一条结尾

/** text：一段口播原文；times：与 text 等长的数组，每个字的 [start, end]（句读可为 null）。返回 [{start, end, text}] */
export function splitCaptions(text, times, { max = 16, minLen = 6, extraWords = [] } = {}) {
  // 1. 句读切分句，记下每句在原文里的下标
  const clauses = []; let cur = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (DROP.test(ch)) continue;
    if (ch === ' ') { if (cur) cur.idx.push(-1); continue; }
    if (PUNCT.test(ch)) {
      if (cur) { if (KEEP.test(ch)) cur.tail = ch; cur.end = /[。！？!?；;…]/.test(ch); clauses.push(cur); cur = null; }
      else if (/[。！？!?；;…]/.test(ch) && clauses.length) clauses[clauses.length - 1].end = true;
      else if (KEEP.test(ch) && clauses.length) clauses[clauses.length - 1].tail = ch;
      continue;
    }
    if (!cur) cur = { idx: [], tail: '' };
    cur.idx.push(i);
  }
  if (cur) clauses.push(cur);
  // 3. 短句并到下一句
  const merged = [];
  for (const c of clauses) {
    const last = merged[merged.length - 1];
    if (last && !last.end && (last.idx.length < minLen || c.idx.length < minLen) && last.idx.length + c.idx.length <= max && !last.tail) {
      last.idx.push(-1, ...c.idx); last.tail = c.tail; last.end = c.end;  // -1 = 中间空一格
    } else merged.push({ idx: [...c.idx], tail: c.tail, end: c.end });
  }
  // 2. 超长的按词切
  const seg = new Intl.Segmenter('zh', { granularity: 'word' });
  const out = [];
  for (const c of merged) {
    if (c.idx.length <= max) { out.push(c); continue; }
    const items = c.idx, s = items.map((i) => (i < 0 ? ' ' : text[i])).join('');
    // 词边界（字符偏移）：合并数字串和量词、英文单词，去掉“的了”前面和“把和”后面的边界
    const units = [...seg.segment(s)].map((x) => ({ a: x.index, b: x.index + x.segment.length, w: x.segment }));
    const joined = [];
    for (const u of units) {
      const prev = joined[joined.length - 1];
      const glue = prev && prev.w !== ' ' && u.w !== ' ' && (
        (NUM.test(prev.w.at(-1)) && (NUM.test(u.w[0]) || MEASURE.test(u.w))) ||
        (u.w.length === 1 && NO_BREAK_BEFORE.test(u.w)) || NO_BREAK_AFTER.test(prev.w) ||
        (/^[A-Za-z0-9&]/.test(u.w) && /[A-Za-z0-9&]$/.test(prev.w)));
      if (glue) { prev.b = u.b; prev.w += u.w; } else joined.push({ ...u });
    }
    const inside = new Set();
    for (const w of [...KEEP_WORDS, ...extraWords]) for (let i = s.indexOf(w); i >= 0; i = s.indexOf(w, i + 1)) for (let j = i + 1; j < i + w.length; j++) inside.add(j);
    const cuts = joined.map((u) => u.b).slice(0, -1).filter((x) => !inside.has(x));
    const n = Math.ceil(s.length / max), parts = [];
    let from = 0;
    for (let k = 1; k < n; k++) {
      const ideal = from + (s.length - from) / (n - k + 1);
      let cand = cuts.filter((x) => x > from && x - from <= max && s.length - x <= max * (n - k));
      if (!cand.length) cand = cuts.filter((x) => x > from && x - from <= max);
      if (!cand.length) cand = cuts.filter((x) => x > from).slice(0, 1);
      if (!cand.length) break;
      const score = (x) => Math.abs(x - ideal) - (GOOD_START.test(s[x] === ' ' ? s[x + 1] : s[x]) ? 3 : 0) - (s[x] === ' ' || s[x - 1] === ' ' ? 3 : 0) - (GOOD_END.test(s[x - 1]) ? 2 : 0);
      const best = cand.reduce((a, b) => (score(b) < score(a) ? b : a));
      parts.push([from, best]); from = best;
    }
    parts.push([from, s.length]);
    parts.forEach(([a, b], k) => out.push({ idx: items.slice(a, b), tail: k === parts.length - 1 ? c.tail : '' }));
  }
  // 4. 时间
  const cues = out.map((c) => {
    const ix = c.idx.filter((i) => i >= 0 && times[i]);
    const txt = c.idx.map((i) => (i < 0 ? ' ' : text[i])).join('').replace(/\s+/g, ' ').trim() + c.tail;
    return { start: times[ix[0]][0], end: times[ix.at(-1)][1], text: txt };
  });
  for (let i = 0; i < cues.length; i++) {
    const nx = cues[i + 1];
    if (cues[i].end - cues[i].start < 0.8) cues[i].end = cues[i].start + 0.8;
    if (nx && nx.start - cues[i].end < 0.3) cues[i].end = nx.start;
    if (nx && cues[i].end > nx.start) cues[i].end = nx.start;
  }
  return cues;
}

/** 把 TTS 的逐字 token 对到原文下标上 */
export function charTimes(text, words) {
  const times = new Array(text.length).fill(null); let pos = 0;
  for (const w of words) {
    for (const ch of w.token.replace(new RegExp(PUNCT.source + '|' + DROP.source + '|\\s', 'g'), '')) {
      const i = text.indexOf(ch, pos);
      if (i < 0) continue;
      // 英文单词整个 token 一个时间，逐字母摊开
      times[i] = [w.start ?? w.startSec, w.end ?? w.endSec]; pos = i + 1;
    }
  }
  let last = null;
  for (let i = 0; i < times.length; i++) { if (times[i]) last = times[i]; else if (!PUNCT.test(text[i]) && !DROP.test(text[i]) && last) times[i] = last; }
  return times;
}

const ts = (x) => { const h = Math.floor(x / 3600), m = Math.floor(x / 60) % 60, s = (x % 60).toFixed(3).padStart(6, '0'); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${s}`; };

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = process.argv[2]; const mi = process.argv.indexOf('--max'); const max = mi > 0 ? Number(process.argv[mi + 1]) : 16;
  if (!root) { console.error('用法：node subtitles.mjs <项目文件夹> [--max 16]'); process.exit(2); }
  const film = readFileSync(join(root, 'film.html'), 'utf8');
  const all = [];
  for (const m of film.matchAll(/<audio id="vo-([^"]+)" src="([^"#]+)[^"]*" at="([\d.]+)"/g)) {
    const [, id, src, at] = m; const man = JSON.parse(readFileSync(join(root, dirname(src), 'manifest.json'), 'utf8'));
    const segs = man.segments ?? man; const s0 = segs[id]; if (!s0) continue;
    const s = s0.cut ?? s0;
    const text = s.text.replace(/^\[[^\]]+\]\s*/, '');
    for (const c of splitCaptions(text, charTimes(text, s.words), { max })) all.push({ start: c.start + Number(at), end: c.end + Number(at), text: c.text });
  }
  mkdirSync(join(root, 'captions'), { recursive: true });
  writeFileSync(join(root, 'captions/中文.vtt'), 'WEBVTT\n\n' + all.map((c) => `${ts(c.start)} --> ${ts(c.end)}\n${c.text}`).join('\n\n') + '\n');
  const lens = all.map((c) => [...c.text].length);
  console.log(`${all.length} 条字幕 · 每条 ${Math.min(...lens)}–${Math.max(...lens)} 字，平均 ${(lens.reduce((a, b) => a + b, 0) / lens.length).toFixed(1)}`);
}
