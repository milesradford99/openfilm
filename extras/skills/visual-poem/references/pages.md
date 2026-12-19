# 诗句页和场景页

## 诗句页（poem.html / line.html）

```html
<main class="vp-poem" data-layout="vertical" data-look="glass" data-reveal="write" data-seed="7">
  <div class="vp-body">
    <div class="vp-head"><span class="vp-title">夜雨寄北</span><span class="vp-author">李商隐</span></div>
    <p class="vp-line">君问归期未有期</p>
    <p class="vp-line" data-accent>何当共剪西窗烛</p>
    <div class="vp-tail"><span class="vp-seal rough">夜读</span></div>
  </div>
</main>
<script type="module" src="vp.js"></script>
```

| 属性 | 取值 | 说明 |
|---|---|---|
| `data-layout` | `vertical` / `horizontal` | 竖排从右往左（古诗）；横排左对齐（短句） |
| `data-reveal` | `write` / `ink` | 逐笔书写（需要笔画数据）；逐字晕染显出 |
| `data-look` | `glass` / `ink` / `plain` | 写在起雾玻璃上（发虚、偶尔往下淌）；纸上墨迹（边缘有毛）；不加质感 |
| `data-seed` | 整数 | 玻璃上哪些字会淌水 |
| `data-accent`（加在 `.vp-line` 上） | — | 重点句：写得慢，盖章后其他句变淡。一页一句 |

时间参数（秒，都可省，默认值在 `vp-timeline.js` 的 `DEFAULTS`）：

| 属性 | 默认 | 作用 |
|---|---|---|
| `data-start` | 1.4 | 第一笔之前停多久 |
| `data-char-base` / `data-per-stroke` | 0.3 / 0.052 | 写一个字用时 = 基础 + 每笔 × 笔画数 |
| `data-overlap` | 0.12 | 下一个字提前起笔的比例 |
| `data-line-gap` | 0.7 | 换列（换行）停顿 |
| `data-accent-slow` | 1.3 | 重点句放慢倍数 |
| `data-ink-char` / `data-ink-stagger` | 0.9 / 0.16 | 晕染显字：每个字用时 / 相邻两字间隔 |
| `data-seal-gap` | 0.8 | 最后一笔到盖章 |
| `data-hold` | 3.6 | 盖章后停留 |
| `data-outro` | 1.6 | 淡出 |
| `data-duration` | — | 想要更长时填总时长，多出来的加在停留上 |

位置：竖排默认居中、略偏左上（避开平台按钮），要挪就在页面的 `<style>` 里改 `.vp-poem` 的 `--shift-x`、`--shift-y`，或像 `examples/jiang-xue` 那样用 `align-items:flex-start; padding-top:13vh` 把诗放到上方留白里。字号改 `--char`（默认舞台短边的 8%）。

笔画数据：`assets/strokes/<字>.json`，由 `scripts/strokes.mjs` 下载。缺数据的字（标点、生僻字）自动改成晕染显字，不会空着。

## 场景页

所有场景：
- 画面只由 t 决定，所有运动以 `data-loop` 秒为周期（默认 24），第 0 秒和第 loop 秒是同一张画面，可以无缝循环成任意长度。
- `data-seed` 换排布。
- 没有自己的时长，film.html 里写 `#t=0,秒数`。

| 场景 | 主题 | 主要参数 |
|---|---|---|
| `rain-window.html` 雨夜窗 | night | `data-drops` 大水滴数、`data-beads` 小水珠密度、`data-lights` 灯光多少、`data-warm` 暖光比例 |
| `snow-night.html` 雪夜 | night | `data-layer` all / far / near、`data-snow` 雪量、`data-wind` 风、`data-moon` 0 关月亮 |
| `ink-wash.html` 水墨 | paper | `data-peaks` left / right / both、`data-horizon` 江面高度、`data-boat` 0 去掉小舟、`data-snow` 加雪 |

雪夜做景深：同一个场景放两份，下面一份 `data-layer="far"`（在诗句下面），上面一份 `data-layer="near"`（在诗句上面），两份用同一个 `data-seed`。

## 加一个场景

从 `vp-scene.js` 的 `scene({ setup, draw })` 开始：`setup` 里把不动的东西（天空、山、纸纹）画到离屏画布上，`draw(ctx, t)` 每帧只画会动的东西。动的东西都写成 `t / loop` 的周期函数（位置用 `mod`，摆动用整数圈的 `sin`），保证首尾相接。不要从 Shadertoy 复制着色器代码（默认 CC BY-NC-SA，不能商用），只参考思路。
