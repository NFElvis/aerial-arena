# R14 并肩作战 · 编队练习包

R14 练习包内，自由战和余烬都默认采用 R14。练习成绩不计入正式比赛。源码控制台保留旧的 R1 默认值，从仓库根目录直接运行 `train.mjs` 时，明确加上 `--rules R14`。R13 包继续以自由战 R13、余烬 R12 为默认值。

## 选手使用

使用 Node.js 24。解压或复制完整目录后，不需要联网或安装额外依赖。把同一份 JavaScript 驾驶程序放入 `选手/蓝队.js`，先跑「通用程序体检」。它会把这份程序放到双方每个可编程机位。普通战六图各九种人数，余烬普通、极限各三种人数，共 60 局。只指定一张地图时，测试该图九种人数与云岬六局余烬。体检检查运行与报错，不对输赢打分。

以下命令在练习包根目录运行。第一条只跑维港体检。后两条分别跑十局天柱峰林 2 对 3 和十局极限余烬。每批结果另存入「练习记录」。

```powershell
node tools/raid/flight-check.mjs 选手/蓝队.js 51011 city
node tools/raid/formation-launch.mjs 10 51011 2 3 pillars 360
node tools/raid/formation-launch.mjs 10 51011 2 elite
```

要改机位、配装和导出特定一局，直接使用 `train.mjs`。以下命令在源码根目录和练习包里均可运行。指定同名输出文件会覆盖原结果。

```powershell
node tools/raid/train.mjs --rules R14 --team 2 --red 3 --map city --all examples/raid/flight.js --redAll examples/raid/flight.js --games 5 --seed 51011 --replay 51013 --save 维港51013.raid.json --out 维港逐局.json
node tools/raid/train.mjs --rules R14 --team 2 --boss elite --all examples/raid/flight.js --games 5 --seed 51011 --save 余烬51011.raid.json
```

- 指定 `--red 1..3` 开启自由战。双方各 1 至 3 机，地图支持 `coast`、`canyon`、`fjord`、`city`、`caldera`、`pillars`，默认云岬。时限 1 至 360 秒。
- 省略 `--red` 时固定云岬。默认 `--boss ace`，也可用 `elite` 极限余烬或 `spar` 陪练。时限 1 至 240 秒。两类默认均为 240 秒。
- `--all` 与 `--redAll` 分别配置全队，`--pilot2`、`--redPilot2` 等单席参数优先。录制的是输入，回放不需要运行选手代码。可将文件导入对应版本游戏的「战斗录像」。

## 编程接口

游戏与包内「给 AI 的驾驶指南」共用 `flightGuide(seat,r12,r13,true)`。原示范 `flight.js` 继续可用。打包时如存在 `examples/raid/wing14.js`，也会附带该示范，不覆盖已有选手文件。

- 每架飞机的本队编号 `v.id` 始终为 1 至 3。只有 `v.id===v.leaderId` 可以发送 `order`。长机出局后由剩余机中编号最小的递补。红方程序也用这套本队编号，逐局报告里的物理机位 0 仍是红方首席或余烬。
- 任意机位可以返回 `request:'help'` 或 `request:'focus'`，与 `radio` 独立。请求指向本步选中的合法目标。下一次决策读取队友的 `v.requests`，每条带 `from`、`kind`、`targetId`、`age`。年龄按秒算。敌方首席或余烬的编号 0 有效。
- 每名队友只保留最新请求，最长六秒。四秒内重复求援或向同一目标重复集火会被忽略。程序可以按自身处境决定是否响应。请求不补发目标坐标，不替代目视锁定。程序也能读取 `v.timeLimit`、`v.remainingTime` 和 `v.terrainFan`。

## 打包与验收

仓库根目录执行以下命令。最后一项只读检查练习包，在内存里用随包示例验证两种 R14 与两种历史录像。若使用自定义输出目录，给最后一条命令追加目录路径。

```powershell
node tools/raid/kit.mjs --r14
node --experimental-strip-types --test tests/raid/r14-kit.test.mjs tests/raid/train.test.mjs tests/raid/r11-flight.test.mjs tests/raid/r13-air.test.mjs
node tests/raid/r14-kit-package.mjs
```

2027-01-01 协作树验证使用主树开发中引擎 `0044c9c`。上述 36 项测试通过，独立包引擎与同版源码一致，双翼示范开局 41077 体检 60/60，无主机超时重跑。另跑开局 61126 维港 2 对 3、61127 极限双机和 61128 旧双机快捷入口，均生成并校验 AA-R14 录像。独立构建 R13 包也核对了两个旧默认值。R11 至 R13 驾驶指南与起点提交逐字一致。这里没有对战术强度、真人操作或最终交付版做推断，主树定版后需要用最终引擎重新构建和验收。
