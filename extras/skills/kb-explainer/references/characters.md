# 人物与情景演绎（figure.js）

用户反馈：“全是文字组件，没有人物形象动画”。讲道理的片子，情景段落要用人物来演，文字只做标签。

## 选型

- Open Peeps、Humaaans（CC0）都只是静态姿势，不能做连续动作。
- stickman-video-director（MIT）要先生成图片，再用 Python 驱动，和 OpenFilm 的“画面只由 t 决定”合不上。
- Lottie 素材可以商用，但动作是别人定好的，很难对上我们的台词。
- 结论：用自己的 SVG 骨骼人物 `templates/figure.js`，姿势由代码驱动。颜色全部来自主题 token。

## 用法

```js
import { makeFigure, POSES, poseAt, valAt, walk, blinkAt, breathe } from './figure.js';
const xl = makeFigure(world, { id: 'xl', hair: 'bun' });
mount((t) => {
  const p = poseAt(t, [[0, 'sit'], [4.2, { from: 'sit', look: 1, brow: -0.7 }, .4], [5.8, 'shrug', .5]]);
  xl.set(p, { x: 600, y: 830, facing: 1, s: .92, blink: blinkAt(t, 3.1) });
});
```

- 姿势：stand、sit、sitPhone、sitFlip、shrug、think、reach、hold、kneel、cuffed、climb。
- `poseAt(t, keys)` 在关键姿势之间插值。关键姿势可以是名字，也可以是 `{from, ...覆盖}`。
- `walk(t, t0, t1, x0, x1, base)` 返回 `{x, pose, walking}`。
- 页面要定义 `--fig-top --fig-legs --fig-skin --fig-hair`，只用主题色混出来。

## 规则

- 一个情景连续演，靠镜头（世界组的 translate/scale）推进，不要一屏一屏地硬切。
- 每一帧都要把所有状态重新设一遍：某个分支没设的元素，会保留上一帧的值，`openfilm look` 会报“同一 t 两张图”。
- 文字标签避开人物和道具，人物站在画面中下部，底部 180px 留给字幕。
- 幕间转场：相邻轨道上的 clip 重叠 0.5 秒，前一段 `tx-out`（淡出加放大到 1.04），后一段 `tx-in`（从 0.98 淡入）。不要用 blur。
- 完整例子见 `examples/character-story.html`。
