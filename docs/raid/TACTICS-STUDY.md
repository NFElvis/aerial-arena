# R15B 之后 · 双机战术研究

2027-01-02，起点 699d916。用户希望选手能主动利用山体伏击、一机牵引一机攻击、脱离再接敌，减少开局互射和长时间平面盘旋。本轮限本机研究，用离线实验和真实交卷检验。保持现行游戏、R15B 比赛档案、朋友使用的 Opus 包和未见对手的身份独立。

1. 复查实际主榜和陪测阵容的开局暴露、首次发射、遮蔽、射击角度、长盘旋、末段空转及减员。用真实录像或同配置重演核验，不把全场命中当作有意配合。
2. 从游戏公开观察实现可归因的对照驾驶程序。原版与仅改进场、脱离再进攻、诱敌接应等变体做六图换边及新开局验证，记录失利和副作用。按双方都能选、不会泄露对手意图的原则试验地形进场。避免单纯堆属性、强制限射、战术加分。
3. 对照原版和候选改法，区分开发集与未参与调参的复核集。重点看胜率、攻防转换、伏击与掩护是否真的出现、近距盘旋与末段沉默、触地与时间成本。保留可视对照片段，提出可否进入后续版本及选手训练包的建议。

## 复核前固定试验方案

旧四席的实际 72 局与 861752 起的 72 局做原版、山侧起点、按方向平滑调锁和两项合用对照。774011 起为探索驾驶试验，861752 的不同对手配对为二次调整。下一组使用独立的 943870 起六图隐藏开局，按 Flash 对 Sol、独飞对 Flash、越岭追射对吊舱、Astra 对 Sol 分别换边。仅改前者。保留未改动、领机侧切引敌、落后时择机脱圈、两者加前后梯次、僚机走山侧边线五种选择。用原版和组合实验各跑 240 局。不因碰壁删除结果。另以 865210 开局控制同一飞控与挂载换五种飞机，分别对 Sol、均衡独飞、吊舱与越岭追射，各 48 局，并只去除接收电文或屏蔽队友状态各 48 局。

后续记录。武器和跟瞄对照用 973150。前两轮结果不一致后，在 1153100 和 1153106 开始的两组新开局复核原样、主动引敌、僚机分线。另用 1231401 验证小幅跟瞄补偿能否跨程序迁移。最后在 1373271 和 1373277 起的两组新开局做独立的接应试验，比较原样、主动引敌及看见接应信号后短暂拖带。该试验单列，不替换前面结果。更多对手按未来正式测试另行安排。

## 本机复核

[制作人复盘](TACTICS-RESULTS.md) · [汇总](../reports/tactics-study.json)。本研究引用本机封卷和首轮比赛回放，仓库内没有四席源码、赛区文件或可用于后续比赛的私有开局清单。下列命令复算已结束的 R15B 试赛，不运行模型。仅在 699d916 的游戏基线加本研究工具、独立干净的工作树内执行，Node.js 24。实验输出留在 .cache/study，批处理拒绝覆盖同名数据。若只是查看结果，打开交付目录的双屏页即可。

