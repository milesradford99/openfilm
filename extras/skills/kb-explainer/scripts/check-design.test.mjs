// node --test extras/skills/kb-explainer/scripts/check-design.test.mjs
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkDesign, checkProject } from './check-design.mjs';

const templates = fileURLToPath(new URL('../templates', import.meta.url));

test('自带的主题和组件都符合设计系统', () => {
  assert.deepEqual(checkDesign(templates), []);
});

test('能抓到写死的颜色、缺 token 的主题和不存在的图标', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kb-design-'));
  try {
    cpSync(templates, dir, { recursive: true });
    writeFileSync(join(dir, 'bad.html'), `<!doctype html><html><head><link rel="stylesheet" href="kb.css"><style>.x { color: #ff0000; font-family: "Arial"; }</style></head>
<body data-duration="2"><i data-icon="no-such-icon"></i><script type="module">import { mount } from './kb.js'; mount();</script></body></html>`);
    writeFileSync(join(dir, 'themes', 'palette-broken.css'), ':root { --palette: "broken"; }');
    const p = checkDesign(dir).join('\n');
    assert.match(p, /bad\.html：写死了颜色 #ff0000/);
    assert.match(p, /bad\.html：写死了字体/);
    assert.match(p, /bad\.html：icons\.js 里没有图标 no-such-icon/);
    assert.match(p, /palette-broken\.css：缺少 --c-accent/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('能抓到切镜前停留太短的页面', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kb-design-'));
  try {
    cpSync(templates, dir, { recursive: true });
    writeFileSync(join(dir, 'late.html'), `<!doctype html><html><head><link rel="stylesheet" href="kb.css"></head>
<body data-duration="11.6"><b data-in="0.2">早</b><b data-stamp="10.5">晚</b><script type="module">import { mount } from './kb.js'; mount();</script></body></html>`);
    assert.match(checkDesign(dir).join('\n'), /late\.html：最后一个动作在 10\.5 秒，离切镜只剩 1\.1 秒，至少留 2 秒/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('项目：背景滤镜要跟主题走，不能手写字幕轨', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kb-project-'));
  try {
    cpSync(templates, join(dir, 'scenes'), { recursive: true });
    writeFileSync(join(dir, 'scenes', 'theme.css'), '@import "themes/palette-mono.css";\n@import "themes/type-hei.css";\n@import "themes/motion-calm.css";\n');
    const film = (filter, extra = '') => `<style>.kb-bg { object-fit: cover; filter: ${filter}; }</style><video class="kb-bg"></video>${extra}`;
    writeFileSync(join(dir, 'film.html'), film('blur(10px) saturate(.55) brightness(.8) sepia(.12)', '<track kind="captions" src="a.vtt">'));
    const p = checkProject(dir).join('\n');
    assert.match(p, /film\.html：\.kb-bg 的滤镜是 blur\(10px\) saturate\(\.55\).*palette-mono\.css 要的是 blur\(10px\) grayscale\(1\)/);
    assert.match(p, /手写了 <track kind="captions">/);
    writeFileSync(join(dir, 'film.html'), film('blur(10px)  grayscale(1) brightness(.75) contrast(1.05)'));
    assert.deepEqual(checkProject(dir), []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('项目：能抓到 film.html 超过页面 data-duration 的截断和带查询参数的 iframe src', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kb-project-dur-'));
  try {
    cpSync(templates, join(dir, 'scenes'), { recursive: true });
    writeFileSync(join(dir, 'scenes', 'theme.css'), '@import "themes/palette-amber.css";\n@import "themes/type-song.css";\n@import "themes/motion-calm.css";\n');
    writeFileSync(join(dir, 'scenes', 'short.html'), `<!doctype html><html><head><link rel="stylesheet" href="kb.css"></head>
<body data-duration="6.0"><b data-in="0.2">早</b><script type="module">import { mount } from './kb.js'; mount();</script></body></html>`);
    writeFileSync(join(dir, 'film.html'), `<style>.kb-bg { object-fit: cover; filter: blur(10px) saturate(.55) brightness(.8) sepia(.12); }</style>
<iframe src="scenes/short.html#t=0,12.4"></iframe>
<iframe src="scenes/short.html?t1=5#t=0,6"></iframe>
<iframe src="./scenes/short.html#t=0,9"></iframe>
<iframe src="scenes/short.html#t=1,6"></iframe>`);
    const p = checkProject(dir).join('\n');
    assert.match(p, /scenes\/short\.html 播到 12\.4 秒，超过页面的 data-duration="6\.0"，后半段动画会卡住/);
    assert.match(p, /src 不能带查询参数/);
    assert.match(p, /播到 9 秒/, '带 ./ 的路径也要查');
    assert.doesNotMatch(p, /播到 6 秒/, '没超过 data-duration 的不报');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
