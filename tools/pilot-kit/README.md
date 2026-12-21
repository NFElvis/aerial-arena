# 苍穹竞技场 · 45 分钟独立试赛

从领取材料时开始计时。在这个目录交付 `entrant.pilot.js` 与 `REPORT.md`。只能看本文和 PROMPT.txt，按下列命令运行本机测试。不要查看 arena.cjs、服务实现、其他目录、他人飞行员或源码，不可联网、调用其他模型或子代理。禁止利用非公开信息。不要根据公开练习编号硬编码决策。

## 本机练习

已准备 Node.js 24。命令在选手目录运行，无需安装依赖。工具只把你指定的文本发给本机 127.0.0.1 的裁判，不写入参赛记录。

```powershell
node arena.cjs --check
node arena.cjs --fields
node arena.cjs entrant.pilot.js --vs=gull --map=coast --trace=1
node arena.cjs entrant.pilot.js --vs=wick --map=all --pairs=1 --seed=27
node arena.cjs entrant.pilot.js --vs=post --map=pillars --pairs=2
node arena.cjs entrant.pilot.js --vs=own-v1.pilot.js --map=fjord
```

- `gull` 界鸥、`wick` 烛尾、`post` 驰笺是真实对手，均会主动攻击。还可选 `track` 和 `weave` 两条固定航迹靶机，用于基础调试。可对打自己写的旧版，文件放同一目录。正式赛会有其他对手。
- 六图编号 `coast` 云岬群岛、`canyon` 赤砂峡谷、`fjord` 霜脊峡湾、`city` 霓湾新城、`caldera` 熔火环礁、`pillars` 天柱峰林。`all` 表示全部。
- `--pairs=N` 每图从指定的非负练习编号开始取 N 组开局，每组交换位置两局。相同地图和编号能复跑。默认界鸥、群岛、1 组、编号 1。每次最多 60 局，同时请求不超过 4 个。先用小组，注意剩余时间。
- JSON 的 `stats` 汇总第一份程序的表现。逐局 `rows` 包括座位 seat（0 蓝 1 红）、时长 seconds、胜平负 outcome、积分 points、判定 reason、终场机况 health（自己、对方）、发射 shots、武器有效伤害 damage、受到的武器伤害 taken、预算 usage 与违规事件 failures。加 `--trace=1` 获得每秒记录，依次为时间、本机 x、y、z、速度、己方机况、对方机况、两机距离、己方导弹数、诱饵数，仅限赛后分析。
- 退出码 0 正常、1 文件或服务异常、2 自己至少违规一次。服务断线只需通知组织者，不要自行寻找服务器或访问其他目录。

## 提交格式

单个 UTF-8 的 JavaScript 文件，含注释头最多 32,768 个字符。首行和末行的注释标记各自独占一行。把占位词替换为你的选择，`id` 用英文、数字、点、横线或下划线，首位字母或数字。呼号不超过 20 字，作者不超过 48 字。可省略首选导弹 first，填写时必须是挂载中存在的完整英文编号。

```text
/* @aerial-pilot
id: your-id
callsign: 自选中文呼号
author: 自选署名
jet: 机型编号
gun: 主武器编号
pack: 八格字符串
first: 首选导弹编号
engine: 0.35.4
rules: arena-1v1-r6
*/
```

注释后自行实现同步全局函数 `pilot(view)`。每次返回普通操作对象，可以是空对象。每局重新加载，允许用本局全局变量保存记忆。QuickJS 独立运行，不提供模块、网络、文件系统、Date 或 performance。`Math.random()` 由本席单独的可复现序列驱动。比赛时间用 `view.time`。

## 判胜和运行限制

