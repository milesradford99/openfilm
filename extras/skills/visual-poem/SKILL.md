---
name: visual-poem
description: 做短版视觉诗（15–40 秒竖屏，发小红书、抖音）：古诗一笔一笔写在代码生成的场景上（雨夜窗、雪夜、水墨），或现代短句逐字晕染显出；不用配音，环境声、笔声和琴声全部由代码合成。当用户要做古诗视频、诗词动效、短句文案视频、“视觉诗”时使用。先读它再开始。
---

# 短版视觉诗

一首诗或一句话就是一条视频：场景是代码画的，会一直轻轻动（雨水滑下玻璃、雪落、雾飘）；字一笔一笔写上去，写完盖一方印，其他句子变淡，只留最想让人记住的那一句；最后字慢慢淡去，回到只有场景的画面，平台循环播放时首尾接得上。

不配音、不加字幕、不用外部素材。画面、字形、声音都是生成的，诗文是公有领域，没有版权和配音成本。

这份 skill 建立在 `film`（film.html 和画面页怎么写）之上，那里讲过的不再重复。

## 工作流程：五步

| 步骤 | 产物 | 要用户确认吗 |
|---|---|---|
| 1. 选诗 / 写短句 | `brief.md`：诗或句子、场景、主题、重点句、发哪个平台 | 原创短句**要**（草稿给用户挑）；古诗不用 |
| 2. 搭画面 | `scenes/`：复制 `templates/`，改诗句页和场景参数 | 否 |
| 3. 笔画和声音 | `assets/strokes/`、`assets/audio/` | 否 |
| 4. 体检和自查 | `check-poem.mjs` 通过，`openfilm film look` 看过 | 否 |
| 5. 交给用户 | Studio 里预览；用户要文件时再渲染 | 用户审片 |

### 1. 选诗 / 写短句

