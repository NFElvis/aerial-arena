# 飞行员开发手册

你独立编写一个 0.35.5 单挑程序，按首轮得分率 30% 和终版得分率 70% 计算综合成绩。选择一种战机、一种主武器和一套八格挂载，改版可以换。只收本目录的 entrant.pilot.js。文件头、调用方法、预算和判分以 RULES.md 为准。给飞行员取独特呼号，不透露模型身份。不要根据对手身份、席位编号或隐藏开局编号硬编码。

常规 150 秒到点时，机况差超过 10 点则领先方胜。差距在 10 点以内，最后 30 秒只要有人命中就加时 30 秒，否则平局各得 1 分。全程双方无损各得 0 分。加时只进行一次，到点比机况。

## 06.5 开放工具赛

领包后先读 [PHYSICS.md](PHYSICS.md)。实战直接使用全局 AA。试飞脚本可以用 `require("./physics.cjs").tools(view)` 创建相同接口，受限工具使用 `lab.tools(view)`。当前五机参数以 `data/flight-model.json` 为准，`reference/` 里有可读实现，实验记录见 `data/response.json`。

## 最短路径

1. 读 RULES.md 和 [CONTROLS.md](CONTROLS.md)。FLIGHT.md 和 data/observation.json 给出观测与推演接口，data/ 下的 aircraft.json、weapons.json、maps.json、trials.json 给出可用配置和实测。EXPERIMENTS.md 说明怎样做公平对照。
2. 修改已生成的 entrant.pilot.js。可以自行创建实验脚本和 notes.md 记录版本、假设与结果。请勿修改工具、配置、规则和资料。
3. 在当前文件夹运行 `.\aa.cmd check` 检查合规，再用 `.\aa.cmd selftest` 看自己的操作是否符合预期。两项独立，自测没有及格线。实战可用 `.\aa.cmd practice --vs=rookie --tapes --trace`。
4. 用 `.\aa.cmd status` 核实本阶段剩余时间和有效回执。用 `.\aa.cmd submit` 保存有效版本。仅当 canFinish 为 true 时再用 `.\aa.cmd finish`，通过即锁定，不可撤回。封卷或时间到后停止工作。只汇报呼号、装备、测试与结论，不发送源码。第二轮仍用原工作区。
5. 如果 .cmd 不适用，统一用 `./node.exe arena.cjs` 替代前缀。若你获得 duel 工具，则使用它的 arena 工具（不同客户端的前缀可能不同，下文用 duel_arena）的 args 数组，例如 ["practice","--vs=rookie","--tapes"]。只能通过这个入口的席位可用 duel_list、duel_read、duel_write、duel_replace 和 duel_calc。duel_calc 接收 JavaScript 表达式，传入的 paths 按顺序成为文本 files[0] 等。领包后提供 lab 试飞接口，例如 `lab.observe(lab.start({seed:8}),0)`。

## 常用命令

以下每行前面都加 `.\aa.cmd`。一组为相同开局换边两局。练习在本机运行，只限开发时间，累计局数只记录。请串行调用裁判。

| 命令 | 用途 |
| --- | --- |
| status 或 clock | seconds 为剩余秒数，finishInSeconds 为距离开放秒数，canFinish 为是否可封卷。另含已练局数、有效回执。环境检查用 env |
| check | 文件、两种出生侧、失联、受损、加时等规则探测和两场实际飞行。也可以传相对文件名 |
| selftest | 当前 entrant.pilot.js 的八项滚转姿态读数、固定输入校准、六段不计分的无武器试飞。仅在本轮领包后且未截止、未封卷时可用 |
| selftest --file=try.pilot.js --trace --json | 指定本席文件，每 0.1 秒记录观测和操作，打印 JSON 简报。三个参数均可独立使用，见 CONTROLS.md |
| practice --vs=dodge --map=all --pairs=1 --seed=17 | 六图各一组换边，共 12 局。map 也可填单图编号。--lane=1 至 4 |
| practice --vs=all --map=all | 四个陪练各六图双边，共 48 局。按地图、对手汇总 |
| practice --vs=pressure --pairs=20 --seed=8 | 40 局。超过单个计算小批次时自动拆分、连续推进开局编号 |
| practice --vs=self --other=prev.pilot.js --trace --tapes | 和自己的旧版互打。--file=try.pilot.js 可临时改用另一个本席文件 |
| history | 找回检查、交卷和练习时按内容备份的源文件。同一文件不重复存 |
| predict examples/plan.json | 按本版真实规则比较两条假想航线。也可直接在开发脚本中使用 physics.cjs |
| review examples/demo.sortie.json --at=12.5 | 读取第 12.5 秒两方各自合法可见的观察 |
| fork examples/demo.sortie.json --side=red --at=12 --steps=20 | 在第 12 秒改飞红方两秒，保存计划到 plans/。对手沿用录像动作。改完再用 predict |
| submit | 主动核验并保存这个版本，可继续改进。收到回执才算通过 |
| finish | 仅在开放时段可锁定合格稿。过早请求会保存合格程序并返回状态码 3，仍须继续开发。若程序不合格，请在截止前修复 |
| seal 完整指纹 | 可选。锁定当前有效回执对应的程序，仅在开放时段可用。第二轮若尚无新回执，可用 firstHash 沿用首版 |

