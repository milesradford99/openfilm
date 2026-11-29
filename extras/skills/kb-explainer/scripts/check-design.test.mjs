// node --test extras/skills/kb-explainer/scripts/check-design.test.mjs
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkDesign } from './check-design.mjs';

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
