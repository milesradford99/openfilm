# extras：这个 fork 自己加的东西 · v0.3

这个文件夹放 fork 自己新增的 skill 和插件，不改上游 OpenFilm 的文件，所以合并上游时不会冲突。版本和每版改了什么见 [CHANGELOG.md](CHANGELOG.md)。

| 名称 | 做什么 | 状态 |
|---|---|---|
| `skills/kb-explainer` | 横屏口播知识视频 | v0.2：设计系统、三套主题、34 个组件；本地 MLX Qwen3-TTS 配音 |
| `skills/visual-poem` | 短版竖屏视觉诗（古诗逐笔书写、短句晕染） | v0.1：雨窗/雪夜/水墨三个循环场景，代码合成声音，无需配音 |
| `skills/asset-collect` | 用 catbus 从视频平台收集素材进素材库 | v0.1：搜索、下载入库、来源记录 |
| `providers/qwen-mlx` | 本地 MLX Qwen3-TTS 配音 provider（女声/男声） | v0.1：不走云端 API，Apple Silicon 本地合成 + 声纹防变声 |

## skills/kb-explainer：口播知识视频

教 agent 做横屏口播知识视频：选题 → 研究 → 口播稿 → 画面表 → 20 秒样片 → 本地 MLX Qwen3-TTS 配音（按片生成）→ 全片。

### 设计系统

组件只写结构和时间，颜色、字体、动效来自主题。换风格只改项目里 `scenes/theme.css` 的三行。自带三套主题：琥珀胶片（默认）、墨白、石墨冷光，字体全部是 SIL OFL 协议，可以免费商用。规则和扩展方法见 `skills/kb-explainer/references/design-system.md`。加了主题或组件后跑一下体检：

```bash
node extras/skills/kb-explainer/scripts/check-design.mjs
```

### 安装

OpenFilm 从“个人 Skills 文件夹”读取自己的 skill。把这个文件夹链接过去（改了仓库里的文件会直接生效）：

```bash
# macOS
ln -s "$(pwd)/extras/skills/kb-explainer" ~/Movies/OpenFilm/Skills/kb-explainer
# Windows / Linux：放到 ~/Videos/OpenFilm/Skills/；或设环境变量 OPENFILM_SKILLS 指向别的文件夹
```

也可以只给某个项目用：复制到那个项目的 `skills/kb-explainer/`。注意 新版 OpenFilm，项目里的技能要在 Studio 里点“允许”才会交给 agent，文件一改就要重新允许；所以更推荐上面的软链接装法。

装好后在 Studio 的 Community 窗口里能看到“口播知识视频”，打开开关即可。对 agent 说“用口播知识视频的流程做一期关于……的视频”。

### 本地配音（providers/qwen-mlx）

配音不走云端 API，使用本机 Apple Silicon 的 MLX Qwen3-TTS（`mlx-community/Qwen3-TTS-12Hz-1.7B-Base-8bit`），内置两个克隆音色：
- `female`（播客女声，`voices/B-host-female.wav`）
- `male`（播客男声，`voices/A-host-male.wav`）

安装 provider（无需 API Key）：

```bash
mkdir -p ~/.openfilm/providers/qwen-mlx
ln -sf "$(pwd)/extras/providers/qwen-mlx/provider.mjs" ~/.openfilm/providers/qwen-mlx/provider.mjs
```

默认优先使用 `OPENFILM_QWEN_MLX_PYTHON`、`extras/providers/qwen-mlx/.venv/bin/python` 或 `~/projects/personal-podcast/.venv/bin/python`（需安装 `mlx-audio`、`numpy`、`soundfile`、`sherpa-onnx` 及系统 `ffmpeg`）。安装后在 Studio 设置 › Services 里把 Voice-over（TTS）选为 **Qwen3-TTS (MLX Local)** 即可，命令行也支持 `openfilm media get tts --via qwen-mlx --voice female|male`。

## skills/visual-poem：短版视觉诗

15–40 秒竖屏：古诗一笔一笔写在代码生成的场景上（雨夜窗、雪夜、水墨），或现代短句逐字晕染显出；写完盖一方印，其他句变淡，只留重点句。不配音、不用外部素材，雨声、风雪、笔声、琴声都由代码合成，零成本、零授权问题。

```bash
ln -s "$(pwd)/extras/skills/visual-poem" ~/Movies/OpenFilm/Skills/visual-poem   # 装进个人 Skills 文件夹
```

对 agent 说“用视觉诗做一条《春晓》”或“把这句话做成视觉诗：……”。三条样片的做法在 `skills/visual-poem/examples/`。

## skills/asset-collect：网络素材收集（catbus）

用外部工具 [catbus](https://github.com/cv-cat/catbus) 从 YouTube、B 站、抖音、小红书等平台搜索、下载素材（背景实拍、产品演示、参考片），存进 OpenFilm 的素材库 `Saved/网络素材/<平台>/`，每个文件旁边有一份 `.source.json` 记下来源链接和作者。`openfilm media get my-media` 能直接搜到这些文件。素材怎么用由使用者自己把控。

### 安装

```bash
ln -s "$(pwd)/extras/skills/asset-collect" ~/Movies/OpenFilm/Skills/asset-collect   # 和上面一样，放进个人 Skills 文件夹
npm i -g catbus-cli          # 需要 Node 22+；还要装 ffmpeg
catbus bilibili auth login   # 国内平台先扫码登录一次（登录态只存在本机）
```

YouTube 支持暂时只在 catbus 的 GitHub 最新代码里：克隆后 `npm ci && npm run build`，设 `CATBUS_BIN="node <克隆目录>/dist/cli/main.js"`。

在自己电脑上跑：云端服务器的 IP 下载 YouTube 会被拒绝，国内平台也容易触发风控。用法见 `skills/asset-collect/SKILL.md`。
