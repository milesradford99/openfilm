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