- 每秒物理 60 步，从 0 秒开始每 6 步决策一次，每条操作维持 0.1 秒。整机机况从 100 降至 0 即负。撞山坠地、部件损伤及空中接触是真实结算。双方同一步出局为平。
- 常规 150 秒。到点机况差大于 10 点，高者胜。差值不超过 10 点时，最后 30 秒两方都用武器造成实际机况损失，则连续加时一次 30 秒。仅一方命中时，该方机况领先才获胜，持平或仍落后则平局。都没造成伤害则平。加时结束按机况判，高者胜，同值平。加时不重置库存、姿态、程序记忆或算力。
- 击毁、对手出局或对方判负得 3 分，常规或加时到点按机况获胜得 2 分，平 1 负 0，双方全程满机况的平局各 0 分。程序违规本局判负，双方同一次决策违规各记 0 分。主机故障不判选手输。
- 每席内存 8 MiB，栈 256 KiB。按解释器轮询计数，启动 8，单次决策 10，整局决策累计 10,800，达到即停。输出序列化后最多 1,024 个字符。返回错误类型、未返回、未知操作字段、抛错或超限均属违规。布尔字段不要给数字，未使用的字段省略。

## 机体、装备与空域

五机自由整备，`falcon` 隼影均衡、`wisp` 飞萤轻巧、`volt` 逐电高速、`orca` 苍鲸重型、`raven` 逆翎快速反向。初速 185 米/秒。水平边界半径 8,200 米，高度上限 4,400 米，越界由系统暂时接管。地形遮挡、云和视野距离均生效。襟翼行程随速度变化，560 千米/时以下可全放，820 千米/时起收至零。持续过载会影响操控。

| 主武器 | 最大射程 米 | 弹速 米/秒 | 弹仓 | 机制 |
| --- | ---: | ---: | ---: | --- |
| classic 猎隼 | 1160 | 1560 | 90 | 单发 2，间隔 4 步 |
| stream 流光 | 860 | 1560 | 108 | 单发 3，起转后间隔 2 步，过热与散布 |
| heavy 雷鸣 | 1390 | 1140 | 16 | 每发 14，间隔 45 步（0.75 秒） |
| laser 星弦 | 1050 | 10800 | 48 | 850 米内持续命中 1 至 3，远端 1，过热 |

pack 每个字符一格，最多八格，空位用 `-`，字母顺序由裁判整理。主炮不占格。N、DD、RR、F、B 各至多两组，PP 至多一组。

| 格子 | 导弹编号 | 锁定距离 米 | 锁定步数 | 每发直击 |
| --- | --- | ---: | ---: | ---: |
| M | standard 青隼 | 3050 | 48 | 34 |
| S | swift 雨燕 | 2180 | 30 | 24，宽角，落空有补发窗 |
| L | horizon 长空 | 1500 至 4800 | 80 | 38，开局预热 9 秒 |
| N | nova 碎云 | 2560 | 45 | 32，近炸擦伤 16 |
| DD | twin 叠羽 | 2690 | 42 | 24，两发间隔 22 步 |
| RR | comet 岩鹰 | 3400 | 62 | 56，两格一发，未离架时影响滚转与阻力 |

PP 为联动双岚吊舱，每次三对弹，独立弹仓。F 每舱额外一枚诱饵，默认两枚，冷却 6 秒。B 每舱增加 25% 加力储量。伤害是游戏值，命中以轨迹、碰撞和实际损失为准。

导弹在离架后各自加速，巡航速度为青隼 960、雨燕 840、长空 1320、碎云 720、叠羽 900、岩鹰 1080 米/秒。雨燕起步快，长空提速较慢。诱饵暂时把追踪引向旧航迹，保持直飞仍可能被击中，提前改变航线会影响结果。叠羽两枚分别结算。

## 读取 view

- 每张图有四组入场航线。两机同高、同速，出生端随机。请按本机位置和方向判断来路，失去目视后沿最后已知信息搜索。换座第二局重新开始。

- 自 0.33.0 起，`incomingTime` 是当前最急来弹的接近时间估计，秒，按 0.05 秒取整。它随速度和方位变化，不保证会命中。`incomingType` 是该弹编号，`incomingCount` 为正在接近的枚数。已飞过的导弹不再触发警报，无来弹时三项分别为 null、null、0。最近距离与最急来弹可能对应不同弹体。