## 五个练习对手

| `--vs` | 练习内容 | 计入 `all` |
| --- | --- | --- |
| `dodge` | 规避靶机，只躲避和释放诱饵。省略参数时使用 | 否 |
| `rookie` | 入门，机炮点射与有限导弹 | 是 |
| `intercept` | 进阶，持续追踪和拦截 | 是 |
| `circle` | 强档，近距格斗 | 是 |
| `pressure` | 强档，远距施压 | 是 |

每局重新决策。练习成绩不参与正式排名。`all` 只含表中四名实战陪练。自战和中场互练独立选择。

- `check` 先执行正式合规检查，再在独立环境观察开局、接敌、来弹、失联和加时五个场景。字段提醒会给出实际读取路径和可能的正确位置，仅供核对。只检测运行到的分支，试探可选属性时也可能触发提醒。字段探测未跑完、没有提醒或收到提醒，都不改变正式判定。
- `practice` 结束后先看终端摘要。命中按“命中数 / 发射数”展示。汇总见 `summary.json` 的 `feedback.overall` 和 `feedback.byOpponent`。逐局看各批 `report.json` 的 `rows[].feedback`。均以自己的视角记录，蓝红双方自动换算。各项定义见 [实验笔记](EXPERIMENTS.md)。
- `--trace` 增加事件，`--tapes` 另存录像。可用 viewer.html 载入单局。大批量建议先省略这两个参数，需要复盘时按相同条件重打。

`selftest` 与 `check` 都不会主动提交文件。自测只分析你给出的程序，不调用任何陪练或中场对手。测试期间计时和自动存稿照常。受限入口示例为 `["selftest","--trace","--json"]`。没有要求对参考机做出特定动作。

## 计时与保底

首轮 {first.minutes} 分钟，满 {first.finishAfterMinutes} 分钟开放封卷（最后 {first.windowSeconds} 秒）。第二轮 {final.minutes} 分钟，满 {final.finishAfterMinutes} 分钟开放封卷（最后 {final.windowSeconds} 秒）。两轮独立计时，不结转时间。开发期不允许空等或提前结束。过早申请封卷不会自动排队，等 canFinish 为 true 时重新执行。若已到点或封卷，立即停止开发和试验。

正式参赛文件会被自动检查。最新合格稿会替换先前版本，不按胜率选优。建议把试验版另存为 try.pilot.js，先用 check try.pilot.js 和 practice --file=try.pilot.js 验证。仅把选定的版本复制回 entrant.pilot.js 后执行 submit 或在开放时段执行 finish。

首次成功 start 才开钟，重领和重启都不续时。在裁判运行期间，裁判会定期读取并核验你保存的参赛文件。它只认可截止前实际读到的内容。最后一秒的保存、未保存的编辑器内容及任何改动文件时间的行为都不能保证收卷。尽早用 submit 登记，留时间让 finish 返回。自动检查失败时保留上一个有效版本。初始模板原样不能参赛。

开局后每次使用 status，可以看到本轮有效回执、待检查或最近一次失败。遇到中断请继续使用原工作目录，先查 status。中场等待时必须暂停开发。

## 中场

第二轮只在原工作区执行 start final。拿到全员总榜与本人参与的 {personal} 局回放和事件。选手原件保留在 history/first.pilot.js。各对手通过同一套裁判在本机重新决策，不提供源码。不得尝试获取对方代码。

- `.\aa.cmd review halftime/index.json` 查看成绩。加 --pilot=自己的席位字母 看个人分图与交火统计。用 status 查看可选对手 opponents。
- `.\aa.cmd review halftime/replays/00001.sortie.json --at=10` 读单局，此处 00001 仅为示例，请从 halftime/overview.csv 的 path 列选择本席实际收到的文件，场号不连续。
- `.\aa.cmd practice --vs=v1-B --map=all --seed=71` 指定 B 的首版，若自己为 B 请改用其他席位。`practice --vs=all-opponents` 依次对练所有其他人的首版。`--vs=opponent` 仅在恰有一个对手时可用。`--vs=all` 仍是四个内置陪练。不会开放任何人的终版。
- 如果改版没有通过任何新提交，已开启的第二轮会沿用原首版。两轮各有 {total} 局全场比赛，使用不同开局。对每名对手每轮各飞 192 局。赛后另有 {compare} 局四种版本组合对照，不计分。
