# 双机邀请测试 · 主办与节目交接

2027-01-02　R15B 赛前材料已准备。**等待用户明确确认开赛。** 没有调用选手、启动计时或产生真实赛果。本次用于观察自由选择下大家愿意怎么打。未冻结第二届规则，也没有上传授权。工作起点 c9e3542。[准备计划](TRIAL15B-PLAN.md) · [选手任务](../../tools/trial15b/PROMPT.md) · [规则](../../tools/trial15b/RULES.md) · [飞行资料](../../tools/trial15b/public/FLIGHT.md)

## 本机位置

- 主办程序保留在 `D:\AI-Projects\Codex work\aerial-arena-trial`，分支 feat/trial15b。各席工具配置引用该工作树内的绝对路径，赛前和赛中保留此目录。主开发树只集成源码和交接。
- 赛区 `D:\AI-Projects\Codex work\苍穹竞技场-R15B-双机邀请测试-20270102`。原位使用，勿移动、覆盖、重建、提交或公开。主办端含私有开局、源码和会话索引。两份以「离线演示」开头的网页取材于独立的脚本演练，与实赛资料分开。
- 规则 AA-R15B，独立练习包内核 SHA-256 文件指纹 `d421d039a24ec2bda4ac00deb2a4ccb4939189106b71a9ce9cc373f69a785c4d`。检查每席首发五个文件、训练与裁判、主办调度和配置。开局号在 host 内，lineup.json 记有开局指纹。原版游戏、首届环境与成品未改。

| 批次 | 席位 | 客户端 | 渠道与精确模型 |
|---|---|---|---|
| 1 | A | OpenCode | google-vertex/gemini-4-neon |
| 1 | B | OpenCode | openai/gpt-6.2-sol |
| 2 | C | OpenCode | openai/gpt-6.3-astra |
| 2 | D | DSH | deepseek-account/deepseek-flash |

错开两个 OpenAI 席位。每席 3600 秒，工具和练习耗时计入，最后 300 秒可主动交卷。预计编程约两小时，另加预检、模拟与核查。每席同一时间预算，未额外购买额度。Windows 进程组每席 CPU 上限 35%。四席同题，分别从 neutral 的同一份文件起步。工具只提供本席列文件、读、写、替换和 arena 操作。OpenCode 限制专用选手权限，DSH 关闭本地命令、通用读写、联网和子代理。驾驶脚本只进入练习包隔离环境。提供调用边界，未建立四台独立虚拟机。

## 调度

从专用工作树运行下列只读检查。

```powershell
Set-Location -LiteralPath 'D:\AI-Projects\Codex work\aerial-arena-trial'
$desk = 'D:\AI-Projects\Codex work\苍穹竞技场-R15B-双机邀请测试-20270102'
node tools/trial15b/prepare.mjs verify $desk
node tools/trial15b/control.mjs status $desk
```

只有用户明确发令后，主会话才执行 `node tools/trial15b/control.mjs run $desk --confirmed`。会复查本机渠道和工具，按两批开发，四席均收卷后自动运行裁判。运行中可用 status 查时钟，用 timeline 重建页面。调度也会约每分钟和每批结束时刷新文件。已打开的本地网页需要刷新才显示新记录。

- 选手提前回复时接回原会话。登录、额度、线路、会话或工具异常时保留现场，核实问题后原命令续办。暂停到恢复的间隔按心跳补回，发现故障前的运行耗时仍计入。不要切模型、私自延时、修改选手程序或提供战术建议。因故停止的席位见 issue，同批另一席可继续。发现计时争议先留存记录。
- 提交会做六图、红蓝双向、每局两秒的接口检查。失败保留上次有效卷。截止取最后有效提交，缺卷停下核查。校验通过仍可能在完整对局报错。工具测试结果、文件写入和对话回答均不会替代交卷。
- 四席两两对阵共 72 场，另与 E 均衡独飞、F 流光吊舱对冲、G 前后梯次越岭追射各打 12 场，合计 144 场。陪测互打 36 场。每对六图各一个开局换边，合计 252 场，每局上限 150 秒。只有 72 场进入四席主榜。胜 1 平 0.5 负 0，驾驶程序异常判负，同时异常双方零分，主机超时同局重试一次。断点续算检查赛程和文件指纹。
- 赛后看 results/results.md 与 results/results.json，正常对局录像在 results/games，程序异常局保留判罚。观察迎头首伤、持续近距盘旋、交叉火力、掩护追兵、俯冲、撞地及先减员逆转。指标用于筛片，几何关系不足以证明有意配合。一张图仅一个正式开局，双方换边相关，勿据此宣称某机体或模型普遍更强。

