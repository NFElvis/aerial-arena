# 五机飞行包线

在仓库根目录使用 Node.js 24 和已安装的依赖。

## E8.4 火力与配装复测

### 直接查看当时的结果

先读[火力与配装结论](../../docs/reports/fire-e84.md)。[原始记录](../../docs/reports/e84/)都来自本地模拟。下列命令只读取仓库记录，不需要离线发行包或已有缓存，也不重新打比赛。

```sh
node tools/envelope/e84-report.mjs --data docs/reports/e84 --out .cache/review84-archive
```

打开 `.cache/review84-archive/火力与配装实测.html`。终端末尾应显示 `1680 480 432`，分别是主测局数、只改驾驶的配对样本数和另一批纯炮开局的局数。480 局是主测的子集。原交付网页的 SHA-256 文件校验值为 `063ede5ae48940fa0a1c4b160b765632f966e7e0362563c096ca8683bf787556`。

| 归档文件 | 用途 |
| --- | --- |
| `kit83-final.json`、`k84-brain.json`、`k84-final.json` | E8.3、只改驾驶的中间试验、E8.4 的同机换装记录 |
| `k84-guns-fresh.json` | 独立开局的纯炮对战 |
| `e84-trigger-{before,release}.json`、`e84-stores-{before,release}.json` | 改动前后的固定扳机输入与导弹试射 |
| `f83-hold960.json`、`k84-tempo.json` | [交战节奏抽测](../../docs/reports/fire-e84.md#交战节奏抽测)对应的旧版全组与新版抽样，单独对照相同开局，不参与网页生成 |

### 重新模拟当前源码

在仓库根目录按序执行。第一组同机换装 1,680 局，第二组独立纯炮 432 局，第三组异机节奏抽样 160 局。扳机和导弹脚本使用固定输入，复现操作窗口和伤害，不纳入 AI 胜率。以下命令将写入 `.cache/` 下的同名文件，保留仓库归档不动。需要降低机器负载时可把 `--workers` 调为 1。

```sh
node tools/envelope/e83-loadouts.mjs --sets=all --draws=2 --seed=18254 --workers=4 --out=.cache/k84-final.json
node tools/envelope/e83-loadouts.mjs --sets=guns --draws=3 --seed=49410 --workers=3 --out=.cache/k84-guns-fresh.json
node tools/envelope/e8-tempo.mjs --draws=1 --quick --seed=27191 --workers=2 --out=.cache/k84-tempo.json
node tools/envelope/e84-trigger.mjs --out .cache/e84-trigger-release.json
node tools/envelope/e84-stores.mjs --out .cache/e84-stores-release.json
node tools/envelope/e84-report.mjs --baseline docs/reports/e84 --out .cache/review84
```

`--data` 指定当前输入目录，默认为 `.cache/`。`--baseline` 可单独指定旧版与中间试验目录，省略时沿用输入目录。最后一步把本次重测与仓库里的四份历史数据配对。中间试验保留旧武器数值，最终版又微调了发射判断。单独复测旧版扳机和导弹试射时，将两个工具复制到 E8.3 的 `c0000a7` 源码树对应目录，输出另存。不要用新版覆盖历史对照。

## E8.3 驾驶与配装复测

五机对战默认按两套同装、六图、两档、换边比较。测试驾驶时只用各机在该决策时刻看得见的信息。`--focus volt` 可只保留逐电出场的组合。装备测试双方同款机，使用统一的机型轮换表。`--only` 用 `组名/左方/右方` 选择独立对比。详情见[实测说明](../../docs/reports/ai-e83.md)。

```sh
node tools/envelope/e8-tempo.mjs --draws 2 --seed 27191 --workers 5 --out .cache/f83-hold960.json
node tools/envelope/e8-tempo.mjs --draws 1 --seed 68211 --focus volt --workers 4 --out .cache/volt83-83.json
node tools/envelope/e83-loadouts.mjs --sets=all --draws=2 --workers=5 --seed=18254 --out=.cache/kit83-final.json
node tools/envelope/e83-loadouts.mjs --sets=all --workers=3 --draws=3 --seed=49410 --only=guns/classic/stream,guns/classic/heavy,guns/classic/laser,missiles/SS/MM,missiles/DD/MM,missiles/NN/MM,modules/SS/balanced,recipes/cup/balanced --out=.cache/kit83-confirm.json
node tools/envelope/e83-loadout-summary.mjs .cache/kit83-final.json
node tools/envelope/e83-report.mjs
```

最后一步需要离线包中的 `81-hold384.json`、`82-hold960.json` 和 `volt83-82.json` 放入 `.cache/`。要重跑旧样本，分别在独立目录检出 `f2d62ff` 和 `e16b4d7`，仅带入当前的 `tools/envelope/e8-tempo.mjs` 统计工具。沿用第一条命令的种子和批次，E8.1 增加 `--focus volt`，分别输出前两个文件。E8.2 另按第二条命令运行，输出第三个文件。`e83-report.mjs` 会核对赛程、换边和未调整驾驶的三机相互对战结果，生成 `.cache/review83/机体与配装实测.html`。

## E8 交战节奏

在仓库根目录依次执行。第一组每版 960 局，第二组每版 400 局。最后一项固定 E7 引擎，只换逐电驾驶输入，每种策略 192 局。逐局明细留在 `.cache/`，汇总写入 [docs/reports](../../docs/reports/tempo-e8.md)。

```sh
node tools/envelope/e8-tempo.mjs --edition=E7
node tools/envelope/e8-tempo.mjs --edition=E8
node tools/envelope/e8-tempo.mjs --report
node tools/envelope/e8-tempo.mjs --edition=E7 --sets=classic,stream,heavy,laser,heavyPair --quick --draws=1
node tools/envelope/e8-tempo.mjs --edition=E8 --sets=classic,stream,heavy,laser,heavyPair --quick --draws=1
node tools/envelope/e8-tempo.mjs --report --sets=classic,stream,heavy,laser,heavyPair --quick --draws=1
node tools/envelope/e8-interceptor.mjs --edition=study --write
```

下节的浏览器、音效与入口脚本沿用原文件名。当前页面与试飞中心显示 E8，飞行曲线沿用 E7。

## E7 五机对照

```sh
node tools/envelope/e7-bench.mjs --write
node tools/envelope/e7-duels.mjs --edition=E6 --repeat=2
node tools/envelope/e7-duels.mjs --edition=E7 --repeat=2
node tools/envelope/e7-duels.mjs --report --repeat=2
npm run build -- --with-cup
node tests/browser/e7-flight.mjs
node tools/e7-soundcheck.mjs
node tools/envelope/e7-launcher.mjs
```

第一项生成机库与对照表。`--sweep` 追加多速度盘旋与转向复核。对战脚本以相同配置和程序两两换边，`--repeat=2` 每图两组开局。试飞中心读取本地五机实拍与离线混音，缺失时仍可用纯数据入口。浏览器验收需 Playwright 与 Chrome，音频依赖说明见 `tools/e7-soundcheck.mjs`。两项均可跳过，直接生成入口。普通本机服务允许 `/trials` 和 `/range`，公开构建不加载这些本地文件。

## E6 武器试射与换边对照

从根目录运行。第一个命令需先构建游戏。四组对战结果在 `.cache/`，正式交卷只读，旧程序由游戏的隔离解释器执行。对照见[武器报告](../../docs/reports/weapons-e6.md)。

```sh
node tools/envelope/e6-launcher.mjs
node tools/envelope/e6-range.mjs --write
node tools/envelope/e6-duels.mjs --edition=E5
node tools/envelope/e6-duels.mjs --edition=E6
node tools/envelope/e6-duels.mjs --edition=E5 --varied
node tools/envelope/e6-duels.mjs --edition=E6 --varied
node tools/envelope/e6-cup-check.mjs
node tools/envelope/e6-cup-check.mjs --extra=1
node tools/envelope/e6-cup-check.mjs --extra=2
node tools/envelope/e6-cup-check.mjs --combine
node tools/envelope/e6-report.mjs
```

可加 `--quick` 在云岬用飞萤做小样本检查，`--workers=4` 调整内置对抗并发数。`--varied` 为另一批开局，主要看整套预设。前三名的三个批次需使用同一版本和参数。`--combine` 会校验开局和设置。重新评估时应保留上一轮数据，内置对抗用 `--out`，三席复测用 `--series=r数字` 指定各自的输出。

## E5 偏航、机动襟翼与整备平衡

[试飞与平衡记录](../../docs/reports/energy-e5.md) · [机库数据](../../docs/reports/energy-e5.json)。省略 --write 时不覆盖已有数据。运行批量对战时建议避开限时程序测试。

```sh
node tools/envelope/e5-bench.mjs --release --sweep --write
node tools/envelope/e2-routes.mjs --e5 --extra
node --test tests/e5-controls.test.mjs tests/e5-balance.test.mjs
node tools/envelope/e4-duels.mjs hunter --e5
node tools/envelope/e4-duels.mjs ace --e5
node tools/envelope/e5-kits.mjs --workers=8 --variants=classic,heavy,laser,noPod,noExtraFlares,swift,comet,twin,standard,horizon,podToStandard,flaresToBoost
node tools/envelope/e5-kits.mjs --samples=3 --variants=heavy,laser
node tools/envelope/e5-kits.mjs --board=MMSSNNFF --variants=classic,heavy,laser
npm run build
node tools/envelope/e5-launcher.mjs
```

E5 对战沿用 E4 的八个开局，分别测两档内置驾驶。装备脚本只换同机对手的一项配置，每个组合跑两次、第二次换边。加 --quick 只测一张图和飞萤。正式复演使用 cups/01 下的脚本。

## E4 存档

先读 [E4 试飞说明](../../docs/reports/energy-e4.md)。以下命令不计正式比赛成绩，也不写入玩家存档。

```sh
node tools/envelope/e4-bench.mjs --release --conditions --tracking --sweep
node tools/envelope/e4-bench.mjs --stress --cup
node tools/envelope/e2-routes.mjs --e4 --extra
node --test tests/pitch-speed.test.mjs tests/mouse-flight.test.mjs tests/turn-entry.test.mjs
node tools/duel.mjs hunter hunter 2 --fleet=E4
```

`--release` 比较五机松杆，`--stress` 增加八秒观察、受损重载和低空俯冲，`--cup` 用相同输入对照首届受力模型，`--conditions` 让两架重点机型飞不同高度、速度和挂载，`--tracking` 测移动指向，`--sweep` 覆盖定高转弯、不同横向输入和反打。`--write` 会重建 [E4 机库数据](../../docs/reports/energy-e4.json)，仅在模型改动后使用。重建后同时核对整备卡片、曲线、急转画面和报告。只改文案无需刷新数据。

完整对战对照用 `node tools/envelope/e4-duels.mjs ace` 和 `node tools/envelope/e4-duels.mjs hunter`。单条命令各跑 E3 与 E4 同条件的 1,200 局，耗时数分钟。只统计不同机型之间的胜率，同时保留同机对战检查耗时与结束原因。少量抽查可沿用 `node tools/envelope/duels.mjs --fleet=E4 --skill=ace --seeds=2 --out=.cache/e4-ace`，它的种子和对阵不同。

## E3 与 E2 存档

[E3 测量条件](../../docs/reports/energy-e3.md)包括首秒抢角、稳定指向、反打、移动跟随、盘旋和高度变化。

```sh
node tools/envelope/e3-bench.mjs --tracking --conditions --sweep
node tools/envelope/e2-routes.mjs --e3
node --test tests/turn-entry.test.mjs tests/physical-flight.test.mjs
node tools/envelope/duels.mjs --fleet=E3 --skill=ace --seeds=2 --out=.cache/e3-ace
```

只在更新机库实测数据时运行 `node tools/envelope/e3-bench.mjs --write`，然后检查整备页和 [PLAYING.md](../../docs/PLAYING.md) 的五机表。E2 的对照工具保留原默认值。运行 `node tools/envelope/e2-bench.mjs` 对照[原记录](../../docs/reports/energy-e2.md)。普通对局可以指定 `--fleet=E2`、`--fleet=E1` 或 `--fleet=C1`。不同版本的结果请另选输出路径。

## 原版 C1 工具

```sh
node --test tests/envelope.test.mjs
node tools/envelope/run.mjs --out .cache/before
# 改动后换一个输出目录，保留基线
node tools/envelope/run.mjs --out .cache/after
```

双击新目录的 index.html。选一架机、切换高度、移动速度标记，点击「与旧版 JSON 对照」读入旧目录的 envelope.json。差值为新减旧，比较同高度下各自的峰值，峰值所在速度可以不同。文件只在本地浏览器处理。默认俯视图取自游戏的 iconPaths。可选参数 `--portraits portraits.json` 接受以机型 ID 为键、以游戏机库 Showroom.portrait 生成的透明 WebP 或 PNG 数据 URL 为值的对象。

## 五机试案

生成五套离线图表和入口页。游戏另用 `npm run build` 生成，双击 `.cache/fleet/index.html` 可进入盲飞，或在同一页展开六张指标对照图。

```sh
node tools/envelope/run.mjs --fleet original --out .cache/fleet/original
node tools/envelope/run.mjs --fleet A --out .cache/fleet/A
node tools/envelope/run.mjs --fleet B --out .cache/fleet/B
node tools/envelope/run.mjs --fleet B1 --out .cache/fleet/B1
node tools/envelope/run.mjs --fleet C1 --out .cache/fleet/C1
node tools/envelope/compare.mjs
```

`original` 是 0.29 机体参数，`A` 和 `B` 来自第 6 号提案，`B1` 是 0.30 至 0.34 的参数，`C1` 是 0.35 的五机参数。各组都在当前引擎下运行。网页固定使用 C1，`?silent=1&blind=1` 进入盲飞。变更和对照结果见[五机与指向实测](../../docs/reports/falcon-v351.md)和[地形评测](../../docs/reports/terrain-v350.md)，[0.30 初次试飞报告](../../docs/reports/flight-v30.md)保留作历史记录。修改气动参数后，把 C1 输出目录里的 `profile.json` 更新到 `docs/reports/flight-v351.json`，再运行 `node --test tests/approaches.test.mjs`。机库对比和导出卡片使用其中的千米实测数据。

```sh
node tools/envelope/duels.mjs --fleet original
node tools/envelope/duels.mjs --fleet A
node tools/envelope/duels.mjs --fleet B
node tools/envelope/duels.mjs --fleet B1
node tools/envelope/style.mjs --fleets original,B,B1 --seeds 2
```

每条命令通过 `tools/duel.mjs` 跑十组异机对位。默认双方均为游隼，每张地图用开局 0–11，每个开局交换一次位置，结果写入 `.cache/fleet/duels-组名.json`。数组依次为第一架胜、第二架胜、平局。可用 `--seeds 6 --skill ace --out .cache/other` 改用另一批设置并单独保存。

`totals` 记录局数、发生接触、相撞结束、到时，以及末 30 秒无损伤的局数。这些指标可重叠。`style.mjs` 单独写入 `style.json`，按机型、地图、开局、席位排序并核对每组记录。

## 口径

- 无损、默认配置、拟真规则。海岛自由飞行，高度 1,000、2,250、3,000 m。直飞和转弯使用满油门、不加力的推力上限。3 秒加速另做加力组。
- 每 10 km/h 取一个速度点，区间 200–1,500 km/h。低于引擎 1 g 失速参考的点不画。瞬时转率是理想水平协调转弯上界，机体已经侧倾，载荷历史清零。峰值速度取采样点，有网格误差。
- 通过 trimStart 的速度缩放得到不同参考升力对应的迎角，恢复原速，用 advanceFlight 在极短时间步内测出速度变化与支撑加速度。由水平协调转弯几何换算航迹转率。这里使用当前引擎配平曲线随动压变化的性质，换了配平模型应复核。平飞剩余比功率 Ps 来自速度乘切向加速度再除以重力加速度。
- 持续转弯先对载荷历史的变化率找零点，再在载荷和升力上界内求不掉速的最大转率。先达到载荷或迎角上界时回收多余推力。二分法假定所测范围内可行载荷连续，极速为 500–1,800 km/h 内平飞余量由正转负的位置。持续解为空时图上留白。台架无法保证在低速区有足够操纵能力。
- 使用 step 复核 12 秒。只在开始时设置姿态、角速度与连续载荷历史，后续用专家模式控制。稳盘测最后 8 秒水平速度方向变化，全程不得被地形或边界接管。采用下述筛选标准，转率偏差不超过 0.1°/s，速度偏差不超过 2 km/h，高度偏差不超过 2 m，全程无失速标记。这些阈值用于挑选稳定样本。按估计转率降序最多检查 15 个候选，选择第一个通过者，不保证它是全局最大值。另做 666、900、1,000 km/h 的固定点检查和极速附近的 12 秒直飞。
- 实飞操控另起平飞。普通鼠标每帧横移 60 px，1280 × 720，从平飞开始分别测水平航迹累计转过 90° 和 180°，后者全程不松杆。手动滚转以右倾角首次越过 90° 计时，反打从首次右倾 45° 到反向左倾 45° 计时。手动组立即改为反向满杆，鼠标组立即改为每帧反向移动 60 px。另测手动满杆拉起 2 秒内失速标记帧数，标记有回滞。频率 60 Hz。
- 云岬群岛 13 环沿用 `5c94de1` 的路线、安全高度、起飞和逐环指向法。程序按 60%、满油门、持续按 Shift 三种方式各飞一遍。穿环时间按相邻两帧的位置插值。漏环、重生、边界或低空接管会中止测量。
- 对照时保持机型、版本、输入、默认配置和测量方法可追溯。不要把包线排序直接解释为比赛胜率或现实航空器性能。

## 产物

| 文件 | 内容 |
|---|---|
| index.html | 离线图表，含三个高度、机型选择、同输入对比、失败点和旧版导入 |
| envelope.json | 全量样本、版本、源文件摘要及机库描述 |
| profile.json | 给驾驶程序和复测用的精简档案，含发动机和左翼各受损一半的独立样本，失速后解除标记的帧数 |
| summary.csv | 五机峰值、复核点和极速直飞偏差 |
| curves.csv | 包线采样点，转率单位 °/s，速度 km/h，Ps 单位 m/s |
| handling.csv | 同一操作下的实飞结果，含高度变化、反打与失速标记 |
| circuit.csv | 每个机型、油门模式和环的累计秒数，reference / full / shift 对应 60% / 100% / 按住加力 |
| checks.csv | 逐项稳盘复核，包括未通过的候选点 |