- **古诗**：先从 `data/poems.json` 挑（15 首，已逐字校对，标了推荐场景和重点句）。清单外的诗，对照两个来源逐字校对（如 [chinese-poetry](https://github.com/chinese-poetry/chinese-poetry) 和古诗文网），用通行本。绝句最合适；律诗 8 句也能放下，但会到 40 秒左右。
- **短句**：用户自己写，或从 `data/lines.json` 的草稿里挑、照着写。规则见 `references/writing.md`。不用现代作家的名句，大多还在版权期内。
- 诗配场景按诗里的意象：雨 → 雨夜窗；雪、月、夜 → 雪夜；山水、江、舟、松、云 → 水墨。

### 2. 搭画面

把 `templates/` 整个复制到项目的 `scenes/`。每条视频由三到四层组成（film.html 里从上到下）：

1. （可选）近景层：`snow-night.html` 设 `data-layer="near"`，只有近处的虚雪片，盖在字上，做出前后景深
2. 诗句页：`poem.html`（古诗，竖排逐笔写）或 `line.html`（短句，横排逐字晕染）
3. 场景页：`rain-window.html`、`snow-night.html`、`ink-wash.html`
4. 声音：`ambience.wav`、`brush.wav`、`music.wav` 各一条轨

主题在 `scenes/theme.css`，两行：配色 `night`（墨夜，配雨窗、雪夜）或 `paper`（宣纸，配水墨）；字体 `kai`（霞鹜文楷，默认）或 `song`（思源宋体，只适合晕染显字的短句）。

诗句页的写法和参数见 `references/pages.md`，场景参数写在每个场景文件开头的注释里。要点：
- 改诗只改 `.vp-line` 里的字；重点句加 `data-accent`（一页一句）。
- 诗句页自己算时长（字越多、笔画越多越长），film.html 里诗句页不写 `#t`；**场景页写 `#t=0,秒数`，秒数等于诗句页时长**（体检脚本会打印）。
- 印章 `.vp-seal` 里是频道名或闲章，1–4 个字。默认“夜读”只是占位，换成用户的频道名。
- 想换雨滴、雪花、山形的排布，改场景的 `data-seed`。

竖屏 film.html（以《夜雨寄北》为例，三条样片的完整写法在 `examples/`）：

```html
<meta name="viewport" content="width=1080, height=1920">
<section><iframe id="poem" src="scenes/poem.html"></iframe></section>
<section><iframe id="rain" src="scenes/rain-window.html#t=0,28"></iframe></section>
<section><audio id="brush" src="assets/audio/brush.wav"></audio></section>
<section><audio id="ambience" src="assets/audio/ambience.wav"></audio></section>
```

横屏也能用：把 viewport 改成 1920×1080，诗句和场景都按舞台大小自动排版，不用改页面。

### 3. 笔画和声音

```bash
node <skill>/scripts/strokes.mjs <项目>                     # 下载诗句里每个字的笔画数据到 assets/strokes/
node <skill>/scripts/ambience.mjs <项目> --scene rain --page scenes/poem.html            # 雨声 + 笔声 + 盖章声
node <skill>/scripts/ambience.mjs <项目> --scene snow --page scenes/line.html --music qin # 风雪 + 琴
```

- `--scene`：`rain` 雨打玻璃 | `snow` 风雪 | `ink` 江风水声。`--music qin` 加一轨稀疏的五声音阶拨弦。`--seed` 换一种随机。
- 笔声从诗句页算出的同一张时间表生成，每一笔落下时有一下，和画面对得上。**改了诗句或时间参数，要重新跑一次**。
- 三条声音已经按相对电平对好，film.html 里音量都写 1，再跑一次 `openfilm film look --loudness=-16 --apply` 定总响度（安静内容用 -16，不用口播的 -14）。
- 古诗配雨窗、水墨时用笔声；短句是晕染显字，没有笔声，配琴更好。

### 4. 体检和自查

```bash
node <skill>/scripts/check-poem.mjs <项目> [--text 发布文案.txt]
```

它会查：古诗和通行本逐字比对、缺笔画数据、每句字数、印章字数、重点句只有一句、场景够不够长、诗句和文案里有没有功效宣传词。

然后 `openfilm film look 0 <写到一半> <盖章后> <最后一秒>` 看四个时刻：
- 第 0 帧有诗题和场景（平台拿首帧做封面）。
- 字在安全区：竖屏右侧 150px、底部 400px 有平台按钮和文案，字不要进去（默认排版已经避开）。
- 盖章后只有重点句是亮的，印章是全片唯一的颜色。
- 最后一秒字已淡尽，只剩场景，循环回到开头时不跳。

### 5. 交给用户

用户在 Studio 里预览、导出。用户要视频文件时才 `openfilm film render --loudness=-16`（约每 10 秒画面 1 分钟）。附上发布建议：

- **标题和文案**：诗题 + 一句看画面的感受，不解释诗意；发布时勾选平台的 AI 生成标识，文案里写“画面由代码生成”。
- **不用功效词**：不写疗愈、治愈、助眠、解压、432Hz 这类，平台会判医疗功效宣传。
- **一条一首**：每条的诗和场景参数都不同（换 seed、换场景），不批量换皮，避免被判同质化内容。

## 视觉规则

- **克制**：一帧只有一处颜色，就是印章（朱砂）；字是旧纸白或焦墨。不加发光、描边、渐变字、花字体。
- **留白**：诗只占画面中间一块，四周是场景。不要把字放大铺满。
- **一句重点**：重点句写得更慢，盖章后其他句子变淡。重点句挑诗里最有画面、最戳人的一句，不一定是最后一句。
- **节奏**：一个字 0.4–0.8 秒，换列停 0.7 秒；全部写完后至少停 3.5 秒再淡出，给人读完和截图的时间。

## 交付前自查

- `check-poem.mjs` 通过（退出码 0）。
- 看过上面四个时刻；字没有出画、没有压到平台按钮区。
- 声音：`openfilm film look --loudness=-16 --apply` 跑过；开头 1 秒内有声音（环境声淡入）。
- 原创短句用户点过头；印章换成了用户的频道名。
