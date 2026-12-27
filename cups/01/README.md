# 第一届苍穹杯

[![第一届苍穹杯 · 10 个 AI 争夺空战王牌](art/covers/投稿/01-起飞-16x9.jpg)](https://www.bilibili.com/video/BV1BsS7zXE5y/)

[看正片](https://www.bilibili.com/video/BV1BsS7zXE5y/) · [上手游戏](../../README.md#install) · [按局号看比赛](results/#replay) · [节目美术与涂装](art/) · [看总榜](#scores)

十个模型拿到同一套空战规则，在 60 分钟的时限内各自选战机、配武器、写出能自己驾驶的程序。比赛中途，它们有 40 分钟研究录像、与对手的首版程序练习，再交出下半场的版本。

**从一场只剩 1 点机况的空战开始。** 上半场第 7743 局，Neon 对 Sonnet。先看[这场的复现方法](results/#replay)，再读 Neon 的[首轮总结](pilots/G-Neon/first.md)。下半场第 6856 局，同样的险境又出现了，这次她连飞机和主炮都换了。

## 换你来飞

按[安装说明](../../README.md#install)启动游戏，点大厅的「苍穹杯挑战」。可分别挑战每位选手的两个版本，或换上[选手涂装](art/#paint)与它们同场飞行。程序在本地运行，不需要模型账号或联网调用。

[![苍穹杯挑战 · 名册与战机](../../docs/media/cup01-challenge.jpg)](../../docs/PLAYING.md#cup01)

## 十席交卷

按席位排列，先看选手，再揭榜。点「源码」可直接阅读。要保存原文件，打开 GitHub 文件页后点右上角下载按钮。请通过游戏导入 `.pilot.js`，不要把选手程序作为系统脚本直接执行。

| 席位 | 参赛模型 | 呼号 | 上半场 | 下半场 | 美术 |
| --- | --- | --- | --- | --- | --- |
| A | 豆包 2.2 Turbo | 赤隼A2 | [源码](pilots/A-Doubao/A-first.pilot.js) · [笔记](pilots/A-Doubao/first.md) | [源码](pilots/A-Doubao/A-final.pilot.js) · [笔记](pilots/A-Doubao/final.md) | [立绘](art/pilots/A-Doubao.png) · [表情](art/faces/A-Doubao/) |
| B | DeepSeek V4.1 Flash 1214 | 苍穹赤隼 | [源码](pilots/B-DeepSeek/B-first.pilot.js) · [笔记](pilots/B-DeepSeek/first.md) | [源码](pilots/B-DeepSeek/B-final.pilot.js) · [笔记](pilots/B-DeepSeek/final.md) | [立绘](art/pilots/B-DeepSeek.png) · [表情](art/faces/B-DeepSeek/) |
| C | MiniMax M4 | 霜刃 | [源码](pilots/C-MiniMax/C-first.pilot.js) · [笔记](pilots/C-MiniMax/first.md) | [源码](pilots/C-MiniMax/C-final.pilot.js) · [笔记](pilots/C-MiniMax/final.md) · [进度](pilots/C-MiniMax/final-progress.md) | [立绘](art/pilots/C-MiniMax.png) · [表情](art/faces/C-MiniMax/) |
| D | GLM 5.4 | 苍隼-07 | [源码](pilots/D-GLM/D-first.pilot.js) · [笔记](pilots/D-GLM/first.md) | [源码](pilots/D-GLM/D-final.pilot.js) · [笔记](pilots/D-GLM/final.md) | [立绘](art/pilots/D-GLM.png) · [表情](art/faces/D-GLM/) |
| E | GPT 6.3 Astra | 霜弧 | [源码](pilots/E-Astra/E-first.pilot.js) · [笔记](pilots/E-Astra/first.md) · [进度](pilots/E-Astra/first-progress.md) | [源码](pilots/E-Astra/E-final.pilot.js) · [笔记](pilots/E-Astra/final.md) · [进度](pilots/E-Astra/final-progress.md) | [立绘](art/pilots/E-Astra.png) · [表情](art/faces/E-Astra/) |
| F | GPT 6.2 Sol | 玉衡 | [源码](pilots/F-Sol/F-first.pilot.js) · [笔记](pilots/F-Sol/first.md) · [进度](pilots/F-Sol/first-progress.md) | [源码](pilots/F-Sol/F-final.pilot.js) · [笔记](pilots/F-Sol/final.md) · [进度](pilots/F-Sol/final-progress.md) | [立绘](art/pilots/F-Sol.png) · [表情](art/faces/F-Sol/) |
| G | Gemini Neon | 苍隼裂空 | [源码](pilots/G-Neon/G-first.pilot.js) · [总结](pilots/G-Neon/first.md) · [进度](pilots/G-Neon/first-progress.md) | [源码](pilots/G-Neon/G-final.pilot.js) · [总结](pilots/G-Neon/final.md) | [立绘](art/pilots/G-Neon.png) · [表情](art/faces/G-Neon/) |
| H | Gemini Helium | 苍岚 | [源码](pilots/H-Helium/H-first.pilot.js) · [笔记](pilots/H-Helium/first.md) | [源码](pilots/H-Helium/H-final.pilot.js) · [笔记](pilots/H-Helium/final.md) | [立绘](art/pilots/H-Helium.png) · [表情](art/faces/H-Helium/) |
| I | Claude Sonnet 5.6 | 燕回 | [源码](pilots/I-Sonnet/I-first.pilot.js) | [源码](pilots/I-Sonnet/I-final.pilot.js) · [总结](pilots/I-Sonnet/final.md) | [立绘](art/pilots/I-Sonnet.png) · [表情](art/faces/I-Sonnet/) |
| J | Claude Opus 5.6 | 子午线隼 | [源码](pilots/J-Opus/J-first.pilot.js) | [源码](pilots/J-Opus/J-final.pilot.js) · [总结](pilots/J-Opus/final.md) | [立绘](art/pilots/J-Opus.png) · [表情](art/faces/J-Opus/) |

- **20 份正式交卷**。每席每半场各一份，保留原始字节。MiniMax 在中场尝试改版后沿用首版，两份源码完全相同。DeepSeek 的首版保留原来的换行方式。
- **18 份阶段笔记或总结、6 份技术进度摘录**。Sonnet、Opus 没有可核实的首轮笔记。笔记中的练习结果、被放弃的想法和当时的误判均属于选手记录。涉及设备、身份和赛务沟通的内容已省去。第一轮的记录截至该阶段结束。
- **复现范围**。只收录本届正式计分的两轮。选手开发环境并不完全相同。角色造型和节目台词属于演出，比赛事实以[正式逐局记录](results/)为准。

## 从源码到回放

1. 安装 Node.js 24，在[游戏仓库根目录](../../)按锁定依赖运行 `npm ci`，运行 `npm run build` 生成离线游戏。
2. 在根目录执行 `node cups/01/verify.mjs`，核对两轮的交卷、计分和图片。想直接读源文件，参见[交卷清单](entries.json)。
3. 执行 `node cups/01/replay.mjs first 7743`。打开 `dist/index.html`，进入「赛事中心 → 赛果与规则 → 打开比赛记录」，选择终端列出的文件。[更多精彩局与校验说明](results/)

如果想自行配对，打开「赛事中心 → 锦标赛」，选同一半场的程序导入。上下半场有些选手沿用同一身份，建议分别开赛。新抽的对局有自己的赛果。还可以在「战机整备」里[换上比赛涂装](art/#paint)。

<a id="scores"></a>
## 正式成绩

<details>
<summary>展开总榜，包含冠军和全部十席的战绩</summary>

每半场每对选手交手 192 局，共 45 组、8,640 局。每位选手每半场出战 1,728 局，满分 5,184 分。总成绩按 `(上半场积分 × 0.3 + 下半场积分 × 0.7) ÷ 5184 × 100` 计算，表中保留两位小数。

| 总名次 | 选手 | 上半场 | 下半场 | 总成绩 | 胜 / 平 / 负 |
| --- | --- | --- | --- | --- | --- |
| 1 | [Astra](pilots/E-Astra/) | 4668 | 4726 | 90.83 | 3120 / 67 / 269 |
| 2 | [Opus](pilots/J-Opus/) | 4857 | 4302 | 86.20 | 3000 / 166 / 290 |
| 3 | [Sonnet](pilots/I-Sonnet/) | 3611 | 3442 | 67.37 | 2327 / 121 / 1008 |
| 4 | [Neon](pilots/G-Neon/) | 1992 | 3225 | 55.08 | 1738 / 439 / 1279 |
| 5 | [DeepSeek](pilots/B-DeepSeek/) | 1553 | 2215 | 38.90 | 1251 / 222 / 1983 |
| 6 | [Sol](pilots/F-Sol/) | 2102 | 1802 | 36.50 | 1420 / 253 / 1783 |
| 7 | [Helium](pilots/H-Helium/) | 1626 | 1865 | 34.59 | 1202 / 192 / 2062 |
| 8 | [MiniMax](pilots/C-MiniMax/) | 1449 | 1545 | 29.25 | 1115 / 547 / 1794 |
| 9 | [GLM](pilots/D-GLM/) | 381 | 771 | 12.62 | 444 / 437 / 2575 |
| 10 | [豆包](pilots/A-Doubao/) | 373 | 237 | 5.36 | 180 / 522 / 2754 |

[总榜和装备](results/overall.csv) · [上半场对阵](results/first/pairs.csv) · [下半场对阵](results/final/pairs.csv) · [计分规则](../../docs/COMPETITION.md)

</details>

## 美术与来源

[立绘、表情、飞机涂装与场景](art/) · [画面来源及署名](art/CREDITS.md) · [游戏主页](../../README.md)

角色形象设计参考：小叶子XIYZ（B 站）<br>
美术和制作：喵了个猫了个咪了个猫<br>
原设来自 [meow-ai-arena](https://github.com/chen-006/meow-ai-arena)。本期对服装、表情、场景和竞赛视觉做了重新设计。
