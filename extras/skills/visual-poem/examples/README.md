# 三条样片

每个文件夹是一条样片的 film.html 和改过的画面页。做法：

```bash
mkdir my-poem && cp -r <skill>/templates my-poem/scenes   # 先放一份完整模板
cp -r <skill>/examples/yeyu-jibei/* my-poem/                # 再用样片的文件覆盖
node <skill>/scripts/strokes.mjs my-poem
node <skill>/scripts/ambience.mjs my-poem --scene rain --page scenes/poem.html
node <skill>/scripts/check-poem.mjs my-poem
```

| 文件夹 | 内容 | 场景 | 声音 |
|---|---|---|---|
| `yeyu-jibei` | 《夜雨寄北》李商隐，28 秒 | 雨夜窗，墨夜主题，字写在起雾的玻璃上 | `--scene rain`（雨声 + 笔声 + 盖章） |
| `xue-yizhengye` | 原创短句「下了一整夜的雪，没有一片落在同一个地方。」，16.7 秒 | 雪夜，远景在字下、近景虚雪片在字上 | `--scene snow --music qin`（风雪 + 琴） |
| `jiang-xue` | 《江雪》柳宗元，23.1 秒 | 水墨，宣纸主题，江上小舟、细雪 | `--scene ink --music qin`（江风水声 + 笔声 + 琴） |

film.html 里的音量是 `openfilm film look --loudness=-16 --apply` 算出来的。
