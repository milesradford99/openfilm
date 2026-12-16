---
name: asset-collect
description: 用 catbus 从 YouTube、B 站、抖音、小红书等平台搜索和下载素材（背景实拍、产品演示、参考片等），存进个人素材库（Saved/网络素材/），每条记下来源链接和作者。需要从视频平台找素材、下载参考片、导出评论区时使用。
---

# 网络素材收集（catbus）

[catbus](https://github.com/cv-cat/catbus) 是一个外部命令行工具（MIT），一套命令操作十几个平台：搜索、看详情、下载、导出评论，输出统一的 JSON。这份 skill 不带它的代码，只调用它；`scripts/catbus-collect.mjs` 把它下载的东西整理进 OpenFilm 的素材库，并写来源记录。

建立在 `media` 之上：入库后用 `openfilm media get my-media` 搜到并 `--take` 进项目，和用户自己的素材走同一条路。

**素材怎么用由用户自己把控**：下载下来的素材可以直接用在成片里，包括做背景实拍。agent 不替用户判断版权，也不拦；只负责把每个文件的来源记清楚，用户需要时能查到、能署名。

## 运行环境

- 要 Node 22 以上和 ffmpeg（合并分轨、剪片段）。
- 装 catbus：`npm i -g catbus-cli`。YouTube 支持在 catbus 的 GitHub 最新代码里，npm 上的 0.3.0 还没有；等发新版之前，克隆仓库 `npm ci && npm run build`，再设 `CATBUS_BIN="node <克隆目录>/dist/cli/main.js"`。
- **在用户自己的电脑上跑**。国内平台（B 站、抖音、小红书、快手）搜索和下载要先登录：`catbus <平台> auth login` 扫码，登录态存在本机 `~/.catbus/`。云端机器是海外数据中心 IP：YouTube 能搜索，但下载会被 403 拒绝；国内平台容易触发风控。
- **控制频率，按人类速度操作**：同一平台不要并发或连发请求，每次只跑 1 条搜索或 1 条下载，避免触发验证码、限流或封号。
- **小红书特别注意**：`take xhs` 必须传搜索结果里**带 `xsec_token` 的完整链接**（不要传裸 ID）；如果之前触发过 461 导致 cookie 失效，先跑 `catbus xhs auth logout -a default` 再重新 `catbus xhs auth login`。

## 命令

脚本在本 skill 的 `scripts/catbus-collect.mjs`：

```bash
C=extras/skills/asset-collect/scripts/catbus-collect.mjs

node $C search youtube "city night timelapse 4k" --limit 10   # 搜索，列出候选（--sort / --time 透传给 catbus）
node $C search bilibili 城市延时 --limit 20

node $C take youtube <id> --from 12 --to 40 --tags 城市,夜景     # 下载，只留 12–40 秒
node $C take bilibili <BV号> --tags 键盘,特写 --note "适合讲效率的段落"

node $C list 夜景                       # 库里的网络素材，可按 --platform 筛
node $C sources <项目文件夹> --write     # 列出项目里用到的网络素材和来源，追加到 assets/SOURCES.md
```

`take` 做的事：调 `catbus <平台> item download --meta` 下载到临时文件夹（catbus 0.3.0 不认 `--meta` 时自动改为不带它下载，再用 `item get` 补标题和作者）→ 分轨的视频和音频用 ffmpeg 合成一个文件（给了 `--from/--to` 就只留这一段，按关键帧剪）→ 放进 `Saved/网络素材/<平台>/<标题>__<平台>-<ID>.mp4` → 旁边写同名 `.source.json`。

来源记录（`.source.json`）：

```json
{
  "schema": "openfilm-extras/asset-source@1",
  "file": "…mp4", "sha256": "…", "kind": "video",
  "license": null,
  "attribution": "作者名 · https://…",
  "source": { "platform": "youtube", "id": "…", "url": "…", "title": "…", "author": { "name": "…", "url": "…" }, "published_at": "…" },
  "clip": { "from": 12, "to": 40 },
  "media": { "duration": 28.0, "width": 1920, "height": 1080 },
  "tags": ["城市", "夜景"], "note": null,
  "fetched_at": "…", "fetched_with": "catbus"
}
```

`--license` 可选，知道授权时写上（比如 "CC BY 4.0"、"自己的作品"）。`sources` 按文件内容指纹（sha256）对上记录，所以文件进项目后改名也认得出来。

## 在工作流里怎么用

1. **选题和研究**（kb-explainer 第 1、2 步）：`search` 看同题视频的标题、播放量，找角度；需要时用 catbus 直接导出评论区（`catbus <平台> comment list <条目> --all -o jsonl`），整理观众真正问的问题，写进 `research.md`，挂链接。
2. **背景实拍与水印处理**：按 `shotlist.json` 每段的 `background.query` 搜索，挑画面干净、少字幕、镜头稳的；用 `--from/--to` 只取需要的一段（背景一般 10 到 30 秒够用），`--tags` 写上画面内容，下次直接 `list` 或 `openfilm media get my-media` 找。`background.source` 填入库后的文件名。
   - **水印现状**：抖音、小红书经 `catbus` 下载的是无平台角标的原流；B 站部分稿件在左上/右上角自带 `UP主 | bilibili` 烧录水印。本工具不做破坏画质的 AI 抹除重编码——入库后用 `openfilm film look <素材>` 看一眼：角落小水印在 `film.html` 里把这条视频的框放得比画面大一点、超出部分自然裁掉（如 `left: -115px; top: -65px; width: 2150px; height: 1210px`，四边各裁约 6%；配合 `object-position` 往水印的反方向偏），就能推出画面外。不要在片段的 style 里写静态 `scale` 或 `transform`：OpenFilm 只允许用框的位置和大小摆放片段，这类写法会报错；`kb-push` 动画里的 `scale` 不受影响；水印压在画面中间的直接换一条。
3. **产品演示、证据画面**：讲某个工具时，下载它官方的演示视频，截需要的几秒做证据窗。
4. **拆参考片**：下载同类爆款，交给 rea-video 等工具拆结构和节奏。
5. **交付前**：跑 `sources <项目> --write`，来源统一记进 `assets/SOURCES.md`。
