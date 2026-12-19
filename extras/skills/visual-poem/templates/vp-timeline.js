/* 视觉诗的时间表：一首诗里每个字、每一笔在第几秒落下。
   纯函数，不碰 DOM：画面页（vp.js）和声音脚本（scripts/ambience.mjs）共用同一份，笔声和笔画天然对齐。 */

export const DEFAULTS = {
  start: 1.4,        // 第一笔落下前，先让场景和诗题停一会儿
  charBase: 0.3,     // 写一个字的基础用时（秒）
  perStroke: 0.052,  // 每多一笔多花的时间
  overlap: 0.12,     // 下一个字在上一个字写到 (1 - overlap) 时起笔
  lineGap: 0.7,      // 换行（换列）时的停顿
  accentSlow: 1.3,   // 重点句写得慢一点
  inkChar: 0.9,      // 晕染显字：一个字从晕开到收干的用时
  inkStagger: 0.16,  // 晕染显字：相邻两个字的间隔
  sealGap: 0.8,      // 最后一笔之后多久盖章
  hold: 3.6,         // 盖章后整首诗停留
  outro: 1.6,        // 收尾：字慢慢淡去，回到只有场景的画面，便于循环播放
};

/** 中线两头各延长一点，保证笔画头尾完全被盖住（画面和声音用同一份，时长才对得上） */
export function extendMedian(median) {
  const pts = median.map((p) => [...p]);
  if (pts.length > 1) {
    const [a, b] = pts, dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy) || 1;
    pts.unshift([a[0] + (dx / l) * 50, a[1] + (dy / l) * 50]);
    const y = pts[pts.length - 1], z = pts[pts.length - 2], ex = y[0] - z[0], ey = y[1] - z[1], k = Math.hypot(ex, ey) || 1;
    pts.push([y[0] + (ex / k) * 25, y[1] + (ey / k) * 25]);
  }
  return pts;
}

/** 一笔的长度（中线折线长度，数据坐标 1024 制） */
export function medianLength(median) {
  let len = 0;
  for (let i = 1; i < median.length; i++) len += Math.hypot(median[i][0] - median[i - 1][0], median[i][1] - median[i - 1][1]);
  return len;
}

/**
 * @param {{chars: ({strokes: number[]} | null)[], accent?: boolean}[]} lines
 *   每行每个字的笔画长度表；null 表示没有笔画数据（标点、生僻字），改用晕染显字。
 * @param {Partial<typeof DEFAULTS> & {mode?: 'write' | 'ink'}} options
 */
export function plan(lines, options = {}) {
  const o = { ...DEFAULTS, ...options };
  const mode = o.mode === 'ink' ? 'ink' : 'write';
  let t = o.start;
  const out = [];
  lines.forEach((line, li) => {
    if (li > 0) t += o.lineGap;
    const slow = line.accent ? o.accentSlow : 1;
    const chars = [];
    line.chars.forEach((ch, ci) => {
      if (mode === 'ink' || !ch || !ch.strokes?.length) {
        const t0 = mode === 'ink' ? t + ci * o.inkStagger * slow : t;
        const dur = o.inkChar * slow;
        chars.push({ t0, t1: t0 + dur, strokes: [] });
        if (mode !== 'ink') t += dur * 0.45; // 写字模式里混进来的标点：短停一下
        return;
      }
      const n = ch.strokes.length;
      const dur = (o.charBase + o.perStroke * n) * slow;
      const lift = Math.min(0.06, (dur / n) * 0.22); // 提笔的空隙
      const weights = ch.strokes.map((len) => Math.pow(Math.max(len, 60), 0.7));
      const sum = weights.reduce((a, b) => a + b, 0);
      const writing = dur - lift * (n - 1);
      let s = t;
      const strokes = weights.map((w) => {
        const d = (w / sum) * writing;
        const st = { t0: s, t1: s + d };
        s += d + lift;
        return st;
      });
      chars.push({ t0: t, t1: t + dur, strokes });
      t += dur * (1 - o.overlap);
    });
    if (mode === 'ink' && chars.length) t = chars[chars.length - 1].t0 + o.inkChar * slow * 0.6;
    else if (chars.length) t = Math.max(t, chars[chars.length - 1].t1);
    out.push({ accent: !!line.accent, chars });
  });
  const writeEnd = out.reduce((m, l) => Math.max(m, ...l.chars.map((c) => c.t1)), o.start);
  const sealAt = writeEnd + o.sealGap;
  const fadeAt = sealAt + o.hold;
  const duration = fadeAt + o.outro;
  return { mode, lines: out, writeEnd, sealAt, fadeAt, duration: Math.round(duration * 10) / 10, options: o };
}

/** 所有笔画按时间排开，给声音脚本用：[{t0, t1, line, accent}] */
export function strokeEvents(p) {
  const ev = [];
  p.lines.forEach((l, li) => l.chars.forEach((c) => {
    if (c.strokes.length) c.strokes.forEach((s) => ev.push({ t0: s.t0, t1: s.t1, line: li, accent: l.accent, kind: 'stroke' }));
    else ev.push({ t0: c.t0, t1: c.t1, line: li, accent: l.accent, kind: 'ink' });
  }));
  return ev.sort((a, b) => a.t0 - b.t0);
}
