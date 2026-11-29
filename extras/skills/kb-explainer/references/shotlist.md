# 画面表 shotlist.json

一段口播（`script.md` 里的一片，也就是配音的一片）一条记录。`start`、`end` 不手填：配音前按每字 0.22 秒估算，配音后用逐词时间戳回填。

```json
{
  "style": "amber-film",
  "ratio": "16:9",
  "sections": [
    { "id": "S3", "role": "why", "title": "为什么它记不住你", "title_en": "WHY THE CHATBOT FORGETS" }
  ],
  "beats": [
    {
      "id": "S3-02",
      "section": "S3",
      "line": "你上次给它看过的稿子、说过的风格，它全忘了",
      "start": null, "end": null,
      "component": "explain",
      "props": { "items": ["上次给它看过的稿子", "说过的风格", "定好的选题"], "stamp": "全忘了" },
      "cues": [ { "word": "全忘了", "action": "stamp" } ],
      "background": { "query": "person typing laptop dark room", "source": null },
      "assets": [],
      "sfx": [ { "on": "stamp", "type": "hit" } ]
    }
  ]
}
```

字段：
- `role`：`hook` / `brand` / `preview` / `channel` / `why` / `body` / `steps` / `conclusion` / `cta`，对应 SKILL.md 的叙事骨架。
- `component`：`references/components.md` 里的名字；新组件先加进那份清单。
- `cues`：动画落在哪个词上。配音后按这个词的时间戳设 `data-in` 等属性，画面和声音对得上。
- `background`：这段用什么背景视频。相邻几段可以共用一条，换章节时再换。
- `assets`：要用的真实素材，如
  `{ "type": "web-screenshot", "url": "https://…", "focus": "标题和第一段" }`、
  `{ "type": "screen-recording", "desc": "在设置里打开记忆功能", "by": "user" }`、
  `{ "type": "logo", "name": "…" }`。
- `sfx`：哪个动作配什么音效，类型见 `pacing.md`。

`needs.json`（素材需求单）从 `background` 和 `assets` 汇总出来：已在素材库里的标“已有”，其余按 SKILL.md 的素材顺序去找，要用户提供的单独列给用户。
