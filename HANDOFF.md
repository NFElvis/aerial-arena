# 苍穹竞技场 · 开发指南

**[当前版本与接手入口](docs/raid/CURRENT.md)** · [会话约定](AGENTS.md) · [新会话提示词](docs/raid/NEXT-SESSION.md)

## R15C.1 实战练习

先读[收工记录与下一轮建议](docs/raid/R15C1-CLOSE.md)，按 [README](README.md) 的 R15C.1 命令重建。双机邀请测试已完成，Opus 已独立补测。下一版对战机制待讨论。下方均为旧版说明。

## R11 破阵（历史）

[试玩与接口](docs/raid/R11.md) · [验收记录](docs/raid/R11-RESULTS.md) · [并行登记](docs/raid/SESSION.md)。在主开发树运行 `node tools/raid/build.mjs --r11`，打开 `dist/raid-r11/index.html`。两种模式共用 [通用程序](examples/raid/flight.js)。练习包使用 `node tools/raid/kit.mjs --r11`，命令行显式指定 `--rules R11`。

---

以下保留各版历史，所称“当前”以各版写作时为准。

## 从这里接手第二期

**[R9 破局](docs/raid/R9.md)** 是当前王牌战开发版。复用原版三维整备和涂装，新增持续追尾反击、分段条件、双机极限程序和新旧版录像对比。构建使用 `--r9`，模拟使用 `--rules R9`。

**[R8 逆转](docs/raid/R8.md)** 现行开发版含四分钟王牌战、三席独立整备、眼镜蛇反咬、越肩弹及新中文配音。网页和练习包使用 `--r8`，命令行模拟使用 `--rules R8`。

上版 **[R7 余烬迎击](docs/raid/R7.md)** 已加入分幕战术、迎头反击、电影模式与实战片段接管。网页和练习包使用 `--r7`，命令行模拟使用 `--rules R7`。

王牌战开发线为 `lead/raid-core`。[R6 历史交接](docs/raid/HANDOFF.md)保留旧版启动和源码索引。承担巨兽任务请走 [协作者入口](docs/raid/START.md)，向 `integration/raid-r2` 交稿。

## 历史记录 · R2 并行开发

请先读 [双人交接](docs/raid/START.md)、[任务分工和验收](docs/raid/WORK.md)及[合并清单](docs/raid/INTEGRATE.md)。后续集成线为 `integration/raid-r2`。起点是 R1 交接提交 `9bce06a`。下面各节记录当时环境，R2 尚未发布为新游戏。

## R1 · 双机及三机围猎折锋

从 E8.4 的 `0f0c27e` 开出 `challenge/formation-r1`。先读 [R1 试玩和构建](docs/raid/README.md)、[双程序练习](docs/raid/选手练习.md)和[行岳与多机导播分工](docs/raid/协作任务书.md)。R1 的独立构建命令为 `node tools/raid/build.mjs`。普通游戏继续使用原有构建命令。

