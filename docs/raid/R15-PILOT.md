# R15 参赛端研究 · 疾矢

2027-01-02，基线 `d2068fd`，独立分支 `feat/r15-pilot`。**本报告所有实战使用 R14 原判定**，可以作为候选改动的基线。参赛端未修改物理、武器、内置驾驶或裁判。数据来自自动对战，未评估真人难度。

## 结论和推荐

- 针对隼影、猎隼、均衡装的雁阵，推荐逆翎常规追射或飞萤迎头侧切，猎隼搭配 `PPDDSSFF`，首选叠羽。留出组单机、双机、三机各打 12 局，逆翎 35 胜 1 负，飞萤 36 胜。换边后仍有优势，但对手只代表这一种组合。
- **对强逆翎，先试飞萤的迎头侧切。** 同为猎隼、`PPDDSSFF`、首选叠羽，飞萤对疾矢常规追射的逆翎，单挑 10 胜 2 负，双机 9 胜 3 负。飞萤改用雁阵后单挑仅 6 胜 6 负，双机则有 9 胜 1 负 2 平。是否有队友、程序如何抢第一轮射击机会，都会改变排序。
- 在同款猎隼均衡装下，固定对手为疾矢常规追射逆翎。留出组里苍鲸保速长弯 1 胜 11 负，常规追射 3 胜 9 负，飞萤常规追射 9 胜 2 负 1 平。苍鲸在内置对手实验中若更强，这两组证据可以同时成立。不建议凭其中任意一组就增减机身性能。
- 近战挂载有明确的强势对局，仍有可行反制。双方都用飞萤猎隼侧切时，均衡装对 `PPDDSSFF` 由单挑 4 胜 7 负 1 平转为双机 9 胜 3 负。均衡装对同一逆翎的双机胜场也与近战装相同。不能从本组确认“叠羽、双岚、雨燕、双诱饵”组合在不同人数下垄断，更没有单独削弱某一张挂载的充分证据。

## 交付和复核边界

[疾矢脚本](../../examples/raid/lance15.js) 每个机位独立运行。默认顶层 `const tactic='press'` 为常规追射，改成 `'brace'` 即为推荐飞萤侧切。同一文件可装入双机或三机每一个位置。两者只改变预设打法，不按种子设分支。程序只读取公开观察、连续目视速度变化、友机状态与允许的通信，失去本机目视时只导航。电台沿用双翼的目标编号、发射意图、机况和剩余导弹数。普通对战为本次实测范围，余烬重平衡留待后续版本。

- 常规追射利用飞机与目标的相对速度计算弹丸提前量，激光只补偿跟瞄延迟。近距抢弯时适量放襟翼，预测交错位置，尽量在友机穿过炮线时停火。仍可能发生相撞、触地和误伤。
- 侧切在迎头接近、距离约 950–1440 米、边界留有余量时向一侧转 0.9 秒，再转回抢射。长弯采用较高转弯速度、较低横向操纵量和收襟翼。抢内圈则提前收速，近距离尝试用襟翼争取转弯。
- [对照工具](../../tools/raid/r15-pilot-lab.mjs) 用官方 `settings`、`play` 和隔离的 QuickJS 驾驶环境。最多四线程，统计在每一步完成后读取结果，不回传程序。选择 `--reels` 时为录像标出驾驶员并由同一引擎完整复算。
- 原判定引擎快照 SHA256 为 `6d3b5f0d11d118f4ddf015a68a75687eabf4de9151c2bd3062cf8c6d6e3fcb3b`。程序冻结在 `952dccb`。常规追射代码 SHA256 为 `47f0638ca20f4df928f3ef7294b03dcdaddc17dc42f56510a4c0a086e06bb6dd`，侧切版为 `c155a3df305d669f46e0db390dc32605093c10a02f02df826fc6ec85ab600e43`。

## 实验设计

调试组从 610151 起，筛查 438 局，采用 76、105、120 秒短时限。脚本冻结后，使用事先未见的 730151–730156 六组开局、默认 240 秒时限验证 180 局。观察到飞萤反制后，在同六组开局追加 96 局换装对照。重复生成两盘完整录像单列。各组之间共用多个开局，局数不能视作同等数量的独立样本。逐条核对 714 局记录，所有配对均为同地图、同开局、同组别、先蓝后红，未发生主机超时重试。

