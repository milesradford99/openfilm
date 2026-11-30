# 组件清单

`templates/` 里每个文件是一镜，复制到项目 `scenes/` 后改字和时间即可。换主题不用改组件（见 `design-system.md`）。做新组件从 `_blank.html` 开始，做好后补进这张表。

## 文字

| 组件 | 文件 | 用在哪 |
|---|---|---|
| 钩子大字 | `hook-words.html` | 开头：一行小标签交代对象，2 到 3 个关键词一字排开 |
| 章节过场 | `chapter.html` | 每章开头：序号、第几部分、这一章讲什么 |
| 标注 | `annotate.html` | 一句话里的关键词画线，旁边挂一行批注 |
| 金句 | `quote.html` | 结论：一句话逐词升起，一个大引号点题 |
| 词语轮换 | `word-swap.html` | 前半句不动，后面一个词按讲述换几次 |
| 砸字 | `slam.html` | 全片最狠的一两个转折：一个词砸下来 |
| 大问号 | `question.html` | 钩子里抛问题，周围飘几个关键词 |
| 搜索框打字 | `search.html` | 一个问题打进搜索框，冒出联想词；也可当提示词输入框 |
| 乱码解码 | `decode.html` | 技术名词、代号、模型名从乱码里锁定出来 |
| 文稿单句高亮 | `doc-highlight.html` | 一段原文里，高亮笔刷过关键的一句 |

## 数据

| 组件 | 文件 | 用在哪 |
|---|---|---|
| 并排数字 | `numbers.html` | 2 到 3 个数字并排滚动到位 |
| 巨数字 | `big-number.html` | 一个数字占满画面，从旧值滚到新值 |
| 增长折线 | `line-chart.html` | 一个量随时间变化，左边是结论数字 |
| 柱状对比 | `bar-chart.html` | 3 到 5 项比大小，主角那根用重点色 |
| 排名条 | `ranking.html` | 前几名逐行出现，横条长出来 |
| 环形进度 | `ring.html` | 一个比例或耗时（计时环） |
| 百人图 | `units.html` | “每 100 个人里有 7 个” |

## 关系与结构

| 组件 | 文件 | 用在哪 |
|---|---|---|
| 三段流程 | `flow3.html` | 步骤一 → 二 → 三，线随讲述画过去 |
| 时间节点 | `timeline.html` | 一根线画过去，依次点亮年份或阶段 |
| 一对多 | `hub.html` | 一个输入扇形展开成几个结果 |
| 机制示意图 | `mechanism.html` | 讲原理：方框、连线、流动的点，分状态演变；跨 2 到 3 镜复用 |
| 循环图 | `cycle.html` | 一个闭环（如信息茧房） |
| 金字塔 | `pyramid.html` | 层级、需求、稀缺性 |
| 交集图 | `venn.html` | 两个概念的共同部分 |
| 四象限 | `quadrant.html` | 两个维度的取舍 |
| 公式 | `formula.html` | A + B = C |
| 对比 | `compare.html` | 旧说法划掉，新说法立住 |
| 解释 | `explain.html` | 几条逐条划掉、盖章，右边给出比喻 |

## 系列与推理
| 组件 | 文件 | 用在哪 |
|---|---|---|
| 证据拔河 | `meter.html` | 一根横轴，中线是五五开，指针随每条证据往一边挪一格；讲“证据只给方向”“四舍五入成定论”。`data-keys` 写指针位置，跨镜复用时下一镜从上一镜的终点开始 |
| 小票 | `receipt.html` | 翻出一张收据、账单：明细逐行出现，金额砸下 |
| 武器卡 | `weapon.html` | 系列每集的思维武器落章，也做片尾复盘，底部可加一行出处 |

## 实拍图文

| 组件 | 文件 | 用在哪 |
|---|---|---|
| 实拍加要点 | `photo-points.html` | 讲具体实验、现象、文物：左边清晰实拍画框缓推，右边 2 到 3 条要点 |
| 实拍加机制图 | `photo-mechanism.html` | 左边现象的实拍，右边一张会动的机制图（例子是天平），演示 `mount(extra)` 自定义动画 |

## 证据与收尾

| 组件 | 文件 | 用在哪 |
|---|---|---|
| 网页证据窗 | `evidence.html` | 网页截图加高亮框，旁边已读清单 |
| 频道声明 | `channel.html` | 频道名加一句定位（占位） |
| 结尾 CTA | `cta.html` | 只留 1 个动作，默认关注 |
| 遮罩 | `mask.html` | 全片铺一条，压在背景视频上 |

## 以后再做

仿聊天窗、新闻标题墙、通知堆叠、终端、社媒帖子卡、截图推近聚焦（`data-keys` 已支持镜头关键帧）、前后对比滑块、品牌卡、人物档案卡、打勾清单、三要点卡、出处名牌、漏光过场、色块擦除转场。

## 写法约定

- 画面只放锚点，一页不超过 20 个字，不加英文副标题（`writing.md`）。一页只有一处重点色（`design-system.md`）。
- 时间从页面自己的 0 秒算；配音后按 shotlist 的 `cues` 对齐到词。
- 动画属性（完整说明在 `kb.js` 的 `mount()` 注释）：
  - 入场：`data-in` 时间，`data-fx` 方式（`rise` 默认、`up`、`down`、`left`、`right`、`zoom`、`blur`、`fade`、`pop`、`slam`），`data-instant` 第 0 帧就显示，`data-out` 淡出
  - 一组依次入场：父元素写 `data-stagger` 起始时间（`data-step` 间隔）；配 `data-split="char|word"` 把文字拆成单字或单词
  - 动作：`data-strike` 划掉、`data-stamp` 盖章、`data-draw` 画线（SVG 线条写 `pathLength="1"`）、`data-grow` 长出来、`data-count` + `data-to` 数字滚动
  - 文字特效：`data-type` 打字机、`data-scramble` 乱码解码、`data-swap` 词语轮换
  - 镜头和状态：`data-keys` 关键帧 CSS 变量（推拉、聚光灯）、`data-steps` 状态机、`data-path` + `data-along` 沿路径走
  - 画框和排版：`data-push` 实拍画框缓推，`data-fit` 单行不折行、放不下自动缩字号
  - 其他：`data-icon` 图标，`data-dur` 改时长，`data-linear` 匀速
- 自定义动画：`mount((t) => { … })`，每帧在内置动作之后调用（见 `design-system.md`）。
- 每镜最后一个动作开始后至少停 2 秒再切（`pacing.md`）。
