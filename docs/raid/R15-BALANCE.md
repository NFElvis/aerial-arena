# R15 空战兵棋 · 制作人平衡评估

## 结论与版本边界

本轮优先观察飞萤持续低速转弯配合近战火力的收益。标杆程序下苍鲸较强，换成疾矢后局势反转。找到了克制特定组合的打法，没有找到在各机型、对手、人数和战区均稳定获胜的通吃方案。其他机型能否稳定反制飞萤仍是第二届规则冻结前的主要风险。

R15 采用以下两处普通战调整，不改变机体气动、血量、武器单发伤害、既有装填和诱饵机制。R14 及以前继续按原版判定。新余烬仍是同一游戏入口和接口，录像标记 AA-R15，战斗参数延用 R14。

- 雷鸣的相对炮口速度从 1140 提到 1290 米/秒。继承飞机速度，保留单发 16 点和原射速。瞄准预测、内置标杆和程序读到的 `v.muzzleSpeed` 一起调整。缩小标杆开火容差的另一方案在 72 场有挂载对照里从 35 胜掉到 31 胜，未采用。
- 长空导引开始及全效时刻从第 40、72 步提前到 33、65 步，转向系数 0.0039 调到 0.0045，提前量系数 0.575 调到 0.65。其发动机、迎头修正折减、诱饵和单发伤害保留。单挑原先每枚有效伤害低，增加中段修正后仍能靠规避或诱饵躲开。未为任何导弹加保底命中。

## 样本与读法

所有普通战用真实 60 Hz 模拟，时限 240 秒，红蓝交换相同开局。六图轮转，单挑调试 150000–150011 与留出 159000–159011，双机 150000–150005。不同试验复用同一批种子以供比较，不能把局数解释为独立样本数。分支 AA-R14 和 AA-R15 各有 1752 场标杆对照，分为单挑 1200、双机 300、额外专项 252。另有 672 场 R15 独立程序排程，其中有同构程序互试与反向重复。之前的 714 场 R14 程序研究见 [疾矢实测](R15-PILOT.md)。这些数字不包括重复验收、废弃试验和生成录像。无人类比赛样本。

计分为胜 1、平 0.5、负 0。机型组用猎隼、MMMMSSLB，逐对比赛。主炮组用隼影、MMMMSSLB，逐对比赛。下表是同组双方得分率，单挑合并调试与留出。一次战局只计一场，但参加的两方都会进入对应武器或机型的分母。

| 机型 | R14 单挑 | R15 单挑 | R15 双机 | 六秒直线末速 | 六秒转向角 / 末速 |
|---|---:|---:|---:|---:|---:|
| 隼影 | 50.0% | 53.6% | 58.3% | 246.9 | 138.3° / 191.5 |
| 飞萤 | 44.3% | 46.4% | 43.8% | 236.4 | 135.3° / 193.2 |
| 逐电 | 45.8% | 47.4% | 47.9% | 255.4 | 132.8° / 191.4 |
| 苍鲸 | 68.8% | 63.5% | 60.4% | 238.4 | 117.2° / 207.2 |
| 逆翎 | 41.1% | 39.1% | 39.6% | 243.4 | 155.6° / 175.0 |

每款飞机每版单挑 192 局、双机 48 局。飞行样本另用统一初速 200 米/秒、高度 2100 米、全加力和相同横向输入，收起襟翼。速度单位米/秒。角度按实际水平速度方向积分，不能直接当作该机极限转率。苍鲸转过的角度小但保速好，逆翎用更多空速换瞬时转向。逐电携星弦和 PPDDSSFF 的额外单挑是 32 胜 16 负，换回均衡装名次明显不同。单看标杆的战果会低估飞萤，也会低估针对交会点编程的逆翎。

| 主炮 | R14 单挑 | R15 单挑 | R15 双机 | R15 只有主炮 |
|---|---:|---:|---:|---:|
| 猎隼 | 52.8% | 50.0% | 52.8% | 69.4% |
| 雷鸣 | 45.1% | 52.1% | 41.7% | 25.0% |
| 流光 | 42.4% | 41.7% | 44.4% | 61.1% |
| 星弦 | 59.7% | 56.3% | 61.1% | 44.4% |

每门主炮每版单挑 144 局、双机 36 局、空挂点 36 局。雷鸣只带主炮仍偏弱，均衡挂载下调试组 28/72 胜变为 35/72，留出组 37/72 变为 40/72，双机两版都是 15/36。两版同时改过长空，不能把混合挂载胜场变化全归功于炮口速度。流光近身持续交火有优势，星弦混装时容易先手，尚无证据表明其中一门能在所有场景中取胜。

## 挂载和战术