六组按顺序对应云岬、峡谷、峡湾、维港、环礁和峰林。同一地图开局交换红蓝两场。每行“换边双胜”指候选方在一个开局中换到红方和蓝方都取胜的组数，最多六组。“换边双负”同理。净机况是双方剩余总机况分别除以本队开局架数后相减。前 20 秒净伤为双方对敌伤害总量之差。近距伤害按命中时两机间距小于 600 米统计，不能当作发射距离。时限结算计入当局胜负。

### 留出对照

| 候选 | 对手 | 人数 | 胜/负/平 | 换边双胜/换边双负 | 到时限 | 前20秒净伤 | 终局净机况 | 事故/误伤值 |
|---|---|---|---|---|---|---|---|---|
| 逆翎常规 · 近战 | 隼影雁阵 · 均衡 | 1 对 1 | 12/0/0 | 6/0 | 0 | 46 | 100 | 0/0 |
| 逆翎常规 · 近战 | 隼影雁阵 · 均衡 | 2 对 2 | 11/1/0 | 5/0 | 0 | 59.33 | 66.33 | 0/0 |
| 逆翎常规 · 近战 | 隼影雁阵 · 均衡 | 3 对 3 | 12/0/0 | 6/0 | 0 | 94.58 | 83.31 | 0/0 |
| 飞萤侧切 · 近战 | 隼影雁阵 · 均衡 | 1 对 1 | 12/0/0 | 6/0 | 0 | 31 | 100 | 0/0 |
| 飞萤侧切 · 近战 | 隼影雁阵 · 均衡 | 2 对 2 | 12/0/0 | 6/0 | 0 | 42.42 | 83.5 | 0/0 |
| 飞萤侧切 · 近战 | 隼影雁阵 · 均衡 | 3 对 3 | 12/0/0 | 6/0 | 0 | 69.83 | 75.44 | 1/0 |
| 飞萤常规 · 近战 | 逆翎常规 · 近战 | 1 对 1 | 9/3/0 | 3/0 | 0 | -6.33 | 37.33 | 1/0 |
| 飞萤常规 · 近战 | 逆翎常规 · 近战 | 2 对 2 | 7/2/3 | 3/0 | 1 | -3 | 21.04 | 4/0 |
| 飞萤侧切 · 近战 | 逆翎常规 · 近战 | 1 对 1 | 10/2/0 | 5/1 | 0 | 13.17 | 60.67 | 0/0 |
| 飞萤侧切 · 近战 | 逆翎常规 · 近战 | 2 对 2 | 9/3/0 | 3/0 | 0 | 15 | 28.75 | 0/0 |
| 飞萤雁阵 · 近战 | 逆翎常规 · 近战 | 1 对 1 | 6/6/0 | 2/2 | 0 | -9 | -4.33 | 0/0 |
| 飞萤雁阵 · 近战 | 逆翎常规 · 近战 | 2 对 2 | 9/1/2 | 4/0 | 1 | 5.33 | 35.96 | 1/0 |
| 苍鲸长弯 · 均衡 | 逆翎常规 · 均衡 | 1 对 1 | 1/11/0 | 0/5 | 0 | -1.67 | -83 | 0/0 |
| 苍鲸常规 · 均衡 | 逆翎常规 · 均衡 | 1 对 1 | 3/9/0 | 1/4 | 0 | -6 | -45.75 | 1/0 |
| 飞萤常规 · 均衡 | 逆翎常规 · 均衡 | 1 对 1 | 9/2/1 | 4/0 | 2 | 0 | 54 | 1/0 |

表中近战装为猎隼，完整挂载为 `PPDDSSFF`，且首选叠羽。均衡为猎隼、`MMMMSSLB`、首选青隼。事故计本方触地或相撞事件数。选择相同程序和武备时可以更好地观察机体差异，但不会消除该程序自身的操纵取向。

### 追加飞萤换装

