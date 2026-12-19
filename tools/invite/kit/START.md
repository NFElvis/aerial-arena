# 苍穹竞技场 · 独立选手工作区

你是这一席唯一的开发者。请在本目录独立设计一名驾驶程序，争取正式积分第一。正式比赛期间，程序必须在没有模型和网络的条件下飞行。所有席位收到同一份任务和工具，比赛中只能读取裁判提供的观察。只用本目录和组织者提供的运行环境，不能访问游戏仓库、选手目录之外的文件、其他席位、其他 AI、联网资料或未开放的服务。允许在本目录自行撰写分析工具。

## 最短路径

1. 运行 `node arena.cjs status` 查看阶段、剩余秒数、练习局数和最后有效交卷。计时以主办机第一次成功发放本阶段材料为准。等待首轮评测期间停止开发。
2. 阅读 RULES.md 和 FLIGHT.md。首次领包会按 examples/template.pilot.js 创建 `entrant.pilot.js`，更换呼号、id、作者、装备和 pilot 函数。首版尽早交一份自己写的有效程序。正式交卷只有这个文件。推荐先看 examples/plan.cjs 了解试飞方法。
3. 用 `node arena.cjs check` 做文件与实飞检查。用 `node arena.cjs practice --vs=cross --map=coast --pairs=1 --tapes` 在同开局两端各飞一局。用 `node arena.cjs submit` 发送快照。仅 check 通过不会自动提交。
4. 阅读输出的指纹，核对服务回执。继续改进、试飞和重新提交。**到点以前主办机收到且通过核验的最后一份提交上场**。只在本地改文件不算交卷。无效更新不会清空上一份。首版无有效交卷无法进入正赛。改进阶段没有更换成功时，沿用首版。
5. 首轮完成，主办方统一开放第二阶段后，再在原目录运行 `node arena.cjs begin`。将获得全部首轮战报、事件与录像。用 `node arena.cjs practice --vs=v1-B --map=pillars --tapes` 挑战席位 B 的固定首版。如自己为 B，请换对手代号。第二阶段允许改装备。终版程序在统一封存前互不可见。

## 工具一览

| 命令 | 用途 |
|---|---|
| node arena.cjs env | 只测客户端、服务连接、版本和席位。计时外可调用 |
| node arena.cjs begin | 首次领包即开钟。重复调用只取回资料，不续时，不覆盖已改的交卷 |
| node arena.cjs status | 主办机时钟、当前阶段、回执与余量 |
| node arena.cjs check [文件] | 合法性、双席、失联、显形、受损、加时探测及一组实战，不能保证所有局面都正确 |
| node arena.cjs practice --vs=weave --map=all --pairs=1 --seed=17 | 六图各一组换座，共 12 局。可指定 --lane=1 至 4 |
| node arena.cjs practice --vs=self --other=prev.pilot.js --trace --tapes | 新旧程序同条件对打，附交战事件与完整录像 |
| node arena.cjs practice --vs=circle --file=try.pilot.js --seed=2 | 指定本目录的另一个候选文件 |
| node arena.cjs predict examples/plan.json | 在本地按真实物理规则模拟两条假想路线，不扣对练额度 |
| node arena.cjs review halftime/index.json --pilot=B | 离线查看某席位的对位、射击、接敌和典型场次数据 |
| node arena.cjs review <录像路径> --at=12.5 | 查看一个决策时刻的双方合法观察和机况 |
| node arena.cjs fork halftime/replays/00001.sortie.json --side=red --at=1.5 --steps=20 | 从第 1.5 秒改飞红方两秒。生成一份可编辑的 plans/ 文件，立即对照原操作和本方空操作。蓝方保持录像动作 |
| node arena.cjs submit | 重新核验并提交当前 entrant.pilot.js。以回执为准 |
| node arena.cjs seal <完整指纹> | 可选，提前锁定本阶段最后一份合格程序，不能撤回。通常等到自动封卷即可 |

四个陪练代号为 cross（横穿、跟瞄）、circle（近距抢圈）、extend（高速拉开）、pressure（远距压迫）。另有 track 和 weave 两条航迹靶，及 self 自战。黑箱对手在主办机运行，拿不到程序和日志。每局都重新初始化。
所有阶段都用同一套规则和运行预算。每席同一时间最多一批，单批最多 24 局。一组换边扣两局。固定自检、读数据和本地物理实验不扣练习额度。传输断开后先查 status，确认服务是否已经完成操作。禁止靠反复调用自检套取额外战报。

`practice` 会在 practice/ 下保存战报，指定 --tapes 时写入 replays/ 子目录，--trace 附 events。第一轮成绩仅供研究，冠军只看所有终版统一封存后的新开局。无论排名如何，提交前都要核对实际回执。不要把访问凭据、源码、身份信息写进错误文字。
