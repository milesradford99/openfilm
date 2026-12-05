# 设计系统

所有画面页共用一套设计系统：组件只写结构和时间，颜色、字体、动效都来自主题。换风格只改项目里的 `scenes/theme.css`，组件一个字不动。

## 文件

把 `templates/` 整个复制到项目的 `scenes/`（画面页和它们共用的文件放在一起）：

| 文件 | 作用 | 改不改 |
|---|---|---|
| `theme.css` | 这一期用哪套配色、字体、动效（三行 `@import`） | 每期按选题改 |
| `themes/palette-*.css` | 配色：颜色、遮罩、背景滤镜 | 加新主题时加文件 |
| `themes/type-*.css` | 字体：字族、字重、字距 | 同上 |
| `themes/motion-*.css` | 动效：入场方式、时长、间隔 | 同上 |
| `kb.css` | 版式 token（网格、字号、间距、线宽）和基础类名 | 不改 |
| `kb.js` | 动画引擎：`data-*` 属性 → 每帧画面，只取决于 t | 不改 |
| `icons.js` | 线性图标（Lucide） | 缺图标时加 |
| `*.html` | 组件 | 复制后改字和时间 |

`amber.css`、`amber.js` 是 v0.1 的旧入口，老项目照常能用，新项目不用管它们。

## 三套主题

| 主题 | `theme.css` 写法 | 气质 | 适合 |
|---|---|---|---|
| 琥珀胶片（默认） | `palette-amber` + `type-song` | 暖黑、米白、低饱和琥珀，宋体标题。电影纪录片感 | 人文、健康、观点 |
| 墨白 | `palette-mono` + `type-hei` | 近黑、纯白、信号橙红，黑体标题。瑞士编辑风 | 商业、社会、观点 |
| 石墨冷光 | `palette-graphite` + `type-hei` | 冷灰、清冷白、雾蓝，黑体标题。克制的科技感 | 科技、AI、数码 |

动效默认 `motion-calm`（沉稳）；快讯、测评类换 `motion-snappy`（利落）。配色和字体也可以交叉搭配，比如琥珀配黑体。

**背景视频的滤镜**：画面页在 iframe 里，碰不到下层的背景视频，所以 `film.html` 的 `<style>` 里要手抄当前配色的 `--bg-filter`（在 `palette-*.css` 里）。换主题时这一行最容易忘改，跑 `node scripts/check-design.mjs <项目文件夹>` 会提示不一致：

```css
.kb-bg { object-fit: cover; filter: blur(10px) saturate(.55) brightness(.8) sepia(.12); } /* 琥珀胶片 */
@keyframes kb-push { from { scale: 1.04 } to { scale: 1.1 } }
```

背景视频：`<video src="assets/bg/xxx.mp4#t=…" class="kb-bg" muted style="animation: kb-push var(--clip-length) linear both">`。重虚化之后实拍只是质感，不和前景抢；起始放大到 1.04，避免虚化后边缘露黑。

**素材从哪来**：云端下不了 Pexels、Pixabay，可以直接下 Mixkit（`https://mixkit.co/free-stock-video/<关键词>/` 找片，文件在 `https://assets.mixkit.co/videos/<编号>/<编号>-720.mp4`，免费可商用、不用署名）；背景要重虚化，720p 就够。国内平台的素材用 catbus 在用户电脑上下。

没有视频时用 16:9 静态摄影图，时长也写在 `#t=` 里（从第几秒到第几秒），不用 `dur` 属性：

```html
<img src="assets/bg/xxx.jpg#t=0,5" class="kb-bg" style="animation: kb-push var(--clip-length) linear both">
```

**具象内容放进画框**：背景重虚化之后看不清具体东西。要让观众看清一个实验、一件文物、一个现场，用 `photo-points.html` 或 `photo-mechanism.html`：清晰的照片放在 `.kb-photo` 画框里，`data-push` 整镜缓推，`.kb-corner` 角标写年份或出处。

遮罩 `mask.html` 铺满全片，放在背景视频的上一条轨，`#t=` 写全片秒数。它读主题的遮罩 token，会自动换色，并带一层每 1/12 秒换一次的胶片颗粒。

## 视觉规则

这些规则是 v0.2 改版的核心：第一版用了渐变字、发光、圆框图标、彩色描边卡片，看着像 PPT 模板。