```powershell
$r = 'D:/AI-Projects/Codex work/苍穹竞技场-R15B-双机邀请测试-开放开发-20270102'
$o = '.cache/study/report'
npm.cmd ci --prefer-offline --no-audit --no-fund
node tools/raid/kit.mjs --r15b
New-Item -ItemType Directory -Force .cache/study
node tools/tactics/archive.mjs "$r"
node tools/tactics/archive.mjs "$r" late
node tools/tactics/routes.mjs
node tools/tactics/build.mjs
node tools/tactics/run.mjs "root=$r" out=layout1 modes=base,bend seed=cup workers=16
node tools/tactics/run.mjs "root=$r" out=layout2 modes=angle,cedar seed=cup workers=14
node tools/tactics/run.mjs "root=$r" out=layoutHold modes=base,bend,angle,cedar seed=861752 workers=14
node tools/tactics/run.mjs "root=$r" out=moves1 pairs=EF,DE,CG,EC modes=base bots=stock,mask,wide,bait,reset,lift,arc seed=774011 workers=15
node tools/tactics/run.mjs "root=$r" out=moves2 pairs=EE,DD,CC,DB modes=base bots=stock,pocket,pocket+shade,link,chase,reverse,link+chase seed=774011 workers=15
node tools/tactics/run.mjs "root=$r" out=tacticMix pairs=DB,ED,GF,CB modes=base,angle bots=stock,pocket+cut,lead,hook,reset,trail+lead seed=861752 workers=13
node tools/tactics/run.mjs "root=$r" out=held pairs=DB,ED,GF,CB modes=base,cedar bots=stock,lead,recover,trail+lead+recover,pocket+cut seed=943870 workers=14
node tools/tactics/run.mjs "root=$r" out=air pairs=CB,CE,CF,CG bots=stock,jet-falcon,jet-wisp,jet-volt,jet-orca,silent,alone seed=865210 workers=14
node tools/tactics/run.mjs "root=$r" out=fire pairs=CB,CE,CF,CG bots=stock,silent,alone,nopred,nopod,short seed=973150 workers=14
node tools/tactics/run.mjs "root=$r" out=confirm pairs=DB,ED,GF,CB modes=base,cedar bots=stock,lead,pocket+cut seed=1153100 blocks=2 workers=14
node tools/tactics/run.mjs "root=$r" out=aim pairs=AB,AD,AE,AF,DA,DE,ED bots=stock,follow seed=1231401 workers=14
node tools/tactics/run.mjs "root=$r" out=relay pairs=DB,ED,GF,CB modes=base,cedar bots=stock,lead,relay seed=1373271 blocks=2 workers=15
node tools/tactics/run.mjs "root=$r" out=finishCup modes=base bots=finish vs=finish seed=cup workers=14
node tools/tactics/run.mjs "root=$r" out=finishHold modes=base bots=finish vs=finish seed=861752 workers=14
node tools/tactics/pack.mjs "$o"
node tools/tactics/deck.mjs pick
node tools/tactics/run.mjs "root=$r" out=films3 pick=.cache/study/reels.json workers=8
node tools/tactics/deck.mjs "$o"
```

最后在装有 Playwright 的本机跑 `node tools/tactics/check.mjs "$o"`。如需指定位置，环境变量 PLAYWRIGHT 指向已有模块，CHROME 指向浏览器可执行文件。自动化无窗口、静音、断网，检查全部片段、拖动、切组、窄屏。若机器空闲核心数不同，可调整 workers，它只影响模拟并发数。查看单批可用 `node tools/tactics/compare.mjs fire`。

## 读数据

- 批次内按地图、开局、红蓝和对手配对。A 至 D 分别为 Neon、Sol、Astra、Flash。E 为均衡独飞，F 为流光吊舱对冲，G 为越岭追射。DB 表示改 D 与 B 比，换边后统计对象仍是 D。自对照 EE、DD、CC 双方动作过于相似，容易相撞，留档但不据此定平衡。aim 组 AD 和 DA、DE 和 ED 的原样对照有复用。
- base 为现行，bend 改山侧进场，angle 改迎头锁定，cedar 两者合用。stock 为原驾驶。pocket 单独调整僚机出生点，cut 配合转入，shade 压低进场，mask 尝试借坡，wide 横向拉开，trail 取前后梯次。lead 主动侧切引敌，bait、link 不同时机求援，relay 先确认接应。reset、lift、arc 是固定脱离，chase、reverse、hook、recover 分别有不同转向和触发条件，见 moves.js。
- jet 只换飞机。silent 屏蔽收到的队友 radio，alone 另遮队友和共享信息。nopred 取消 Astra 的补偿参数，nopod 去吊舱空挂，short 把长空换成雨燕并更换首选弹种，follow 尝试固定的角速度补偿。辅助逻辑运行在原驾驶沙箱内，信息来自本机观察。实验出生点使用公开地形在开局前生成。
- 从主榜录像查出长盘旋主要发生在二打一后，追加 finishCup、finishHold。两边都启用同一改变，只有取得人数优势的二号机可触发，Sol 的代码加上试验逻辑会超长，研究时仅对超长组合用 esbuild 去除多余空白和注释，不放宽裁判长度。先核对首个减员及未触发局是否原样。逐局表此两批以配对字母第一位为记分方，实际触发方在末列。汇总单列于 finish，未混进单边试验表。
- 逐局表的时长字段以秒为单位，空白表示没有事件。双方总伤害只统计对敌有效伤害。蓝1等四列为终场剩余机况。确认可接应、接应后拖带只识别 relay 专有电台标签。分组表中侧击、命中追兵、反击和得分均只看改动方，长盘旋、末段、坠毁等看全场。汇总 JSON 中 own 为改动方，其他事件字段通常是任一方。时间上限试算不把未到时已结束的局计入未完局。
