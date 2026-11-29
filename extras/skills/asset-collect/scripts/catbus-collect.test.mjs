// node --test extras/skills/asset-collect/scripts/catbus-collect.test.mjs
// 用一个假的 catbus（写两个分轨文件 + 帖子信息）跑一遍 take → list → check。需要本机有 ffmpeg。
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./catbus-collect.mjs', import.meta.url));
const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
let root, env;

before(() => {
  root = mkdtempSync(join(tmpdir(), 'catbus-collect-test-'));
  const media = join(root, 'media');
  mkdirSync(media);
  if (hasFfmpeg) {
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=25:duration=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', join(media, 'v.mp4')]);
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=duration=3', '-c:a', 'aac', join(media, 'a.m4a')]);
  }
  // 假 catbus：item download 把两个分轨和 --meta 的 json 放进 --dir；item search 返回一条
  const fake = join(root, 'fake-catbus.mjs');
  writeFileSync(fake, `
import { copyFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const a = process.argv.slice(2);
const [platform, , action, item] = a;
const item0 = { id: 'abc123', kind: 'video', url: 'https://example.com/v/abc123', title: '城市 夜景/延时', author: { name: '某作者', url: 'https://example.com/u/1' }, created_at: '2026-11-01T00:00:00Z', stats: { views: 42 } };
if (action === 'search') { console.log(JSON.stringify({ ok: true, platform, data: [item0], error: null })); process.exit(0); }
if (action === 'download') {
  const dir = a[a.indexOf('--dir') + 1];
  copyFileSync(${JSON.stringify(join(media, 'v.mp4'))}, join(dir, platform + '_' + item + '_1.mp4'));
  copyFileSync(${JSON.stringify(join(media, 'a.m4a'))}, join(dir, platform + '_' + item + '_2.m4a'));
  writeFileSync(join(dir, platform + '_' + item + '.json'), JSON.stringify(item0));
  console.log(JSON.stringify({ ok: true, platform, data: [], error: null })); process.exit(0);
}
console.log(JSON.stringify({ ok: false, error: { code: 'USAGE', message: 'no' } }));
`);
  env = { ...process.env, CATBUS_BIN: `${process.execPath} ${fake}`, OPENFILM_SAVED: join(root, 'Saved') };
});
after(() => rmSync(root, { recursive: true, force: true }));

const cli = (...args) => spawnSync(process.execPath, [script, ...args], { env, encoding: 'utf8' });

test('take 必须写用途，已授权必须写授权', () => {
  assert.match(cli('take', 'youtube', 'abc123').stderr, /--usage/);
  assert.match(cli('take', 'youtube', 'abc123', '--usage', '已授权').stderr, /--license/);
});

test('search 列出候选', () => {
  const r = cli('search', 'youtube', '城市', '夜景');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /abc123/);
});

test('take 合并分轨、写来源记录；check 拦下参考级素材', { skip: !hasFfmpeg && '没有 ffmpeg' }, () => {
  const r = cli('take', 'youtube', 'abc123', '--usage', 'reference', '--tags', '城市,夜景', '--from', '0', '--to', '2');
  assert.equal(r.status, 0, r.stderr);
  const dir = join(root, 'Saved', '网络素材', '参考', 'youtube');
  const files = readdirSync(dir);
  const video = files.find((f) => f.endsWith('.mp4'));
  assert.ok(video, files.join(','));
  assert.ok(!video.includes('/'));
  const rec = JSON.parse(readFileSync(join(dir, `${video}.source.json`), 'utf8'));
  assert.equal(rec.usage, '参考');
  assert.equal(rec.source.url, 'https://example.com/v/abc123');
  assert.equal(rec.source.author.name, '某作者');
  assert.deepEqual(rec.tags, ['城市', '夜景']);
  assert.ok(rec.media.duration > 1 && rec.media.duration < 3);
  assert.match(rec.sha256, /^[0-9a-f]{64}$/);

  assert.match(cli('list', '夜景').stdout, /共 1 条/);

  const project = join(root, 'film');
  mkdirSync(join(project, 'assets', 'video'), { recursive: true });
  copyFileSync(join(dir, video), join(project, 'assets', 'video', 'bg.mp4'));
  const c = cli('check', project);
  assert.equal(c.status, 1);
  assert.match(c.stdout, /不能进成片/);
});