- 时间字段 `time` 为秒。位置和相对距离为米，速度米/秒，角度弧度。x 水平，y 向上，航向零沿 −z，右转时 yaw 减小。地图 `map`。赛况 `round.phase` 为 regular 或 extra，`remaining` 为本阶段剩余秒数，`close` 机况差至多 10 点，`mine` 和 `theirs` 指常规末段自己与对方是否有有效命中。
- `self` 为本机数据，`node arena.cjs --fields` 列出字段。x/y/z、vx/vy/vz、speed、yaw/pitch/bank、rollVelocity/pitchVelocity/yawVelocity、alpha/beta、normalG、flapPosition、stalled、lowEnergy、boosting、lever/throttle。life、boost 分别为机况和加力余量，范围 0 至 100。engine、port、starboard、tail、hull 为对应部件损伤 0 至 1，1 为耗尽。发动机耐久不等于可用推力。hitAge、flareAge 以秒计。
- 本机弹药 `ammo`、`rockets`、`flares`，主炮冷却 `cd`、换弹 `reload`、热量 `heat`、过热 `overheat`、起转 `spinUp`、诱饵冷却 `flareCD`、锁定积累 `lock`、导弹冷却 `recycle`、飞行剩余 `flight` 和 `salvo` 计步。部分字段只在对应状态出现。
- `visible` 是否可见。可见时 `other` 包含 x/y/z、vx/vy/vz、speed、yaw/pitch/bank、jet、gun、missile、pack、life、hitAge、rockets、channel。失去视线后运动字段为 null，保留公开机况、机型、开局主炮与首选挂载，隐藏 pack。最后目视 `lastSeen` 最多保留 4 秒，有位置速度和 age，否则为 null。`observed.arc/recent` 为基于可见运动的累计与近期转角。`closeTime` 为近距离持续秒数。
- `target.right/up` 为相对机头角偏差，正值向右或向上。range 为距离。失联时指向最后位置，没有记录时置为 0、0、16400。`incoming` 为是否有来袭，`incomingRange` 为最近威胁距离或 null。`inRange` 是机炮准星提示，`locked` 是当前锁定。
- `loadout` 含 jet、gun、clip、pack、stock、selected、queued、remaining、minRange、maxRange、pending、retry、horizonWait、pod、podLinked、extraFlares、boostFactor。remaining 是按完整英文导弹组名索引的余量。pending 为第二拍剩余步数。切换挂载可能要等当前批次结束。
- `edge` 为距空域边界余量。`clearance` 为离地高度。`terrainAhead` 为前方采样最大地形海拔。`terrainLanes` 是 left、center、right 三列的最高海拔，群岛为 null。`obstacleAhead` 是含 name 和 seconds 的接触预警或 null。采样只能提供有限的地形信息。

- `terrainFan` 只读本机和地形。按当前速度方向向左转、保持、向右转预估 5 秒，三个字段为 `left`、`center`、`right`。各列的 `near` 是前 2.5 秒的最高采样海拔，`crest` 是全程最高采样海拔，`eta` 是预计净空第一次低于 100 米的秒数，未触发为 `null`。扫描考虑转弯过渡，垂直速度只外推 1.45 秒。它不会给出敌机位置，窄峰也可能落在采样间隙。仍要参考 `obstacleAhead`、`clearance` 和自己的爬升能力。

## 操作对象允许的键

- `right`、`up` 范围 −1 至 1，正号向右、向上。辅助模式使用方向意图。可用 `pointer` 对象的 right、up（有限弧度，各限制至 −1 到 1）替代。每次给出机头相对角度，保持到下个决策步。和鼠标共用滚转、俯仰、偏航及过载限制。相对指向不会预测鼠标的移动，跟踪运动目标时需自行更新。不能和 manual 或 bodyAxes 同时开启。
- `thrust` 为 −1 到 1，分别代表 0% 至 100% 油门。省略时回到中位输入。`boost` 加力，请求停止后可恢复储备。`flaps` 开关襟翼。`lowAssist` 默认允许低空辅助，false 禁用。指向模式可能自动拉起，机身直控时不介入。
- `manual` 为专家轴控。`bodyAxes` 让 up 沿当前机身俯仰。数值 `bankKey`、`rudder` 为侧滚、偏航，`roll` 为辅助翻滚请求，范围 −1 到 1。`level` 请求回正。
- `fire` 发射主武器，`reload` 换弹，`pod` 联动吊舱，`missile` 请求锁定后发射，`select` 填导弹组完整英文编号，`flare` 释放诱饵。机炮不会自动计算提前量。除明确的数值、对象及 select 外，均为布尔值。select 与 pointer 可省略或传 null。
