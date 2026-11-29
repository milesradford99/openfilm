# extras：这个 fork 自己加的东西

这个文件夹放 fork 自己新增的 skill 和插件，不改上游 OpenFilm 的文件，所以合并上游时不会冲突。

## skills/kb-explainer：口播知识视频（琥珀胶片）

教 agent 做横屏口播知识视频：选题 → 研究 → 口播稿 → 画面表 → 20 秒样片 → 付费配音（先确认、按片生成）→ 全片。

### 安装

OpenFilm 从“个人 Skills 文件夹”读取自己的 skill。把这个文件夹链接过去（改了仓库里的文件会直接生效）：

```bash
# macOS
ln -s "$(pwd)/extras/skills/kb-explainer" ~/Movies/OpenFilm/Skills/kb-explainer
# Windows / Linux：放到 ~/Videos/OpenFilm/Skills/；或设环境变量 OPENFILM_SKILLS 指向别的文件夹
```

也可以只给某个项目用：复制到那个项目的 `skills/kb-explainer/`。

装好后在 Studio 的 Community 窗口里能看到“口播知识视频”，打开开关即可。对 agent 说“用口播知识视频的流程做一期关于……的视频”。

### 配音 Key

默认用豆包 TTS 2.0。在 Studio 的设置 › Services 里连接豆包（火山引擎语音 API Key），或设环境变量 `DOUBAO_SPEECH_API_KEY`。配音按字数付费，skill 规定每次配音前都要你确认。

## skills/asset-collect：网络素材收集（catbus）

用外部工具 [catbus](https://github.com/cv-cat/catbus) 从 YouTube、B 站、抖音、小红书等平台搜索、下载素材，存进 OpenFilm 的素材库 `Saved/网络素材/`，每个文件旁边有一份 `.source.json` 记下来源链接、作者和用途等级（参考 / 引用 / 已授权）。`openfilm get my-media` 能直接搜到这些文件。

### 安装

```bash
ln -s "$(pwd)/extras/skills/asset-collect" ~/Movies/OpenFilm/Skills/asset-collect   # 和上面一样，放进个人 Skills 文件夹
npm i -g catbus-cli          # 需要 Node 22+；还要装 ffmpeg
catbus bilibili auth login   # 国内平台先扫码登录一次（登录态只存在本机）
```

YouTube 支持暂时只在 catbus 的 GitHub 最新代码里：克隆后 `npm ci && npm run build`，设 `CATBUS_BIN="node <克隆目录>/dist/cli/main.js"`。

在自己电脑上跑：云端服务器的 IP 下载 YouTube 会被拒绝，国内平台也容易触发风控。

### 版权

别人的视频默认只能 `参考`（学结构，不进成片）；评论某个产品时可以 `引用` 几秒并标出处；只有自己的作品和明确授权的素材是 `已授权`。出片前跑 `node extras/skills/asset-collect/scripts/catbus-collect.mjs check <项目文件夹>`，参考级素材混进项目会报错。细节见 `skills/asset-collect/SKILL.md`。