[启动与安装](README.md#install) · [驾驶与观战](docs/PLAYING.md) · [程序接口](BOT.md) · [文件赛](tools/duet/README.md) · [第一届苍穹杯](cups/01/) · [验收清单](docs/PLAYTESTS.md)

<a id="e84"></a>

## E8.4 历史交接 · 2026-12-30

**仅复查 E8.4 时使用 `combat/tempo-e8`。下文的克隆与启动步骤只针对旧版。** [首届环境](https://github.com/NFElvis/aerial-arena/tree/7a7d779)保留在 `main`。普通拟真与首届挑战分开运行。大厅里的 `0.35.5` 是基础游戏版本，「试飞 E8」标识规则系列，E8.4 是本轮火力与配装更新。区分小版本请看提交号。

| 需要找回的内容 | 对应提交 |
| --- | --- |
| E5 松舵和襟翼、E6 持续激光和六弹、E7 五机外形与气动 | `dcc9fd5`、`4b4565e`、`fd7094f` |
| E8 交战节奏、鼠标跟瞄与挂架恢复、E8.1 准星、E8.2 停喷回充 | `bd6578d`、`f91f5c6`、`f2d62ff`、`e16b4d7` |
| E8.3 逐电与逆翎的驾驶策略，作为火力测试对照 | [c0000a7](https://github.com/NFElvis/aerial-arena/tree/c0000a7) |
| E8.4 离线版实际游戏代码 | [a11f126](https://github.com/NFElvis/aerial-arena/tree/a11f126) |
| 实测工具、归档和本次交接 | 从 `fa54355` 起补充文档和复测材料。重新构建会写入当前提交号，游戏文件的校验值可能不同。 |

### 在新电脑运行

使用 Git 和 Node.js 24，以下命令在终端逐行运行。已有代码时先确认 `git status -sb` 显示 `combat/tempo-e8`，在含 `package.json` 的目录从 `npm ci` 开始。PowerShell 若阻止执行 `npm.ps1`，使用 `npm.cmd`。

```sh
git clone --branch combat/tempo-e8 --single-branch https://github.com/NFElvis/aerial-arena.git aerial-arena-e8
cd aerial-arena-e8
npm ci
npm run build -- --with-cup
node tools/envelope/e7-launcher.mjs
npm start
```

看到服务地址后，打开[默认试飞中心](http://127.0.0.1:4179/trials)、[武器试飞](http://127.0.0.1:4179/range)或[大厅](http://127.0.0.1:4179/)。本分支的试飞链接常用 4191。需要使用这些链接时，在空闲的 PowerShell 终端先执行 `$env:PORT='4191'` 再执行 `npm start`。若端口已有旧版服务，换端口后核对大厅提交号。端口不同，浏览器本地存档也分开。

离线可双击 `dist/试飞中心.html`。生成入口的脚本沿用 E7 文件名，同时生成武器试飞页。新检出没有本机实拍与试听缓存，入口会省略这两项，仍可飞行。可选素材的生成方法见[试飞工具](tools/envelope/README.md#e7-五机对照)。修改源码后重新构建并生成入口，`npm start` 只提供已有文件。

### 从哪里改

| 任务 | 优先阅读 | 需要保留的行为 |
| --- | --- | --- |
| 规则分流 | [session.ts](src/e8/session.ts)、[构建插件](tools/envelope/e6-plugin.mjs)、[命令行模拟](tools/envelope/physical.mjs) | 普通拟真用 E8，急转对照用 E6。直接调用 `src/core.ts` 会跑基础规则。首届挑战、正式裁判和文件赛按原规则复演。 |
| 操控与机体 | [跟瞄](src/e8/mouse.ts)、[加力](src/e8/afterburner.ts)、[五机](src/e7/aircraft.ts)、[飞行受力](src/e2/forces.ts) | 小幅跟瞄用方向舵，偏差增大后逐步滚转。停喷满两秒才回充。先检查输入与驾驶决策，再判断是否该改变气动。 |
| 主炮与挂载 | [参数](src/e8/weapons.ts)、[弹道](src/e8/rounds.ts)、[炮口](src/gunMount.ts)、[连续激光](src/e6/laser.ts)、[导弹制导](src/e6/guidance.ts) | 主炮与双岚分别算提前量，共用扳机。六弹共用挂架恢复时间，叠羽一次两枚。整备卡、炮口、弹道和命中要一起核对。 |
| 内置飞行员 | [高速截击](src/e8/interceptor.ts)、[机动](src/e8/tactics.ts)、[跟射](src/e8/gunnery.ts)、[选弹](src/e8/storesPilot.ts) | 游隼、夜枭按当时可见信息决策。不能读取对手未公开的诱饵、冷却或未来输入。保留简单与普通训练的限制。 |

### 如何复查这一版

1. **先看原数据。** 运行 `node tools/envelope/e84-report.mjs --data docs/reports/e84 --out .cache/review84-archive`，打开 `.cache/review84-archive/火力与配装实测.html`。这一步只重建网页。[复测命令](tools/envelope/README.md#重新模拟当前源码)可重新跑同机换装 1,680 局、独立纯炮 432 局和异机节奏抽样 160 局。固定输入的扳机和导弹试射单列，不能据此推断真人胜率。
2. **复核驾驶手感。** 在 520 米跟射中微移、缓拖、反打、停鼠，检查从偏航到滚转没有突然压坡或追不上的停顿。切换实弹与星弦，白圈和可见敌机框应保留，星弦隐藏主炮预瞄框，双岚保留两个实弹提前点。亮云和暗海各试一次。再检查持续请求发射和切组，理想条件下两轮至少相隔约 3.58 秒。见[操作说明](docs/PLAYING.md)和[验收脚本](docs/PLAYTESTS.md)。
3. **提交前检查。** 在根目录运行 `npm run check`、`npm test`、`node cups/01/verify.mjs`，再按上面的命令带首届挑战构建。若首届校验失败，先排查裁判、交卷原始字节和依赖，不要改冻结值去适配新版。触及飞控或界面时，补测触屏、手柄、观战接管、重开和程序驾驶。后台浏览器验收禁用原生指针锁，使用静音入口，给玩家的链接保留原有声音设置。

### 下一轮优先级

- **雷鸣与青隼。** [E8.4 实测](docs/reports/fire-e84.md)中，雷鸣在均衡带弹组赢 50/144 局，另一批纯炮开局赢 104/216 局。先拆出导弹占用瞄准时间、短暂炮击机会和落空次数。青隼实扣机况从 22,413 升到 41,298，先用相同开局分开比较选弹、出手角度与命中，再考虑伤害。
- **逐电。** [E8.3 五机同装](docs/reports/ai-e83.md)主测 45.8%，换开局复核 52.1%。E8.4 的 160 局只抽查节奏，不能沿用这两个数作为新版胜率。下一轮先跑[五机同装和逐电专项](tools/envelope/README.md#e83-驾驶与配装复测)，记录出弯速度、加力余量、拉开后回攻与持续盘旋的表现，保留高速截击特色。
- **玩家体感。** 均衡组 80 局中有 77 局进入持续近战，流光配双岚组 80 局有 9 局超时。补做真人尾追、横穿和规避试飞，特别观察双岚跟射、岩鹰出弯发射与叠羽整波规避。已有固定输入测试没有覆盖设备延迟或真人盲测。

### 版本保管

本机最新版只保留可直接打开的游戏文件夹。换版时先核对旧版压缩包可读、文件完整，再将旧包集中到「苍穹竞技场-历史版本」。Git 保留源码、工具、文档和选定的模拟对照记录。`dist/`、`dist-public/`、`.cache/`、`versions/`、个人曲库、私人赛务目录和身份文件均留在本机。旧交接记录中的分支、端口、手感和数值只对应当时版本。

## E8 交接 · 2026-12-29

[对局测量和限制](docs/reports/tempo-e8.md) · [复测命令](tools/envelope/README.md)。普通拟真使用 `src/e8/session.ts`，沿用 E7 气动与 E6 武器框架。新数值在 `src/e8/weapons.ts`，截击和跟瞄在同目录 `interceptor.ts`、`tactics.ts`，通过 `tools/envelope/e6-plugin.mjs` 接入。对照时检查 `flightModel`，避免把试飞逻辑带进正式赛事。构建后运行 `node tools/envelope/e7-launcher.mjs` 生成 E8 试飞中心。

## E7 交接 · 2026-12-29

`flight/airframes-e7` 从 `c0ef1f9` 接续。五机使用同一组外形站位和分版受力计算，E7 继承 E6 武器。旧版本的裁判、依赖和提交文件不变。避免在 `src/weaponReport.ts` 顶层引入新的运行时依赖，首届封存工具也会打包这个模块。

- [机体设计](src/e7/aircraft.ts) · [飞行入口](src/e7/session.ts) · [整备、对战与外观实测](docs/reports/airframes-e7.md) · [验收](docs/PLAYTESTS.md)
- [近景结构](src/servicePanels.ts) · [机炮](src/gunFlash.ts) · [烟迹](src/gunSmoke.ts) · [弹着](src/effects.ts) · [命中提示](src/duelHud.ts) · [武器混音](src/weaponMix.ts)
- 测量和离线交付用[工具说明](tools/envelope/README.md)。自动化只使用单独浏览器页面并禁用原生指针锁。以下各节对应历史版本。

## E6 交接 · 2026-12-29

开发分支 `combat/weapons-e6` 从 E5 `dcc9fd5` 接续。以下 E5 及之前各节保留当时的记录。

1. [版次选择](src/e6/session.ts)让新建普通拟真、普通观战、接管和重开使用 E6。急转对照显示 E6 与 E4，飞行力学与 E5 相同。首届选手源码、裁判、正式复算仍冻结。
2. [构建接入](tools/envelope/e6-plugin.mjs)只处理独立副本。飞行入口要在 [physical-plugin.mjs](tools/envelope/physical-plugin.mjs) 和测试、命令行中保持一致。旧裁判的依赖树不能直接引用 E6。找不到唯一替换位置时中止构建。
3. [参数](src/e6/weapons.ts)、[开火及库存](src/e6/armament.ts)、[连续照射](src/e6/laser.ts)、[推进与追踪](src/e6/guidance.ts)、[来弹](src/e6/inbound.ts)、[对外观察](src/e6/observe.ts)、[靶场](src/e6/range.ts)。严格区分星弦照射帧、实弹和双岚发数。旧卡保留首届数值。
4. [实测、方法和限制](docs/reports/weapons-e6.md) · [检查清单](docs/PLAYTESTS.md) · [重测命令](tools/envelope/README.md)。构建后运行 `node tools/envelope/e6-launcher.mjs` 再打开 `dist/武器试飞.html`。版本号仍按基础游戏 0.35.5，确认大厅左上角和暂停页有「试飞 E6」。

## E5 交接 · 2026-12-29

开发分支 flight/balance-e5 接续 E4 的 de9c4b5。最新测量和已知局限见[平衡记录](docs/reports/energy-e5.md)，重测命令见[试飞工具](tools/envelope/README.md)。下文 E4 和 E3 仅描述历史版本。

1. Node.js 24 下运行 npm ci、npm run build，再运行 node tools/envelope/e5-launcher.mjs。打开 dist/快速试飞.html，先试 550 km/h 的 Q、E 和 F，再比较 916 km/h 的急转。旧版在 4179 端口运行时可改用另一个本机端口。
2. [版次选择](src/e5/session.ts)控制新建、重新开始、接管和对照。仅普通拟真和整备试飞默认走 E5。首届挑战、正式裁判、原始源码和历史演示仍按各自规则。普通拟真命令行对战支持 --fleet=E4 对照。
3. [松舵](src/e5/control.ts)和[机动襟翼](src/e5/flaps.ts)保存各自的控制状态。舵面力矩和实际飞行由[共用积分器](src/e2/forces.ts)处理。[飞行上限](src/e5/limits.ts)与[挂载质量](src/e2/model.ts)显式按版本区分。[武器参数](src/e5/weapons.ts)由[构建插件](tools/envelope/physical-plugin.mjs)只注入 E5 的武器与弹道模块。基础文件变更后接入点不唯一会中止构建。
4. 调整时同步核对整备卡、座舱、触屏、程序驾驶和机库数据。首届整备显示旧射速与伤害，进入试飞和试战则按 E5。验收见[清单](docs/PLAYTESTS.md)。
5. 保留完整程序、正式赛果与首届复演。继续测试相同开局下不同驾驶程序的表现，特别关注高速进山区时保护的局限，以及不同提前量的主炮和吊舱搭配。

## E4 交接（历史） · 2026-12-27

当前分支 `flight/pitch-and-speed-e4`，从 [E3 的 028a3bc](https://github.com/NFElvis/aerial-arena/commit/028a3bccad51779156b2bdc8dbe0b1cd11c9e813) 接续。E4 是试飞版。正式环境继续用 `main` 的 [7a7d779](https://github.com/NFElvis/aerial-arena/commit/7a7d77901dcf505b1c017ce2167df857cd409edb) 和首届规则。版本标记与正式比赛版本号分开。比较两版时，用不同的工作目录和各自构建的页面。

### 先飞一遍

在本分支根目录使用 Node.js 24。首次运行 `npm ci`，接着运行 `npm run build`，双击 `dist/index.html`。也可 `npm start` 后打开[隼影试飞](http://127.0.0.1:4179/?fly=free&map=coast&start=entry&jet=falcon&pack=MMMMSSLB)或[逐电对照](http://127.0.0.1:4179/?tour=coast&route=energy&jet=volt&pack=MMMMSSLB&part=entry)。自由试飞链接可附加 `&kmh=1050`，限云岬群岛、普通拟真、自由飞行且起点为 `entry`。接受 150～1,500 的整数，省略或填错仍以 916 km/h 入场。确认大厅和普通拟真暂停页显示「试飞 E4」，首届挑战暂停页显示「首届规则」。

1. 在平飞时按 S 半秒，松开后等一秒，试 W、短点、连续反打和带滚转松杆。机头应收住，浅蓝色航迹点继续靠近。检查低速失速后能低头恢复。按 Z 回正和低空辅助会主动改变俯仰。
2. 默认按住 W、S、Q、E 中任一个，轻碰鼠标不应固定镜头。主动拖动仍能环视，松开最后一个方向键镜头回正。C 直接环视。关掉「键盘机动时鼠标环视」再试，松键后应追向预先摆好的白圈。保留旧设置。
3. 机库选均衡挂载，点「急转对比」。首秒读机头和航迹，两个角度节点读各自过线时的用时、空速、高度。916 km/h 入弯，隼影 90° / 180° 为 4.30 / 8.10 秒，逐电为 4.28 / 8.13 秒。苍鲸等三机水平大弯与 E3 相同。按 T 接管，检查重开和返回整备。

### 改动入口

- [版本路由](src/e4/session.ts)与[构建插件](tools/envelope/physical-plugin.mjs)分开生成各版模拟。普通拟真双方、重开和接管使用同一套规则，王牌和盲飞练习成绩分版保存。直接导入 `src/core.ts` 仍是首届版。`node tools/duel.mjs hunter hunter 2 --fleet=E3` 复核旧试飞版。
- [松杆控制](src/e4/control.ts)把未介入、直接俯仰、松杆三个状态记入飞机快照。新输入、指向圈、回正、越界或低空辅助优先。经[舵面与刚体积分](src/e2/forces.ts)消除剩余转速。低空中立时，沿用[障碍物检测](src/terrain.ts)检查桥面，保留桥下通道。[环视输入](src/controls.ts)独立于飞机状态。
- [机体限制](src/e4/limits.ts)与[气动模型](src/e2/model.ts)只为隼影、逐电放宽有升力余量时的正过载指令。标准挂载设计上限为 9.9 g 和 10.0 g。增大升力会消耗更多速度，持续保速能力仍受推力限制。参数为虚构机体的游戏取舍。
- [实飞对比](src/energyTour.ts)记录各自航迹过线时刻。[机库数据](docs/reports/energy-e4.json)由 `node tools/envelope/e4-bench.mjs --write` 生成。更改飞控后同时核对曲线、五机卡片和实飞读数。E2、E3 的报告独立保留。

### 验收和后续

详见[试飞记录](docs/reports/energy-e4.md)、[测试清单](docs/PLAYTESTS.md)和[复测命令](tools/envelope/README.md)。基本检查为 `npm run check`、`npm test`、`npm run build` 和 `npm run build:site`。本轮 Node.js 24.22.2 类型检查通过，独立执行全套 1,104 项测试全部通过，无跳过。首届存档运行 `node cups/01/verify.mjs`。抽取上半场 4934、7743 和下半场 5214、6537、6627、6856 复算，操作、逐秒状态和裁决均一致，校正 0 次。

下一轮优先在实机试连续短点、滚转中压低机头和高速首轮交会，再观察多次交会后存速是否够用。低速失速、倒飞、地形保护与主动看向侧后方需分开判断。自动化覆盖模拟触摸和手柄，实际操纵手感仍需真人试飞。尚未合并到正式规则。

## 第一届环境与开发分支

第一届比赛沿用 0.35.5、选手包 06.5、`arena-1v1-r7`。封存依据见[原始对局与回放](cups/01/results/README.md)、[裁判信息](cups/01/results/engine.json)和[冻结检查](tools/frozen.mjs)。普通试飞版的键鼠与气动调整不改变首届计分。开发和调参使用独立分支，旧环境保留原规则、计分、飞行程序、依赖与回放。更改比赛内核时另建版本，保留旧赛入口及原有核对值。

## 飞行试验 E3（历史分支）

- [新飞控](src/e3/response.ts)负责入弯压坡、俯仰响应、跟随拖动和宽弧转弯。仅改变操纵需求。[基础气动](src/e2/model.ts)、[力与力矩积分](src/e2/forces.ts)和[定高曲线](src/e2/envelope.ts)与 E2 共用。E2 调用不带新飞控的积分入口。
- [主界面](src/main.ts)经[试飞入口](src/e3/session.ts)选择规则。新建状态、配平、双方驾驶、接管与重开使用同一版本。首届挑战、文件赛、正式裁判和旧演示独立。王牌与盲飞练习战绩分版保存。键鼠普通模式的机动环视默认开启，保留先前保存的开关。
- [打包插件](tools/envelope/physical-plugin.mjs)从封存的控制器生成独立的 E2 和 E3 模块。接入点不唯一时中止构建。直接导入 `src/core.ts` 仍得到首届实现。运行 `node tools/duel.mjs hunter hunter 2 --fleet=E2` 可单独对照上一版。
- [试飞台](tools/envelope/e3-bench.mjs)按 60 Hz 统计机头、航迹、指向稳定时间及各机出弯。调整后按[测量说明](docs/reports/energy-e3.md)重测，核对机库、首秒读数、出弯、接管与首届隔离。保留[原 E2 数据](docs/reports/energy-e2.json)。

## 接手后的前五分钟

| 目标 | 入口 | 核对点 |
| --- | --- | --- |
| 运行游戏 | Node.js 24，首次执行 `npm ci`，然后 `npm run dev` | [打开大厅](http://127.0.0.1:4179/)，查看左上角的版本和提交编号 |
| 修改界面 | [入口](src/main.ts) · [根模板](index.html) | 重新执行 `npm run build`，刷新页面。完整的离线游戏在 `dist/index.html` |
| 修改物理 | [模拟](src/core.ts) · [飞行动力](src/aero.ts) · [推演内核](engine/README.md) | 比较相同机型、开局和输入，区分飞行状态和镜头变化 |
| 编写飞行程序 | [程序说明](BOT.md) · [示例](examples/) · [观测与操作](tools/duet/kit/CONTROLS.md) | 在游戏的受限解释器中检查程序，核对呼号、整备和判罚 |
| 复现节目对局 | [赛事档案](cups/01/) · [复现说明](cups/01/results/) | 运行 `node cups/01/replay.mjs first 7743`，从赛事中心打开输出文件 |
| 另办比赛 | [文件赛](tools/duet/README.md) · [自动调度](tools/director/README.md) | 每场独立签发，保护身份文件、交卷原件和登录资料 |

## 新电脑先看这里

在同一地址和浏览器中使用本地存档。迁移前从「赛事中心 → 编写程序」分别复制程序 A、B，单独保存本机导入的图像、音频及比赛记录。转移录像时保留能读取它的游戏构建，复现程序赛还需要对应内核和依赖。[公开试玩站构建](docs/PUBLIC-SITE.md)和单文件游戏有不同的音频与资源打包方式。

## 五分钟内值得核对的场景

1. 在[自由试飞](http://127.0.0.1:4179/?fly=free&jet=falcon)确认飞行方向、油门、俯仰和滚转，暂停换镜头后恢复。
2. 在[双机观战](http://127.0.0.1:4179/?watch=duel&map=coast)切换战机，接管红方并重飞。复查回放与实时飞行能否独立操作。
3. 在「赛事中心 → 赛果与规则」打开一份同版本比赛记录，查验终场、拖动进度、切换镜头。首届正式赛使用 0.35.5 / 06.5 / `arena-1v1-r7`。

<a id="controls"></a>
## 操控与回放

键位以游戏中的设置页为准。驾驶时 T 观察目标，普通观战时 T 接管当前战机。Tab 在双机间切换观察对象。导入的正式比赛记录只读。输入映射和提示要同时覆盖键鼠与触屏，程序仍按固定的模拟步提交操作。

- [操控与设置](docs/PLAYING.md) · [飞行程序](BOT.md) · [历史对照报告](docs/reports/)
- [比赛规则](docs/COMPETITION.md) · [模拟与判定](src/contest.ts) · [回放校验](src/sortie.ts)
- [设计依据](docs/DECISIONS.md) · [模块与测试](docs/PLAN.md) · [完整模块表](README.md#项目架构)

## 验证

`npm run check` 检查类型，`npm test` 运行自动化测试，`npm run build` 生成单文件网页。公开试玩包另用 `npm run build:site`。改动飞行、武器或裁判时，保留原版比赛所需的代码与依赖。第一届的源码、图像和核对值独立于日常构建。
