# 第三方许可

extras/ 里用到的第三方内容。

## Lucide 图标

`skills/kb-explainer/templates/icons.js` 里的图标路径来自 Lucide 0.460（https://lucide.dev），ISC 许可：

```
ISC License

Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
```

## 字体（运行时从网上加载，不随仓库分发）

- 思源黑体 Noto Sans SC、思源宋体 Noto Serif SC：SIL Open Font License 1.1
- Inter：SIL Open Font License 1.1
- 霞鹜文楷 LXGW WenKai（`skills/visual-poem`，经 jsDelivr 的 lxgw-wenkai-webfont 加载）：SIL Open Font License 1.1

## 汉字笔画数据（`skills/visual-poem`，运行时下载到用户项目，不随仓库分发）

- `scripts/strokes.mjs` 从 hanzi-writer-data 2.0.1（https://github.com/chanind/hanzi-writer-data ）下载单字 JSON，数据派生自 Make Me a Hanzi（https://github.com/skishore/makemeahanzi ），字形轮廓来自文鼎 AR PL KaitiM GB / UKai，采用 **Arphic Public License**：允许商用和再分发，再分发数据本身时须附带许可全文（https://raw.githubusercontent.com/skishore/makemeahanzi/master/APL/ARPHICPL.TXT ）。渲染出的视频画面不属于再分发数据。下载时会在项目的 `assets/strokes/SOURCE.md` 记下出处。
- 逐笔动画的做法（中线描边 + 笔画轮廓裁切）参考 hanzi-writer（MIT），代码为重写，未复制。

## 诗文（`skills/visual-poem/data/poems.json`）

- 唐诗原文属于公有领域，按通行本录入；校对参考 chinese-poetry（https://github.com/chinese-poetry/chinese-poetry ，MIT）。

## 声音（`skills/visual-poem`）

- 雨声、风雪、江水、笔声、盖章声、琴声全部由 `scripts/ambience.mjs` 用代码合成（噪声、滤波、Karplus-Strong 拨弦、Freeverb 结构的混响），不含任何录音素材。

## 参考但未复制代码

- HyperFrames（HeyGen，Apache-2.0）：借鉴了组件分类和主题 token 契约的思路，代码全部重写。
