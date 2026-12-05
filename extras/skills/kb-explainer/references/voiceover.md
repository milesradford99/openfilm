# 配音规范（付费 TTS）

配音按字数付费。这份规范每次配音都要照做，不能跳步。


## 1. 什么时候才能配音

1. 口播稿（`script.md`）先定稿，用户说过“稿子可以了”。
2. 配音前先过一遍“去 AI 味”检查（`references/writing.md`），套话改完再配，免得配完再改要重付钱。然后做**文本体检**，把容易念错、改了就要重配的问题一次清掉：
   - 数字和单位怎么读（“2026 年”“3.5 倍”“10 万+”）；
   - 英文和缩写怎么读（AI、GPT、Codex），需要时改写成中文读法或加注；
   - 多音字、专有名词；
   - 过长的句子拆开，标点决定停顿。
3. 选音色**不花钱**：请用户打开 Studio 的音色面板免费试听，给出 2 到 3 个候选名字供参考，选定后写进 `brief.md`。不要用 `openfilm get voice` 找试听链接：它的输出里没有样音网址，对豆包 `--limit` 也不生效，会吐出很长的整张列表。
4. 发出**配音确认单**（见第 3 节），用户回复“确认配音”后才调用付费接口。用户没明确确认就不配，也不能用“试一句”的名义先配。

## 2. 分片规则

- 一片 = 一个意群，通常 1 到 3 句，不超过约 120 字，不跨章节。片的边界放在句号、问号或段落处。
- 每片有稳定编号（如 `S3-07`），编号跟着稿子的段落走，改稿时不重新编号，新增的片用新编号插入。
- 每片的音频单独存一个文件，文件名带内容指纹：`assets/audio/vo/S3-07_<指纹前 8 位>.<扩展名>`。OpenFilm 固定把配音放在 `assets/audio/vo/`，`--out` 只收不带文件夹、不带扩展名的名字（如 `--out S3-07_ab12cd34`），扩展名以服务返回为准（豆包 TTS 是 `.wav`）。
- 指纹 = 文本、音色、模型、情绪等送给 TTS 的参数一起算的哈希。任何一项变了，这一片才算“需要重配”。
- 语速不进指纹：`openfilm get tts` 没有 `--speed`，调速写在 film.html 的 `<audio speed="1.1">` 上，字幕跟着走。调语速和调停顿一样只改时间线，不花钱。
- 片与片之间的停顿**不放在音频里**，由时间线控制（默认句间 0.25 秒、章节间 0.6 秒）。调节奏不用重配。
- 清单文件 `assets/audio/vo/manifest.json` 记录每片：编号、文本、指纹、音色、参数、文件、时长、逐词时间戳、生成时间、计费字数。

## 3. 配音确认单（每次付费前发给用户）

```
配音确认 · <片名>
音色：<音色名>（豆包 TTS 2.0）  语速（时间线上调，不计费）：1.0
本次要配：12 片 / 共 1,486 字（新增 2 片，改动 3 片，其余 31 片沿用已有音频）
改动的片：
  S2-03  旧：……  新：……
  S4-01  旧：……  新：……
预计费用：1,486 字 × <单价> ≈ <金额>（单价以你的火山引擎账单为准）
回复「确认配音」开始；想改稿就直接说，改完我再发一次确认单。
```

- 第一次配全片时列出总字数和总价；之后每次只列要重配的片。
- 单价先填用户提供的数字；没给时只报字数，不编价格。

## 4. 配音之后

- 用每片的逐词时间戳拼出全片时间线，回填画面表的 `start/end`，字幕也用它。
- 字幕轨交给 Studio：它按每片旁边的 `.vtt` 自动生成 `captions/字幕.vtt` 并加上字幕轨。`film.html` 里不要再手写 `<track kind="captions">`，否则底部会叠出两层字幕。调整过时间线后，删掉旧的 `captions/字幕.vtt`，让它重新生成。
- 用户听完要改：只改对应片的文本或参数，算出受影响的片，再发确认单。
- 所有付费调用记进 `assets/audio/vo/ledger.json`（时间、片编号、字数、累计字数），方便对账。

## 5. 配音前怎么先做画面

稿子定了但还没配音时，按每字约 0.22 秒估算时长，先搭好画面和动效让用户看节奏。确认配音后再用真实时间戳替换，不需要重做画面。

## 6. 在 OpenFilm 里怎么配

- 默认用豆包 TTS 2.0（`DOUBAO_SPEECH_API_KEY`），它给逐词时间戳。一片调用一次 `openfilm get tts --out <片编号>_<指纹前 8 位> --text … --voice …`，文件落在 `assets/audio/vo/<片编号>_<指纹前 8 位>.wav`，旁边的 `.vtt` 是这一片的字幕。
- 调用前先查 `assets/audio/vo/manifest.json`：指纹相同的片直接沿用，不再调用。
- 云端会话里 `openfilm get tts` 可能显示“Not connected here”（环境变量里有 key 也一样）。这时用 `node scripts/tts2.mjs <segs.json> <项目文件夹> [--voice …]`：调的是 OpenFilm 同一个 `doubaoTts`，写 `.wav`、按句切好的 `.vtt`、`manifest.json`（含逐字时间）和 `ledger.json`。2026-12-05 法律集 32 段、3,203 字就是这样配的。
- 快乐小东有两个版本：2.0 是 `zh_male_kuailexiaodong_uranus_bigtts`（不带情绪标签），3.0 是 `multi_male_kuailexiaodong_v3_uranus_bigtts`（见第 7 节）。
- 不确定某个参数会不会改变音色时，先问用户，不要自己试。

## 7. 豆包 TTS 3.0（行内情绪标签）

2026-11-30 起《概率论沉思录》系列用 3.0。和 2.0 是两套接口：
- Key：环境变量 `DOUBAO_TTS3_API_KEY`；接口 `POST https://voice.cn-beijing.volces.com/api/v3/text-to-speech/<音色id>/streaming`，头 `X-Api-Key`。
- 情绪写在文本里：半角方括号英文标签，如 `[curious]`、`[serious]`、`[whispering]`，管到下一个标签为止；`[laughs]`、`[sighs]` 这类是插一个声音。标签不会念出来，Studio 的字幕也会去掉它。稿子里每片写成 `**01** \`[curious]\` 正文`。
- 只能用 `*_v3_uranus_bigtts` 音色，而且要账号开通了才行：没开通的音色返回 403 `requested resource not granted`（不扣钱）。已确认这个账号能用：快乐小东（`multi_male_kuailexiaodong_v3_uranus_bigtts`，系列定的音色）、深夜播客、悬疑解说、知性女声、儒雅逸辰、悠悠君子、温柔小雅、阳光青年、团子；云舟、小天不能用。
- 语气别太夸张：口播用平稳的标签（`thoughtful`、`serious`、`soft`、`reassuring`），少用 `surprised`、`nervous`、`laughs` 这类一惊一乍的；再加 `--instructions "语气平稳自然，像跟朋友聊天，不夸张"`（写进 `voice_settings.instructions`）。
- 不要传 `language_code: zh-CN`（这个区域不支持），默认 auto 即可。
- `enable_subtitle: true` 返回逐字时间。偶尔一片（实测 90 字的一片）不返回时间，`tts3.mjs` 会按字数比例估，字幕照样有，只是对时粗一点。
- 用 `scripts/tts3.mjs` 生成：按指纹跳过没改的片，写 mp3 和同名 `.vtt`，记 `manifest.json` 和 `ledger.json`。没开 Studio 时再跑 `scripts/captions.mjs <项目>` 加字幕轨。
