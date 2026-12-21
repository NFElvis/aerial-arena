# 《苍穹竞技场》分支核对单

2026-12-19 · [NFElvis/aerial-arena](https://github.com/NFElvis/aerial-arena) · 检查基准 [主分支 0fa23d2](https://github.com/NFElvis/aerial-arena/commit/0fa23d245928452fa3157dd5125bd022de7375c8) · [冻结版 v0.35.1](https://github.com/NFElvis/aerial-arena/tree/v0.35.1) 指向 b16e5c1。

**上一次明确并入的是 12 月 19 日的公开试玩分支。最值得单独说明的遗漏是 12 月 16 日的电影回放 R1 至 R3，那三次提交没有整支并入。** 核对时本地 main 与 origin/main 相同。GitHub 还显示一个分支名，只说明远端保留了它。是否采用要看提交历史和实际内容。

## 7 条远端分支的末端提交都已在 main 历史里

| 分支 | 最后提交 | 进入主线的内容 |
| --- | --- | --- |
| [dot/site-audio-ui-2026-12-19](https://github.com/NFElvis/aerial-arena/tree/e4938f4) | e4938f4 | [e9a14c5 合并记录](https://github.com/NFElvis/aerial-arena/commit/e9a14c5) 可见两个父提交。公开试玩网页、公开音频处理和界面布局已合入。本机私人曲库继续与公开版分离。 |
| feature/ace-challenge-0.32.4 | 1bf7f21 | 王牌挑战。阵容后来调整过。 |
| feature/competition-referee-0.32.5 | e78ebbd | 正式裁判、程序核验与可复核比赛。 |
| feature/defense-0.33.0 | 6228a1b | 导弹攻防和终场等改动。 |
| feature/hangar-ai-lobby | 67756ee | 机库、锦标赛、导播、赛事解说以及与击毁终场的整合。 |
| feature/terrain-duels-0.35.0 | a981ba5 | 地图与王牌适应。本地同名分支多出的 a2725c2 击毁终场改动也在 main。 |
| feature/weapon-balance-0.32.3 | 0418536 | 武器评测与平衡、驾驶修订。 |

“已在历史里”能证明代码进入过主线。后续重构可能改掉某项设计，今天的功能以当前代码为准。

## 1 条合并后换了提交号

[feature/victoria-aces-0.34.0](https://github.com/NFElvis/aerial-arena/tree/4e7c4c6) 的 4e7c4c6 与 [#19](https://github.com/NFElvis/aerial-arena/pull/19) 合入 main 时的 a1e3914，整个目录的 Git 校验值都是 `2b81b102e37f8a88cff61eb7e41c607d77b368a7`。两份代码当时逐文件一致。Git 把分支上的提交压成了一个新提交，单看“未合并”列表容易误判。旧城市图后来改名为霓湾新城。

## 6 条取用了成果，原支没有整体并入

| 远端分支 | 最后提交 | 实际去向及证据 |
| --- | --- | --- |
| art/realism-v0151 | fdd7454 | R2 美术、机体和地图通过交付补丁接入。 |
| fix/fjord-water-flicker | b574f99 | 同轮移入高空看平水面的深度修复。三个相连的美术分支共用一部分历史。 |
| art/fleet-realistic-proportions | 5d7a8fa | 用五机比例补丁接着前两份往下做。三项有[实测与移植顺序](https://github.com/NFElvis/aerial-arena/blob/0fa23d2/docs/reports/flight-v16-1.md#L43)，无需再整支并一次。 |
| dot/art-audio-2026-12-15 | 61828bf | [接入记录](https://github.com/NFElvis/aerial-arena/blob/0fa23d2/docs/reports/flight-v21.md#L42) 记载美术、飞行音效、座舱语音和本地曲库。三首早期程序配乐未采用。 |
| dot/bgm-20261216 | 842827e | 4 份公开原始音频与主线文件相同，分组和播放由现版处理。[音频清单](https://github.com/NFElvis/aerial-arena/blob/0fa23d2/assets/bgm-masters/README.md) |
| dot/archive-2026-12-18 | a0b8f55 | 69 项归档未整体放进项目。选用 G7 终场、回看音效。Z4 城市原型经过后续地形转换与战斗适配。[分支评审](https://github.com/NFElvis/aerial-arena/blob/0fa23d2/docs/reports/branch-review-v330.md) 和 [城市移植](https://github.com/NFElvis/aerial-arena/blob/0fa23d2/docs/reports/harbour-v340.md#L19) |

## 1 条保留的实验分支

[dot/cinematic-20261216](https://github.com/NFElvis/aerial-arena/tree/c4efd11) 依次是 93358b2、bb599a7、c4efd11。它做了电影回放 R1、R2、R3 的镜头、低空光色、烟尘、反光和外景声场。分叉后改过的 47 条路径中，23 条在主线没有同名文件，另 24 条现有文件内容不同。包括 finaleLens.ts、finaleAtmosphere.ts、finaleAudio.ts 等专用模块。

目前能看到的终局爆燃、碎片和镜头回弹来自另外的接入与[主线精修 a2725c2](https://github.com/NFElvis/aerial-arena/commit/a2725c2)。相似的画面不能证明 R3 完整落地。建议保留分支，用同一条录像逐镜对照胜方飞越、近岸跟拍和烟尘层次，再单取表现更好的部分。直接把旧版混入会同时带回已经调整过的镜头和显示逻辑。

## 本机开发分支

本机 main 之外有 10 条。除 fix/pr10-gamepad-hints 的 4eb8cb7 外，其余 9 条都在 main 的提交历史内。这个例外保留的是试改历史，现版已有 L3 与 R3 同按释放诱饵、起飞提示位置调整和手柄说明的对应处理。可核对 [gamepad.ts](https://github.com/NFElvis/aerial-arena/blob/0fa23d2/src/gamepad.ts#L5)、[main.ts](https://github.com/NFElvis/aerial-arena/blob/0fa23d2/src/main.ts#L488) 和 [flightUI.css](https://github.com/NFElvis/aerial-arena/blob/0fa23d2/src/flightUI.css#L295)。

## GitHub 合并请求

截至核对时，18 个合并请求中，12 个按合并处理，6 个为关闭，待处理 0 个。[完整历史](https://github.com/NFElvis/aerial-arena/pulls?q=is%3Apr) 按请求计数，一个请求可能包含多条开发线。

- 已合并的编号为 #5、#6、#9、#10、#11、#12、#13、#16、#18、#19、#20、#21。最近一项 [#21 旅者](https://github.com/NFElvis/aerial-arena/pull/21) 已在主线，后来又单独调整了外观。
- #1、#2、#3、#4 经[组合试验](https://github.com/NFElvis/aerial-arena/blob/0fa23d2/docs/reports/flight-v22-6.md)后修订接入。目标跟随功能后来撤掉。
- [#7 武器](https://github.com/NFElvis/aerial-arena/pull/7) 吸收了分类、脉冲选项与分组对比方法，0.31.0 的八格整备和计分另行实现。[0.31.0 评测](https://github.com/NFElvis/aerial-arena/blob/0fa23d2/docs/reports/flight-v31.md)
- [#17 鹞子](https://github.com/NFElvis/aerial-arena/pull/17) 早期单独接入飞行员，避免把旧裁判也带回来，后来按阵容调整从常规王牌里移除。

本次只更新了远端引用并核对现状，没有新增合并、删除远端分支、重写历史或把试赛资料发到 GitHub。
