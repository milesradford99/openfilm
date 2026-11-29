---
name: asset-collect
description: 用 catbus 从 YouTube、B 站、抖音、小红书等平台搜索和下载素材，存进个人素材库（Saved/网络素材/），每条记下来源、作者和用途等级（参考 / 引用 / 已授权），出片前自查。找参考片、找评论时要引用的官方演示、备份自己的作品、收集明确授权的素材时使用。
---

# 网络素材收集（catbus）

[catbus](https://github.com/cv-cat/catbus) 是一个外部命令行工具（MIT），一套命令操作十几个平台：搜索、看详情、下载、导出评论，输出统一的 JSON。这份 skill 不带它的代码，只调用它；`scripts/catbus-collect.mjs` 把它下载的东西整理进 OpenFilm 的素材库，并写来源记录。

建立在 `media` 之上：入库后用 `openfilm get my-media` 搜到并 `--take` 进项目，和用户自己的素材走同一条路。

## 先分清用途：三个等级

每条素材入库时**必须**选一个等级，选不出来就是 `参考`。

| 等级 | 是什么 | 能不能进成片 |
|---|---|---|
| `参考` | 别人的作品，用来学结构、节奏、选题、镜头语言 | **不能** |
| `引用` | 介绍、评论某个作品或产品时，引用它本身的几秒（比如讲一个 AI 工具，放它官方演示的片段） | 能，但要短（一般不超过 10 秒，只取说明问题必需的部分），画面上或简介里标出处 |
| `已授权` | 用户自己的作品；明确允许再使用的作品（CC BY 等，要核对原页面写的授权）；买了授权的素材 | 能，`--license` 写明授权，按授权要求署名 |

规则：
- **别人的视频不拿来当背景实拍**。虚化、压暗、调色都不改变它是别人作品这件事，平台的“非原创/搬运”检测也会限流。背景实拍按 kb-explainer 的素材顺序找：用户自己的 → 可商用素材站 → AI 生成。
- 不确定授权时按 `参考` 入库，问用户。
- 平台标题里写着“免费素材”“无版权”不算授权证明；只认原作者页面上写明的授权。

## 运行环境

- 要 Node 22 以上和 ffmpeg（合并分轨、剪片段）。
- 装 catbus：`npm i -g catbus-cli`。YouTube 支持在 catbus 的 GitHub 最新代码里，npm 上的 0.3.0 还没有；等发新版之前，克隆仓库 `npm ci && npm run build`，再设 `CATBUS_BIN="node <克隆目录>/dist/cli/main.js"`。
- **在用户自己的电脑上跑**。国内平台（B 站、抖音、小红书、快手）搜索和下载要先登录：`catbus <平台> auth login` 扫码，登录态存在本机 `~/.catbus/`。云端机器是海外数据中心 IP：YouTube 能搜索，但下载会被 403 拒绝；国内平台容易触发风控。
- 用一个小号登录，控制频率。自动化操作可能触发验证码、限流甚至封号，catbus 作者也声明后果自负。

## 命令

脚本在本 skill 的 `scripts/catbus-collect.mjs`：

```bash
C=extras/skills/asset-collect/scripts/catbus-collect.mjs

node $C search youtube "cursor agent mode demo" --limit 10     # 搜索，列出候选（--sort / --time 透传给 catbus）
node $C search bilibili 城市延时 --limit 20

node $C take youtube <id> --usage 引用 --from 12 --to 20 --tags cursor,演示
node $C take bilibili <BV号> --usage 已授权 --license "自己的作品"
node $C take youtube <id> --usage 参考 --note "开头钩子的节奏好"

node $C list 演示                 # 库里的网络素材，可按 --usage 筛
node $C check <项目文件夹>        # 出片前自查；--write-sources 把出处追加到 assets/SOURCES.md
```

`take` 做的事：调 `catbus <平台> item download --meta` 下载到临时文件夹 → 分轨的视频和音频用 ffmpeg 合成一个文件（给了 `--from/--to` 就只留这一段，按关键帧剪）→ 放进 `Saved/网络素材/<等级>/<平台>/<标题>__<平台>-<ID>.mp4` → 旁边写同名 `.source.json`。

来源记录（`.source.json`）：

```json
{
  "schema": "openfilm-extras/asset-source@1",
  "file": "…mp4", "sha256": "…", "kind": "video",
  "usage": "引用", "license": null,
  "attribution": "作者名 · https://…",
  "source": { "platform": "youtube", "id": "…", "url": "…", "title": "…", "author": { "name": "…", "url": "…" }, "published_at": "…" },
  "clip": { "from": 12, "to": 20 },
  "media": { "duration": 8.0, "width": 1920, "height": 1080 },
  "tags": ["cursor", "演示"], "note": null,
  "fetched_at": "…", "fetched_with": "catbus"
}
```

`check` 按文件内容指纹（sha256）对上记录，所以文件进项目后改名也认得出来：`参考` 级出现在项目 `assets/` 里就报错（退出码 1），`引用` 级列出要标的出处。

## 在工作流里怎么用

1. **选题和研究**（kb-explainer 第 1、2 步）：`search` 看同题视频的标题、播放量，找角度；需要时用 catbus 直接导出评论区（`catbus <平台> comment list <条目> --all -o jsonl`），整理观众真正问的问题，写进 `research.md`，挂链接。
2. **拆参考片**：`take … --usage 参考` 下载，交给 rea-video 等工具拆结构，只学形式。
3. **证据和引用**：讲某个产品时，优先用 agent 自己截的网页截图和录屏；确实要放官方演示视频时，`take … --usage 引用 --from --to` 只取需要的几秒，`shotlist.json` 的 `assets` 里写 `{ "type": "quote", "library": "<文件名>" }`。
4. **自己的作品和授权素材**：`--usage 已授权` 入库，以后每期都能从 `openfilm get my-media` 搜到。
5. **交付前**：跑 `check <项目>`，有 `✗` 就换素材；`引用` 的出处写进字幕角标或视频简介。