固定候选方为飞萤、疾矢侧切、猎隼。先与常规追射逆翎比较，再与同机、同程序的飞萤直接比较，后者只更换挂载。

| 飞萤挂载 | 对手 | 人数 | 胜/负/平 | 换边双胜/换边双负 | 到时限 | 前20秒净伤 | 终局净机况 | 事故/误伤值 |
|---|---|---|---|---|---|---|---|---|
| PPSSSSFF | 逆翎常规 · 近战 | 1 对 1 | 7/3/2 | 3/1 | 2 | -0.83 | 28.83 | 0/0 |
| PPSSSSFF | 逆翎常规 · 近战 | 2 对 2 | 3/8/1 | 0/2 | 1 | -12.67 | -21.29 | 0/0 |
| PPSSSSFF | 飞萤侧切 · 近战 | 1 对 1 | 2/5/5 | 0/1 | 5 | 0 | -25 | 1/0 |
| PPSSSSFF | 飞萤侧切 · 近战 | 2 对 2 | 5/7/0 | 1/2 | 1 | 5.83 | 0.67 | 0/0 |
| MMMMSSLB | 逆翎常规 · 近战 | 1 对 1 | 7/5/0 | 3/2 | 0 | -16.67 | -7.58 | 0/0 |
| MMMMSSLB | 逆翎常规 · 近战 | 2 对 2 | 9/3/0 | 3/0 | 0 | -11.17 | 24.33 | 0/0 |
| MMMMSSLB | 飞萤侧切 · 近战 | 1 对 1 | 4/7/1 | 1/3 | 0 | -46 | -27.67 | 1/0 |
| MMMMSSLB | 飞萤侧切 · 近战 | 2 对 2 | 9/3/0 | 3/0 | 0 | 7.75 | 25.67 | 0/0 |

`PPSSSSFF` 将一组叠羽换成两枚雨燕，首选雨燕。均衡装还会改变吊舱、诱饵、加力和导弹构成。前一对照能比较“首选叠羽或首选雨燕”的整套实用差异，后一对照只能比较整套方案。单挑结果和双机结果应分开解读。以上追加对照复用同一批开局，属于探索性验证。

## 两场熔火环礁对照

开局 730155，飞萤侧切对逆翎常规追射，双机，猎隼、`PPDDSSFF`、首选叠羽。两局的首损都在飞萤一方，随后飞萤获胜。开局前 20 秒飞萤已分别多打了 54 和 32 点伤害，因此不能把人数落后等同于全局劣势。

| 飞萤阵营 | 飞萤首损步 | 逆翎首损步 | 终局步 | 终局时间 | AA-R14 录像签名 |
|---|---|---|---|---|---|
| 蓝 | 1616 | 1707 | 2432 | 40.53 秒 | `-1194702123` |
| 红 | 1640 | 1743 | 2620 | 43.67 秒 | `1716873263` |

## 调试观察

- 三图、76 秒初筛中，逐电挂六枚长空和双加力舱，雷鸣远击，面对隼影均衡雁阵，前 20 秒平均净伤 +16.5，最后 0 胜 5 负 1 平。试图取得机况优势后高速拉开的逐电在同组 0 胜 6 负。六图、120 秒的逐电高速穿越对强逆翎，前 20 秒净伤 +27.33，最后 3 胜 6 负 3 平，有三起相撞。远距先手和领先脱离均未表现出稳定获胜能力。
- 同样六图和雁阵对照，逆翎猎隼 `PPDDSSFF` 与隼影猎隼均衡全用雁阵，单挑和双机各 12 胜。把候选换成同装隼影的疾矢侧切，单挑 8 胜 3 负 1 平，双机 10 胜 2 负。程序和装备都值得单独核对。
- 更早的筛查提交为 `b5d5b85`。后续加入 `curve` 和 `hook` 两个试验分支，没有改动已测打法的决策参数。短时限、同一组种子、固定对手和同图开局相关性都限制了这些结论。

