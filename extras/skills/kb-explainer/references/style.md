# 琥珀胶片：视觉规范

颜色和字体都在 `templates/amber.css` 的 `:root` 里，要改风格只改那里。

## 颜色

| 变量 | 值 | 用在哪 |
|---|---|---|
| `--amber-hi` → `--amber-deep` | #fff4e0 → #ff9d2e | 渐变大字（上奶白、下琥珀） |
| `--amber` | #ffb547 | 重点色：英文标签、圆点、打勾、高亮框 |
| `--amber-sub` | #e9c99a | 英文小字、次要说明 |
| `--ink` | #140c06 | 遮罩的暖黑 |
| `--card` | 暖黑，不透明度 80% | 卡片底 |
| `--warn` | #ff5a3c | 只用于否定：划掉、红叉、“全忘了”印章 |

一页里琥珀色最多出现在两处，其余用白色。

## 字体

- 大字：Noto Serif SC 900（宋体粗），压在视频上要有分量。
- 正文、小标题、字幕：Noto Sans SC 700 到 900。
- 英文小字、网址、数字标签：JetBrains Mono，字距拉开。
- 渲染机器不能联网时，把三种字体下载到项目 `assets/fonts/` 并改成本地 `@font-face`。

## 底层视频与遮罩

film.html 的 `<style>` 里加：

```css
.kb-bg { object-fit: cover; filter: blur(1.5px) saturate(.7); }
@keyframes kb-push { from { scale: 1 } to { scale: 1.06 } }
```

背景视频：`<video src="assets/bg/xxx.mp4#t=…" class="kb-bg" muted style="animation: kb-push var(--clip-length) linear both">`。没有视频时用静态摄影图：`<img src="assets/bg/xxx.jpg#t=0,6" class="kb-bg" style="left: 0px; top: 0px; width: 1920px; height: 1080px; animation: kb-push 6s linear both">`。

遮罩 `mask.html` 一条铺满全片，放在背景视频的上一条轨。它没有自己的时长，要在 `#t=` 里写全片秒数：

```html
<section>
  <iframe id="mask" src="scenes/mask.html#t=0,132" at="0"></iframe>
</section>
```

注意：每个画面页都是 film.html 里的一个 iframe，页面内部的 `mix-blend-mode`、`backdrop-filter` 碰不到下层轨道的视频。要混合或调色，把样式写在 film.html 里那个 `<iframe>` 或 `<video>` 元素的 style 上（如背景视频加 `filter: sepia(.3)`）；页面内部只用半透明颜色叠加。

## 克制

画面只放锚点：核心词、数字、证据图、印章。旁白说过的不再用字复述；英文副标题、卡片英文小标、说明小字默认都不加。一页不超过 20 个字（截图里的字不算）。细则见 `references/writing.md`。

## 版式（1920×1080）

- 顶部小标题 `.kb-head`：可选，全片最多三分之一的页用。中心线上，距顶 150px；钩子页用 `.kb-head.mid`（距顶 290px）配下方大字。英文副标题 `<i>` 默认不写。
- 大字：钩子关键词 150px，章节大字 120 到 150px；一行最多 6 个字。
- 卡片区：左右各留 200px 边距；两张卡并排时间距不少于 60px。
- 底部 180px 留给字幕，任何元素不进入。