- 隼影、猎隼，保留 MMMMSL 六格，对照方另外装两枚青隼。试验方将这两格分别换成雨燕、长空、碎云、叠羽、岩鹰、双岚、诱饵舱、加力舱或空挂点。每项 R15 单挑 48 局，按顺序得 27、25、25、28、25、23、30、28、30 分。轻载和额外诱饵值得注意。标杆会根据时机选弹，并不保证把每一枚打出去。相应结果是整套挂载的得分，不能解读为单发命中率。双联弹分枚记录。
- 1200 场单挑中，长空从 1740 枚合计 1051 点到 1738 枚合计 3258 点，双机从每枚 2.02 到 5.33 点。远射逐电配雷鸣和 LLLLLLBB，对侧切飞萤近战装和追射逆翎近战装，单挑与双机总计 1 胜 47 负。换装、驾驶风格和敌方脱离都会影响火力贡献，不能将其等同于任意远射策略。
- 疾矢 950150–950155，均为猎隼、PPDDSSFF、首选叠羽，侧切飞萤对追射逆翎单挑 9 胜 3 负，双机 7 胜 4 负 1 平。侧切飞萤改为均衡挂载，对同机同打法近战装在双机中 10 胜 2 负。另组 958150–958155 双机 9 胜 3 负，三机 7 胜 5 负。不能把双岚与叠羽一起出现的优势全算作某一件武器的优势。
- 反制组 970020–970025，同为猎隼、均衡装、侧切，飞萤对另四种机型的单挑共 45 胜 3 负。换打法而保持飞萤均衡装，追射对侧切单挑 10 胜 1 负 1 平，双机 5 胜 7 负。侧切飞萤把猎隼换星弦，对原配单挑 9 胜 3 负、双机 7 胜 5 负。再用 981250–981255 挑六种外机型组合挑战侧切飞萤，双机最好的追射逆翎星弦 MMMMSSFF 是 6 胜 6 负，单挑仍 3 胜 9 负。当前最明确的反制来自飞萤自身。没有确认其他机型已有稳定解法。
- 上述六个开局每图仅一组，且疾矢是一个策略家族。R16 前优先加测第三方程序、低速转弯与回能、击中截面、追击中脱离的代价、超时率和对称局平局。候选双机主项沿用六图各换边与 240 秒。正式赛制、冻结及开赛待确认。暂不以飞萤限选、硬性射程或任意削减生命值解决问题。

## 复核和数据

[离线摘要](../reports/r15-balance.json) 保存每场标杆战的版本、人数、组别、阵营、开局、对手、首次命中、伤害、胜负和时长，另存飞行样本与独立驾驶程序各组汇总。数组顺序见 `tools/raid/r15-report.mjs`。用以下命令生成可筛选页面，无需重跑对局。

```powershell
node tools/raid/r15-report.mjs docs/reports/r15-balance.json dist/raid-report-r15
```

重新模拟时使用空的实验目录。下列命令以仓库内的 `.cache/lead15/` 为例，复跑前可另取目录，避免覆盖先前结果。`r15-study.mjs` 的参数依次是试验组、首个种子、每图组数、单边人数、版本、线程数、输出。每图每个配对各跑红蓝两局。

```powershell
node tools/raid/r15-study.mjs survey 150000 2 1 R14 6 .cache/lead15/survey.json
node tools/raid/r15-study.mjs survey 150000 2 1 R15 6 .cache/lead15/a1.json
node tools/raid/r15-study.mjs survey 159000 2 1 R14 6 .cache/lead15/hold0.json
node tools/raid/r15-study.mjs survey 159000 2 1 R15 6 .cache/lead15/hold15.json
node tools/raid/r15-study.mjs survey 150000 1 2 R14 6 .cache/lead15/formation.json
node tools/raid/r15-study.mjs survey 150000 1 2 R15 6 .cache/lead15/pairs15.json
node tools/raid/r15-study.mjs bare,mix,battery 150030 1 1 R14 6 .cache/lead15/other0.json
node tools/raid/r15-study.mjs bare,mix,battery 150030 1 1 R15 6 .cache/lead15/a2.json
node tools/raid/r15-flight.mjs .cache/lead15/probe.json
node tools/raid/r15-pilot-lab.mjs --rules R15 --a 'brace@wisp:classic:PPDDSSFF:twin,brace@wasp,press@twin,long@range' --b 'brace@wisp:classic:PPDDSSFF:twin,press@twin' --size 11,22 --seed 950150 --count 6 --workers 4 --out .cache/lead15/refreeze.json
node tools/raid/r15-pilot-lab.mjs --rules R15 --a 'brace@wasp,press@twin' --b 'brace@wisp:classic:PPDDSSFF:twin,wing@whale' --size 22,33 --seed 958150 --count 6 --workers 4 --out .cache/lead15/teams15.json
node tools/raid/r15-pilot-lab.mjs --rules R15 --a 'brace@stock,brace@whale,brace@crow,brace@volt:classic:MMMMSSLB,press@wasp,brace@wisp:laser:MMMMSSLB,brace@wisp:heavy:MMMMSSLB,brace@wisp:stream:MMMMSSLB,brace@wisp:classic:MMSSLLBB,brace@wisp:classic:MMMMSSFF' --b brace@wasp --size 11,22 --seed 970020 --count 6 --workers 3 --out .cache/lead15/counter.json
node tools/raid/r15-pilot-lab.mjs --rules R15 --a 'press@raven:laser:MMMMSSFF,brace@raven:laser:PPDDSSFF:twin,press@volt:laser:PPDDSSFF:twin,brace@falcon:laser:PPDDSSFF:twin,curve@orca:laser:PPDDSSFF:twin,press@raven:classic:MMMMSSFF' --b brace@wasp --size 11,22 --seed 981250 --count 6 --workers 4 --out .cache/lead15/rivals.json
node tools/raid/r15-report.mjs
```

两项调整的独立影响仍有待核对。两件武器的更改在混合配装里共同生效。未逐个换掉所有组件，交战窗口和先手差异只用于诊断。空挂点、近战和叠羽对照不能替代所有八格排列的穷举。下轮先收集真人触发、额外独立程序和相同场景的空战轨迹，再决定要不要对某类空域加新试验。