重新读取导出的两份 JSON 并完成原规则全片校验。蓝方飞萤一局，逆翎二号用猎隼击落飞萤二号。飞萤长机随后用双岚击落逆翎长机，用猎隼击落逆翎二号。换边后首损同样是飞萤二号，飞萤长机先用猎隼击落逆翎长机，再用双岚击落逆翎二号。两局均为实际武器击落，没有依靠相撞或触地取胜。

## 复现

在项目根目录执行。使用 `--plan` 可只检查排程。短名版配装见工具顶部，也可输入 `机型:主炮:挂载:首选`。以下给出正式留出、追加对照与完整录像命令。文件名可按需调整，避免覆盖已有结果。

```powershell
node tools/raid/r15-pilot-lab.mjs --a press@wisp:classic:PPDDSSFF:twin,brace@wisp:classic:PPDDSSFF:twin,wing@wisp:classic:PPDDSSFF:twin --b press@twin --size 11,22 --seed 730151 --count 6 --seconds 240 --out .cache/r15-pilot/hold1.json
node tools/raid/r15-pilot-lab.mjs --a press@twin,brace@wisp:classic:PPDDSSFF:twin --b wing@stock --size 11,22,33 --seed 730151 --count 6 --seconds 240 --out .cache/r15-pilot/hold2.json
node tools/raid/r15-pilot-lab.mjs --a curve@whale,press@whale,press@wasp --b press@crow --size 11 --seed 730151 --count 6 --seconds 240 --out .cache/r15-pilot/hold3.json
node tools/raid/r15-pilot-lab.mjs --a brace@close,brace@wasp --b press@twin,brace@wisp:classic:PPDDSSFF:twin --size 11,22 --seed 730151 --count 6 --seconds 240 --out .cache/r15-pilot/pack.json
node tools/raid/r15-pilot-lab.mjs --a brace@wisp:classic:PPDDSSFF:twin --b press@twin --size 22 --seed 730155 --count 1 --map caldera --seconds 240 --reels .cache/r15-pilot/films --out .cache/r15-pilot/replay.json
```

调试组命令如下。前四批来自 `b5d5b85`，后两批来自 `952dccb`，使用当前脚本重跑时应以逐局结果核对，不将已观察过的开局重新记作独立样本。

```powershell
node tools/raid/r15-pilot-lab.mjs --a press@gun,press@beam,press@close,rush@rush,brace@twin,long@range,kite@rush --b wing@stock --size 11 --count 3 --seed 610151 --seconds 76 --out .cache/r15-pilot/scout.json
node tools/raid/r15-pilot-lab.mjs --a brace@twin,press@twin,brace@pair,brace@raven:classic:MMMMSSLB,brace@falcon:classic:PPDDSSFF:twin,brace@burst,brace@raven:laser:PPDDSSFF:twin,wing@twin,brace@stock --b wing@stock --size 11 --count 6 --seed 610151 --seconds 120 --out .cache/r15-pilot/cut.json
node tools/raid/r15-pilot-lab.mjs --a press@close,press@cut,brace@stock,brace@twin,press@burst,long@high,rush@rush,kite@twin --b press@twin --size 11 --count 6 --seed 610151 --seconds 120 --out .cache/r15-pilot/chase.json
node tools/raid/r15-pilot-lab.mjs --a press@twin,brace@twin,wing@twin,brace@stock,rush@rush --b wing@stock --size 22 --count 6 --seed 610151 --seconds 120 --out .cache/r15-pilot/team.json
node tools/raid/r15-pilot-lab.mjs --a curve@orca:classic:PPDDSSFF:twin,hook@wisp:classic:PPDDSSFF:twin,press@orca:classic:PPDDSSFF:twin,press@wisp:classic:PPDDSSFF:twin,brace@orca:classic:PPDDSSFF:twin,brace@wisp:classic:PPDDSSFF:twin --b press@twin --size 11 --count 6 --seed 610151 --seconds 105 --out .cache/r15-pilot/whale.json
node tools/raid/r15-pilot-lab.mjs --a curve@whale,press@whale,press@wasp,brace@wasp,press@stock --b press@crow --size 11 --count 6 --seed 610151 --seconds 105 --out .cache/r15-pilot/clean.json
```