1. **一页只有一处重点色**：一个词（`.kb-accent` / `.kb-big`）、一根线或一个数字。其余是主文字 `--c-text` 和次要文字 `--c-dim`。
2. **对齐网格**：左右边距 160px，12 栏（栏宽 100、间距 40）。讲信息的页左对齐到 `var(--grid-x)`；只有一个词的冲击页（砸字、大问号、巨数字、CTA）居中。
3. **字号阶梯**：`--t-hero` 168、`--t-big` 112、`--t-h1` 72、`--t-h2` 48、`--t-body` 34、`--t-small` 30、`--t-label` 24。一页最多用三级，相邻两级拉开差距。大字收紧字距，小标签放宽。
4. **字重对比**：标题用主题的展示字重，正文和标签用 400 到 500。不要整页都是最粗的一档。
5. **线代替框**：细线 `--line` 2px（坐标轴、引线、分隔），粗线 `--line-bold` 4px（数据线、划线）。卡片 `.kb-card` 只给聊天窗、证据窗这类本来就有框的东西，不加彩色描边和大阴影。
6. **序号代替图标**：能用 01、02 就用序号（`.kb-index`）。要用图标时不加圆框，颜色用 `--c-dim`。
7. **背景只当质感**：重虚化、压暗。前景不靠发光或描边“救”可读性。
8. **动效克制**：默认 `rise`，文字从一条看不见的基线里升出来，指数缓出。弹出（pop）和砸下（slam）只给全片最重要的一两个瞬间。
9. **克制文字**：画面只放锚点，一页不超过 20 个字，不加英文副标题（见 `writing.md`）。
10. **安全区**：底部 180px 留给字幕，任何元素不进入；不出画，不互相重叠。
11. **停留**：每镜最后一个动作开始后至少停 2 秒再切（短镜头留 40%），见 `pacing.md`。
12. **真实素材为主体**：一集里大多数镜头的主体要是真实媒体：新闻和官网的整页截图（`web.html` 推近 + 高亮）、产品界面和官方视频、实拍、人物照片、社媒帖子。文字组件只做角标、一两行锚点和少数数据页。法律集 v1 几乎全是文字卡，用户的评价是“全程都是文字 PPT，一点媒体素材都没有”。做镜头表时先列素材清单，每段口播先找能拍到的真东西，找不到再用组件。实拍和产品视频不要重虚化（`.kb-clear`：只压一点亮度和饱和度），它们本身就是内容。

## token 一览

主题文件必须提供的 token（`scripts/check-design.mjs` 会检查）：

| 类别 | token |
|---|---|
| 配色 | `--palette` 名字；（可选 `--photo-filter`：画框里清晰照片的调色）`--ink-rgb` 底色、`--accent-rgb` 重点色（都写成 `R G B`，方便 `rgb(var(--accent-rgb) / .2)`）；`--c-accent`、`--c-text`、`--c-dim`、`--c-faint`（细线、未选中）、`--c-warn`（只用于否定）、`--c-ok`；`--big-fill`；`--card-bg`、`--card-line` |
| 遮罩 | `--mask-tint` 染色、`--mask-top` / `--mask-mid` / `--mask-bottom` 上中下的压暗程度、`--vignette` 暗角、`--grain` 颗粒、`--bg-filter` 背景视频滤镜 |
| 字体 | `--type` 名字；`--f-display` 标题、`--f-body` 正文、`--f-label` 标签和序号、`--f-mono`、`--f-num` 大数字；`--w-display`、`--w-num` 字重；`--display-track` 大字字距；`--display-scale` 这款字偏小时放大 |
| 动效 | `--m-fx` 默认入场方式、`--m-in` 入场时长、`--m-y` 位移、`--m-pop` / `--m-back` 弹出、`--m-stagger` 逐个入场的间隔 |

`kb.css` 里的版式 token（`--grid-x`、`--t-*`、`--s-*`、`--line`、`--r-card` 等）所有主题共用。

## 扩展

### 加一套主题

1. 复制一个最接近的 `themes/palette-*.css`，改名、改值。重点色挑一个就够；`--c-dim`、`--c-faint` 用主文字色加透明度，保证同一色调。
2. 字体不够用时，同样复制 `type-*.css`。**只收 SIL OFL 这类明确允许商用的字体**；“官方说免费”但协议不标准的不收。中文大字体从 Google Fonts 或 jsDelivr 的切片字体（`@chinese-fonts/*`）加载，按需下载，不用整包。
3. 跑 `node extras/skills/kb-explainer/scripts/check-design.mjs`，确认 token 齐全。
4. 用 `openfilm look` 看 4 个代表页（钩子大字、标注、一对多、增长折线）在新主题下的样子，再写进上面的主题表。

### 加一个组件

1. 从 `templates/_blank.html` 开始，一镜一页，`<body data-duration="秒">`。
2. 只用 token：颜色 `var(--c-…)`、字体 `var(--f-…)`、字号 `var(--t-…)`、间距 `var(--s-…)`。不写 `#hex`、`rgb(数字)` 和字体名，否则换主题时它不会跟着变。要浅色叠加用 `color-mix(in srgb, var(--c-text) 8%, transparent)` 或 `rgb(var(--accent-rgb) / .1)`。
3. 动画只写 `data-*` 属性（见 `kb.js` 里 `mount()` 的注释）。实在要特殊动画（天平偏转、摆锤、齿轮），把函数传给 `mount`：`mount((t) => { … })`，它每帧在内置动作之后调用，只能用 t 和 `kb.js` 导出的纯函数（`lerp`、`prog`、`easeInOut`…）算画面。例子见 `photo-mechanism.html`。
4. 单行锚点加 `data-fit`：不折行，放不下自动缩字号；在组件注释里写上建议字数。
5. 带 `data-in` 的元素会被引擎设置 `translate`、`scale`、`clip-path`，布局不要靠这几个属性（用 `left`、`top`、`margin`）。
6. 跑 `check-design.mjs`，换三套主题各 `openfilm look` 一次，再把它加进 `components.md` 的清单。

### 加图标

从 lucide.dev 复制 `<svg>` 里面的内容，按格式加进 `icons.js`，页面里写 `<i data-icon="名字"></i>`。