## 视频怎么取材

参考仓库把每位选手的交卷、自己写的作品说明和收卷凭据放在一起，单列叫回与中断条件。[选手目录](https://github.com/chen-006/meow-ai-arena/blob/main/boomerang/bots/README.md) · [赛况说明](https://github.com/chen-006/meow-ai-arena/blob/main/boomerang/CONDITIONS.md)

他们还把每位选手的分析逐项核对，赛后有独立的单变量实验，保留实验材料并与正式成绩分开。[分析方法](https://github.com/chen-006/meow-ai-arena/blob/main/boomerang/analysis/README.md) · [实验方法](https://github.com/chen-006/meow-ai-arena/blob/main/boomerang/analysis/experiments/README.md) · [资料范围](https://github.com/chen-006/meow-ai-arena/blob/main/boomerang/MANIFEST.md)

本场的节目组用法如下。

1. 从《开发复盘.html》筛选手记、报错和改稿。四条时钟按各席实际开发进度排列，跨批次同一时间表示开发时长相同。每席建议 4–8 条短手记，另写 notes.md 介绍实装、最有效的改动、错判、失败与局限。写作不计分，某席可能没有完整自述。没有当时的原话就标注为赛后分析。
2. 从《剪辑索引.md》跳到封卷和该版作品说明。用《开发事件.csv》查时间、耗时、失败、练习分数、文件与快照位置。每席 control 内 events 为独立事件，events.jsonl 为合并索引，blobs 保存前后文本、完成的练习和主动请求的轨迹，versions 为可取到的方案版本，history、submissions 为有效交卷快照，sealed.json 为终版。选手随时可以改写自己的练习文件，主办副本独立保存。
3. 找到有分歧的说法，先核对当时的代码、实际配装和完整测例，再看比赛录像。口播可区分「实测支持」「只在部分场景出现」「与记录冲突」「证据不足」。常见误判包括换测试对手后误当成自身变强，只测先手或短局，代码写了却没被本图配置引用。不要为节目安排假失败。
4. 出榜后，从同席两份成功交卷中各取唯一的版本号前缀，在原工作树执行 `node tools/trial15b/compare.mjs $desk A 早版前缀 晚版前缀 E`。末尾可加首张图的开局编号。换 E、F、G 可分别测不同对手。在 analysis 的独立子目录查看 report.md、report.json、24 份复算过的 .raid.json 和《双屏复飞.html》。每组用同图、同开局、同阵营、同陪测对齐两条航迹，支持首次命中、首次减员和终局定位。需要空战实拍视角时将对应录像导入 R15B 试玩版。独立复飞不影响任何正式成绩。若两版变更多项，只能说整版表现有差别。要归因到某一行，应另做仅改这一处的对照并标为节目实验。
5. 只留比赛工具可观测的操作、被允许的公开回复片段、手记、作品说明与客户端实际报告的用量。客户端内部推理、原始响应、环境、凭据和错误流不进入节目采集。缺少用量时不估算调用费。活动中被中止的操作可能缺少结束记录。工作页含参赛源码，资料制作使用前应核对出处与敏感内容，不整体发布。

## 离线验收

通过 R15B 练习包测试和 `node --test --test-concurrency=2 tests/trial15b/*.test.mjs` 的 8 项检查，含 150 秒上限双向假人局、异常归属、恢复、全赛程一秒短局、伪造输入和 24 局对照录像。用 `node tools/trial15b/rehearse.mjs` 在 .cache 独立假人目录走完两批并发、原席接回、拒绝越界、保留上次交卷、封卷和重复调度。模拟客户端不消耗参赛模型额度。

`node tests/trial15b/view.mjs $desk` 需提供 PLAYWRIGHT 和 CHROME 的本机路径，静音无窗口验证等待页、演示筛选、逐局明细、异常、源码对照、12 组双屏复飞和窄屏。演示中的油门 0.85 → 0.9 只为验证工作流，不能推导正式选手或平衡结论。

本机预检仅核对 OpenCode 模型目录、权限和工具连接，以及 DSH 离线配置和进程限制。未用任何参赛模型在线试呼，真实账户状态、额度、在线返回、工具调用与一小时长跑尚待发令后验证。
