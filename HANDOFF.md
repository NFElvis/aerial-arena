# 苍穹竞技场 · 开发交接

**2026-12-21 · 冻结 0.35.5 · 选手包 06.5 · 裁判 arena-1v1-r7 · 自动调度台 0.2.0**　[计分规则](docs/COMPETITION.md) · [主办手册](tools/duet/README.md) · [调度手册](tools/director/README.md) · [验证记录](docs/PLAYTESTS.md)

- **近分判定**　常规 150 秒结束先看出局，再看机况差。差距超过 10 点时领先者胜。否则只看最后 30 秒，有人有效命中就加时 30 秒，无人命中就平局各 1 分。双方全程无损各 0 分。加时最多一次，打满比机况。双违规依然各判负。单方和双方命中共用 [lateHit](src/contestRules.ts)。
- **冻结范围**　[版本与指纹](tools/invite/version.mjs)对应标签 `v0.35.5`。飞行与武器参数、程序预算、两轮权重 30/70、限时 60/40 分钟、最早封卷 50/30 分钟均保持。06.4 旧赛使用[原代码](https://github.com/NFElvis/aerial-arena/tree/6c16ed1)。旧包不能直接换裁判或混交录像。
- **开赛边界**　生成独立十席目录只做签发与验档，调度台 init 只建空表。真实验机、发令和恢复都要单独授权。不要在真实席位试运行。新工作区只用 `tests/duet/inspect.mjs` 离线核对。根据主办台「公平约定.txt」统一赛前条件，赛后按同一开局和对手版本看同步复盘。
- **发布范围**　公开仓库只放通用代码、测试和文档。经主办人授权的交卷、选手程序和赛后报告可单独归入主办人的私有档案。签发密钥、账号登录状态、工作区和本机音频不随仓库同步。

## 2026-12-22 · 并行主办台、物理推演与统一下半场

- 保留 0.35.5 / 06.5 / arena-1v1-r7。已发放的裁判按各自的 `toolHash` 加载，原赛程继续用签发时的并行设置。不要把新编译文件拷进旧裁判目录。同一版本号下的包也要按赛号、承诺、材料和裁判指纹核验。
- 新赛的主办台按资源调度，按原抽签顺序落盘。主机超时只用原开局重试一次，选手违规不重试。正式出榜与复核使用同一操作系统和 Node 版本。Windows 的 Wasm 编译会规范 Rust 文件路径，详见[内核说明](engine/README.md)。
- 新网页锦标赛和裁判试赛提供与文件赛同样受限的 AA 接口。已保存的旧网页赛续跑仍用旧接口。选手包的批量推演只用于离线实验，不增加正式选手预算。
- 只有确认全员重赛时才用[统一下半场](tools/duet/README.md#已收齐首版统一重开下半场)。先在原场收齐所有首卷，执行 `node tools/duet/reissue.mjs 原赛号 原工作区 --check`。用新目录签发，保留原始签名首卷和开局，重算上半场并重新分发中场。全员使用新会话。不要混用旧中场、旧终卷或旧调度记录。生成、核验和发令是三个独立操作。
- 补赛演练使用 `node tests/duet/reissue.mjs`，缩短的测试赛程与模拟时钟只用于临时目录。验收覆盖误投、漏卷、新旧签名、续领、互练、终轮、改版对照和总榜。正式比赛的私有数据仍只在本机或授权的私有库保存。

## 2026-12-22 · 文件赛调度与记录更新

- 本次只更新办赛工具，继续使用 0.35.5、06.5 和 arena-1v1-r7，保留原冻结标签。已签发的比赛继续沿用原选手包、原会话和原工作目录。
- [调度手册](tools/director/README.md)已补充独立队列、工具与裁判分别限额、分对手练习统计、CodeBuddy 独立验机及网关中断恢复。原会话重连与补时各有核验条件，普通退出不会自动获得补时。
- 换机前请区分代码归档与赛事续跑。源代码和复盘不能代替当前主办台的签名状态。正在运行的场次不要重新签发或并行启动第二个调度器。
- 已通过 `npm run check`、`npm run build` 和 1,017 项测试。复核历史赛事时，以该场已签发的材料和裁判版本为准。

## 以下为 0.35.4 历史交接

**2026-12-21 · 0.35.4 · 选手包 06.4 · 自动调度台 0.2.0**　[比赛规则](docs/COMPETITION.md) · [多人文件赛](tools/duet/README.md) · [统一开发条件](tools/director/README.md#统一开发条件) · [验证记录](docs/PLAYTESTS.md)

- **开赛边界**　生成目录和初始化空表都不发令。未启用的席位只用 `tests/duet/inspect.mjs` 查档。真实验机、发令和恢复需主办人单独授权。不在正式目录跑脚本演练。06.3 沿用 [66bf76e](https://github.com/NFElvis/aerial-arena/tree/66bf76e)，06.2 沿用 [3846d9b](https://github.com/NFElvis/aerial-arena/tree/3846d9b)。
- **裁判**　`arena-1v1-r6` 改常规到点近分单方命中。唯一命中者须领先才赢，否则平。双方末段都命中才加时。沿用 3/2/1/0、两轮 30/70、60 与 40 分钟和 50 与 30 分钟收卷线。签发时重算内核指纹，旧赛程序、录像和印章不要混用。
- **公平条件**　[资源分配](tools/director/fairness.mjs)和 [Windows 进程管理](tools/director/SeatJob.cs)各自限制自动席的裁判、工具进程树。按实际本机席数核对并发。主办台用签名收件记录生成「收卷核对.csv」，调度台另存「公平性核对.md」。手动或跨机器无法强制相同硬件，记录实际差别。
- **复盘**　[四组对照计算](tools/invite/change.mjs)独立于总榜，按视角、地图、航线、开局及对手版本配对。[观众席](tools/invite/desk.html)按席查看。文件赛只读路由 `/compare/pair/场号/席位` 选取两份已核验的匿名录像，[同步回放](src/syncReview.ts)共用时钟，不执行参赛程序。先构建网页再复测。改版后增益只能归于整个交卷。
- **下一步**　在新赛正式发令前核对模型、渠道、硬件和限额。当前验证为脚本与模拟比赛，未登录选手账户、未验证实际模型服务。

## 以下为 0.35.3 历史交接

**2026-12-21 · 0.35.3 · 选手包 06.3 · 两轮综合计分**　[游戏](http://127.0.0.1:4179/) · [新赛制](docs/COMPETITION.md) · [主办手册](tools/duet/README.md) · [实测](docs/PLAYTESTS.md)

- 新建多人文件赛每对选手上、下半场各 192 局，分别按个人满分计算得分率，按 30% 和 70% 合计为百分制。再打 192 局改版对照，不计分。入口保留「终版成绩.html」，顶部是综合冠军，下面是下半场分榜。调度台、观众席和复盘分开显示两轮成绩。[合榜](tools/invite/summary.mjs)与[排程](tools/duet/cup-policy.mjs)只对新文件赛启用，旧同机邀请赛的阶段权重独立。
- [裁判](src/contestRules.ts)换为 `arena-1v1-r5`。一方击毁、对方出局或对方违规判胜得 3 分，常规或加时到时判胜得 2 分，普通平局各 1 分。败方、双方全程无损、双方同时违规得 0 分。近分线仍为 10 点，区间内再按末段有效命中判定。飞机、弹药、加时条件和解释器预算未变。
- 成绩复核从两份同场索引重建，不能把小数显示值拿来排序。两份程序终版相同也要各自保留首轮得分。每轮同程序一致性仍按本轮核对。首轮 8 席共 5,376 局，每位选手获本人 1,344 局中场录像。不要把对照局、练习或采访写进总分。
- 0.35.2 的选手包、比赛录像和已签发工作区应保留[旧版代码与工具](https://github.com/NFElvis/aerial-arena/tree/3846d9b)。本轮只在独立排练目录跑脚本。新赛需新建赛号，勿覆盖原席位。

## 以下为 0.35.2 历史交接

**2026-12-21 · 0.35.2 · 选手包 06.2 与自动调度台 0.1.0 测试版**　[仓库](https://github.com/NFElvis/aerial-arena) · [启动](README.md#install) · [对照报告](docs/reports/falcon-v351.md) · [玩家说明](docs/PLAYING.md) · [比赛规则](docs/COMPETITION.md)

## 06.2 接手清单

- **办赛入口**　[主办手册](tools/duet/README.md)和[校验记录](docs/reports/kit-062.md)。新赛用独立目录生成。签发只建材料，调度台 init 只建空表，真实验机、发令与恢复操作分开。访问选手侧时限制在该席 Work。
- **五个练习对手**　[代号表](tools/duet/roster.mjs)供客户端、打包器、裁判共用。默认 dodge 只规避，all 只含 rookie、intercept、circle、pressure。首轮其他选手的程序仅在中场后按原有权限开放。上一版同机邀请赛保留原名单。主办端通过 [school.mjs](tools/duet/school.mjs) 读取三份压缩运行资源和两名常驻王牌。禁止把任何外部选手私有程序或真实比赛资料放进这些资源。
- **程序检查**　[字段探测](tools/duet/field-check.mjs)仅由主动 check 请求触发，复用独立的比赛解释器。[构建接入](tools/duet/open/build.mjs)保持正式运行路径、预算和回放兼容。诊断只提供可核对的字段位置，没有通过或淘汰权。
- **练习统计**　[回执](tools/invite/review.mjs)在核对录像时同时统计武器首击和前 30 秒伤害，[汇总](tools/duet/feedback.mjs)在客户端按本席累计。别用机况之差代替武器伤害。多批报告要合计命中数和发射数。保留旧字段供调度台使用。
- **复测**　优先跑 `node --test tests/duet-school.test.mjs tests/frozen.test.mjs`，然后用 `node tests/duet/portable.mjs` 验证跨机与 48 局，`node tests/duet/cup-smoke.mjs` 验证个人资料，`node tests/director/rehearse.mjs` 检验四席脚本。双席全流程用 `node tests/duet/rehearse.mjs`。均使用独立测试目录，严禁在正式席位上测试。
- **下一次关注**　先观察不同限时选手在三种开发阶段的首击、零伤害和撞地情况。入门对局仍可能打满，按实测再评估。首届正式赛保持内核冻结。旧 06.1 目录沿用自己的签发副本，调度台按版本选择发令词。

## 当前接手点

**主办人先读[办赛手册](tools/duet/README.md)和[调度台手册](tools/director/README.md)。** 新电脑双击 [演练自动办赛.cmd](演练自动办赛.cmd) 可用四个脚本验证两轮开发、叫回、中场、停机恢复、72 局对照流程及采访。演练不消耗模型额度。正式赛自己生成材料，自动席用「主办台 / 准备自动调度.cmd」建表，手动席用原始发令卡。真实验机与正式发令分开授权。

- **版本边界**　`kitVersion` 为 `06.2`，文件格式仍为 `file-cup-6`，`materialsRevision` 仍为 6。游戏和自定义程序头沿用 0.35.2，规则与物理接口不变。调度器独立标为 0.1.0 测试版。旧包以签发时的计时为准，30 分钟改版的旧赛仅支持调度台查阅。新比赛不要混用历史身份、材料或回放。
- **主办端**　[适配器](tools/director/adapters.mjs)查安装登记和系统路径，[发令与恢复](tools/director/director.mjs)按席位保存进度，[单席流程](tools/director/seat.mjs)绑定会话并核对签名交卷。裁判控制计时和成绩。中断后用原目录、原名单与原工具续办，绝不能重建同名工作区。运行中查询用 `node tools/director/cli.mjs status 赛号`。
- **隐私**　Git 只提交通用代码与测试。保留 `versions/duets/`、`versions/director/`、仓库旁工作区和本机登录目录的私密性。账号仅由持有人在本机登录。不得上传赛号对应的压缩包、密钥、会话、看板、开发稿和交卷。公开复盘前逐条复查发言与笔记。
- **后续验证**　先运行 `node --test tests/director.test.mjs tests/frozen.test.mjs` 和 `node tests/director/rehearse.mjs`。四渠道的离线事件与命令行检查不能替代真机服务。下一步按明确选定的渠道分别完成两回合验机，记录工具版本、插件可用性和会话续接结果。正式开赛需另行确认。

**当前基线为 0.35.2，规则 arena-1v1-r4。** 正式比赛采用 [06.2 多人文件赛](tools/duet/README.md)，只开 A 类。主办人双击 [创建文件赛.cmd](创建文件赛.cmd)。同机邀请赛另有计时方式，不要混用。已开始或要复核的 05 赛事请使用 [0.35.1 原代码](https://github.com/NFElvis/aerial-arena/tree/a91b558) 及原工作区。不可代替选手启动真实席位，也不要在旧目录覆盖生成。

### 这一版先看哪里

- **横屏驾驶和手柄**　[触控输入](src/touchFlight.ts)、[手柄](src/gamepad.ts)与键盘复用 `main.ts` 的襟翼和装填入口。十字键 ↓ 收放襟翼、↑ 装填，左右仍为联动和换组。触控普通保留辅助转向，触控专家在左杆滚转之外提供独立脚舵和临时回正。两种触控模式复用现有普通与专家设置。看[操作指南](docs/PLAYING.md#手机横屏驾驶)和[检查方法](docs/PLAYTESTS.md#touch-controls)。仅改玩家输入和显示，保持 0.35.2 比赛内核与 06.2 席位不变。
- **逆翎插画涂装**　[三张原图与布局说明](assets/liveries/X-09/README.md)对应编号 36～38。标准单文件构建会嵌入三款预设，公开站点构建不嵌入。两种构建都保留导入功能。原图包含垂尾布局标记，星轨夜航还会区分上下翼面。核对用 `node --test tests/ravenArt.test.mjs`。
- **比赛内核**　用 `node --test tests/frozen.test.mjs` 验证 [tools/frozen.mjs](tools/frozen.mjs) 和 [版本记录](tools/invite/version.mjs)。0.35.2 指纹为 `01970006cf9524d816fbfdf4f6e17cb2c8acb043543a4a92f89793f438b393b4`。飞行动力学数据仍为 0.35.1-C1。0.35.1 的旧规则、程序头、战绩和录像应配同版工具复核。更新飞行或武器必须重评版本和冻结范围。
- **雷鸣**　主炮统一由 `guns.heavy.beat` 限制为 45 个物理步，每发标称 14。首发已就绪，按住可连续射击。提前点按不排队。显示、普通对手、孤针和选手数据都改用 `cd`。飞行数据中的 `fleet.charge` 仍表示加力恢复速度。
- **真人路径**　主菜单「开始对战」默认雏燕。三档训练在 [training.ts](src/training.ts) 中调整，前两档只在本局移除进攻挂载，避免无效锁定。原飞行员仍服务自由观战。金色「王牌挑战」打开常驻和竞技名册，选人后点「迎战」。旧防御试飞、破招和固定片段入口已退役。保留一般回放与接管。导弹对照场景已移到 [开发测试目录](tools/decoy-fixture.ts)。
- **工具边界**　[开放工具](tools/duet/open/) 由 `build.mjs` 在构建文件赛裁判时注入。每席和主办台校验同一裁判程序。所有推演仅用公开本机字段、地图或选手假设。数学运算走程序额度，物理请求另限每次 8 次、36 点，每局每机 10,800 点。复核 [手册](tools/duet/kit/PHYSICS.md)、[数据生成](tools/duet/open/materials.mjs) 和 [定向测试](tests/duet-open.test.mjs)。旧网页程序编辑器没有 AA。
- **复测**　[本轮对照与局限](docs/reports/season-0352.md)。开发脚本位于 `tools/duet/`，任何真实比赛的钥匙、身份、交卷、选手包、成绩、录像都留在本机。

- 新入口在 `tools/duet/new-cup.mjs`。高级用法为 `node tools/duet/setup.mjs cup10 "../AA-Cup10" --seats=10`。主办资料留在本机 `versions/duets/赛号` 和仓库旁的新目录。Git 里只有通用代码和材料。换机拉仓库可办新比赛，不能恢复已开赛事。
- `cup-policy.mjs` 复用冻结的邀请赛换边算法，2～16 席，首轮 60 分钟满 50 可封卷、第二轮 40 分钟满 30 可封卷。两轮均留 10 分钟封卷，计时与交卷窗口写入签名。新比赛使用新生成的整套选手包，旧交卷按原赛号核验。练习不限总局数。控制说明与 `selftest` 在 [CONTROLS.md](tools/duet/kit/CONTROLS.md)。比赛不提供战术解答。
- `cup-host.mjs` 核验每个人的回执并统一收卷，`cup-round.mjs` 和 `cup-worker.mjs` 按开局及程序指纹恢复检查点，逐局复核匿名录像。个人中场由 `cup-delivery.mjs` 筛选，`cup-mid.mjs` 分段签名加密。只给本人逐局战报、事件和录像，全员可看总榜。其他人的首版在受限脚本执行器运行，不能传到 Work。不要恢复整场中场包。主办观众席在终版完成后开放。
- 快速验证用 `node --test tests/duet.test.mjs tests/duet-driving.test.mjs tests/duet-open.test.mjs` 和 `node tests/duet/cup-smoke.mjs`。三席短赛在临时目录缩减地图、航线和样本数，仅跑 36 局，覆盖两轮、异地交接、拒收错包、轮练、续跑及观众席。验证过 8、9、10、16 席的全量排程，不代表实跑数万局或在不同物理机上实测。

**内置配乐同步。** 本机、公开版、标准离线版都读取[同一份内置曲目表](src/featuredMusic.ts)。新增曲目时同时核对原档、校验值和两版署名。大厅默认《天际线》，战斗默认《终点》，保留已选曲目，右上角可恢复默认。开发机的个人精选只提供给本机服务和个人离线版。已静音验证选曲、恢复默认、公开版隔离和示例回放，未变更冻结内核。[复查步骤](docs/PLAYTESTS.md#shared-music)

<details>
<summary>旧版同机邀请赛和 0.35.1 验收资料，供复核旧局</summary>

下列步骤记录于 0.35.1。用[旧版工具](https://github.com/NFElvis/aerial-arena/tree/a91b558)核对旧赛。新建文件赛请使用文档开头的 06 流程。

1. **先能打开再核对画面。** Windows 装好 Node.js 24 后，在仓库运行 `npm.cmd ci`、`npm.cmd run check`、`npm.cmd test`、`npm.cmd run build`。运行 `npm.cmd start`，在 [4179](http://127.0.0.1:4179/) 核对大厅左上角版本和当前 Git 提交。开发时再构建后刷新。需要公开预览时单独运行 `npm.cmd run build:site` 和 `npm.cmd run preview:site`。游戏没有在这次工作中发布到新网站。
2. **先看排练。** 双击 [观看邀请赛排练.cmd](观看邀请赛排练.cmd) 或运行 `node tools/invite.mjs demo`，按控制台给出的网址打开。默认端口 4291。新电脑没有旧活动时，会使用两名本机程序完成 24 局短排练。角色、比分、计时和录像都能核对，不能当成 AI 模型的实测实力。重跑全量用 `node tests/invite/rehearse.mjs check04 --full`，需新的活动编号。
3. **开正式比赛前。** [启动邀请赛.cmd](启动邀请赛.cmd) 对应 `node tools/invite.mjs host cup01`。只在准备组织时启动，不要代替用户发令。每席只领独立 ZIP。先验证环境与文件隔离，再统一发令。主办人、参赛模型和观众各自的入口见[角色与权限](docs/INVITATION.md#scope)。90 分钟首版加 45 分钟改版，练习 900 加 450 局。每份交卷锁定装备。首轮全回放与固定首版互练，终版才计排名。新阶段使用新的同批开局。
4. **本机材料另管。** `versions/invitations/`、生成的选手包、主办凭据、回执、活动状态、作业文件、匿名与原始比赛记录、私人曲库和用户图片都不进 Git。观众席有整套游戏渲染和内置程序，不能当作选手工具。选手端仅用交付的 `arena.cjs`、`physics.cjs` 和随包材料。主持中的比赛不要升级 Node 版本、换端口或替换工具。
5. **下一步由独立选手检验。** 让未见过源码的开发者用相同约束试跑。记录第一份合格交卷、预测、练习次数、复盘定位和失误。先确认主机能隔离目录、仓库、网络和其他进程，公平执行同样的资源限制。当前服务自管收卷与练习，不能关闭外部模型会话。真人挑战与向公众展示程序另行取得作者同意。

| 模块 | 入口与注意点 |
| --- | --- |
| 冻结与打包 | [固定指纹](tools/invite/version.mjs) · [拦截不一致版本](tools/frozen.mjs) · [选手包构建](tools/invite/bundle.mjs)。指纹覆盖裁判的本地传递依赖和 package-lock.json。更换部署提交号不改变飞行 |
| 选手侧 | [客户端](tools/invite/client.cjs) · [公开试飞与录像改飞](tools/invite/physics.mjs) · [规则](tools/invite/kit/RULES.md)。开发期全局假设、实战合法观察和公开录像分开 |
| 主办侧 | [席位状态](tools/invite/event.mjs) · [服务](tools/invite/server.mjs) · [检查与陪练](tools/invite/practice.mjs) · [开局分配](tools/invite/schedule.mjs)。服务只监听本机。原开局换座，不按对手分别抽签 |
| 复核与观众 | [跑赛程](tools/invite/round.mjs) · [匿名化](tools/invite/review.mjs) · [复核](tools/invite/verify.mjs) · [曲线](tools/invite/timeline.mjs) · [赛务台](tools/invite/desk.html) · [单场网页](tools/invite/films.mjs)。`src/inviteFilm.ts` 只给界面提供标题、帧号与涂装身份，录像仍走原有校验路径 |

**本轮验收**　Windows x64 与 Node.js 24.22.2，类型检查、928 项自动测试和标准单文件构建通过。两份相同程序原先分别得 841 与 817 分，统一开局后均为 832 分。两组各 192 对录像的操作、检查点与裁决一致。旧录像另核 288 份，零校准。对照成绩、重试方法与尚待验证条件见[记录](docs/reports/invite-v351.md)。仅在主办机使用内置程序排练，未替外部参赛者开钟。

## 历史 0.35.1 基线与美术入口

以下冻结记录只对应旧赛。当前核验方式见文档开头。

本轮比赛基线为 `v0.35.1`，模拟版本 `0.35.1`，裁判 `arena-1v1-r3`。入口为[赛事中心](http://127.0.0.1:4179/?hangar=match)，包含自由观战、裁判试赛和锦标赛。[整备涂装](http://127.0.0.1:4179/?hangar=paint)和[逆翎腹部炮门](http://127.0.0.1:4179/?hangar=jets&jet=raven&pose=weapon&gun=laser&door=open)可直接试。

- 旧 0.35.1 冻结指纹为 `fb94b5f40d17caba9764236a73bee0553c5f101b895412d0d21477e2f805ba21`。游戏版本与比赛资料版号分开记录。
- 五机都采用蒙皮内的炮门接缝。特写可手动打开，实战由当帧开火状态控制。[开闭对照](docs/media/v351-hatches.webp) · [发射实拍](docs/media/v351-stance.webp)。参考[鹰狮的机腹布局](https://gvgoebel.nekoweb.org/av/avgripen.html)、[阵风的进气道下方布局](https://www.avionslegendaires.net/2025/02/actu/dassault-aviation-rafale-f4-le-chef-doeuvre-a-la-francaise/)、[F-15 翼根](https://commons.wikimedia.org/wiki/File:M61_on_f15.JPG)和[F-35 炮门](https://www.edwards.af.mil/News/Article/828534/f-35-fires-first-airborne-shots-successfully/)的外观。五架统一采用收平设计，未引入任何外部武器模型或实机参数。
- [涂装说明](docs/PLAYING.md#给自己和程序选涂装) · [配色](docs/media/v351-patterns.webp)。入口 `src/preparation.ts`、`src/paintRack.ts`、`src/watchLobby.ts`、`src/cupPanel.ts`。预设与图案在 `src/paint.ts`，本机图库和身份关联在 `src/localPaint.ts`。机库后台线程只拿所选的图片，飞行与转播只传渲染编号。不要在 Kit、程序源码或正式录像内嵌入涂装。自制图按站点保存。
- 冻结前 914 项自动测试、类型检查及两种构建通过。已核对 288 场旧记录，全部通过、校准 0 次。浏览器验证固定程序换边、锦标赛报名与试赛第二局，667 × 320 检查紧凑菜单。详见[验收清单](docs/PLAYTESTS.md)。

</details>

## 新电脑先看这里

**从 `main` 接手。** 先检查本地分支、工作区、远端和待审提案。当前比赛采用 `0.35.2`、规则 `arena-1v1-r4` 与选手包 `06.1`。用 `node --test tests/frozen.test.mjs` 核对[冻结版本](tools/invite/version.mjs)。`b16e5c1` 对应上一版 `0.35.1` 和 `arena-1v1-r3`，旧比赛请在原环境复核。

**冻结前的集成记录**　[五机机尾 9b1103a](https://github.com/NFElvis/aerial-arena/commit/9b1103a) → [内埋主武器和霓湾新城 26cc37b](https://github.com/NFElvis/aerial-arena/commit/26cc37b) → [双构建 e9a14c5](https://github.com/NFElvis/aerial-arena/commit/e9a14c5)。最后一项保留了 `dot/site-audio-ui-2026-12-19` 的 `e4938f4` 提交历史。交接文档还会有后续提交，启动时请用本机 `git rev-parse --short=7 HEAD` 核对大厅。旧的美术、素材、独立存档分支按历史资料保留。没有发布新网站，该次历史集成时尚未冻结。

**启动和复查**　Node.js 24，首次执行 `npm ci`。默认用 `npm run dev`，本机 [4179](http://127.0.0.1:4179/) 读 `dist/index.html`，继续支持双击。公开试玩在另一个终端执行 `npm run build:site`、`npm run preview:site`，本机 [4189](http://127.0.0.1:4189/) 读 `dist-public/`，需要其中的 `media/bgm/`。两者分别构建，重新打包后刷新。PowerShell 可用 `npm.cmd`。详细步骤见[公开试玩构建](docs/PUBLIC-SITE.md)。只在后台检查时传 `silent=1`，发给玩家的试玩与回放保留声音。

| 入口 | 这轮的关键约定 |
| --- | --- |
| [隼影流光](http://127.0.0.1:4179/?hangar=jets&jet=falcon&pose=weapon&gun=stream) · [对比图](docs/media/v351-wing-root.webp) | 「模型特写 → 主武器」能换看四种炮口，0.2 倍慢放读取独立的试射。预览不写回出战配置。五架待机时都收平炮门，特写可按需打开。两侧翼根收边，挂架上端避开可动后缘，弹翼错开导轨 |
| [模型](src/primary.ts) · [位置](src/gunMount.ts) · [火光](src/gunFlash.ts) · [测试](tests/primary.test.mjs) | 炮口决定焰心和首段曳光的显示。后续弹道、提前量、碰撞与伤害继续按 [projectiles.ts](src/projectiles.ts) 的统一主炮起点计算。两侧吊舱各自出弹。尝试移动判定起点会改变真实战果，须单独立项重测平衡与片段 |
| [霓湾新城](http://127.0.0.1:4179/?hangar=maps&map=city) · [表演赛](http://127.0.0.1:4179/?watch=cast) | 显示名取 [venues.ts](src/venues.ts)，含选图、试飞、解说、战报和导出。内部编号仍是 `city`。裁判会对 [catalog.ts](src/catalog.ts) 整份文件做校验，保留旧字面量和地形原始出处，避免纯改名阻断旧录像 |
| [两种构建](docs/PUBLIC-SITE.md) | 两版始终共用 [soundtrack](src/featuredMusic.ts)，每组第一首是默认曲。大厅两首从《天际线》开始，战斗五首从《终点》开始。离线版嵌入录音并保留原告警。公开版按需读取七首，只内置中英告警各八句。个人精选只留本机。不要提交本地曲库、私有赛程、录像、选手交卷或生成物 |

**集成验收**　Node.js 24.22.2，类型检查、908 项自动测试和两种构建通过。浏览器验证选图、换边转播、机库预览与试射，横屏复查 844 × 390 和 667 × 320。公开版 7 份音频校验与分段读取正常，16 句告警在浏览器独立测试中能解码、本地保存、逐条读回、移除。系统文件夹选择环节未完成全流程实测。未用实体手机或扬声器验收。详见[本轮检查](docs/PLAYTESTS.md#0351-内埋炮位与霓湾新城)。

**赛制现状**　新工具和两次排练见本文开头。下文的 45 分钟试跑、三位陪练、五名留出对手及 `tools/pilot-kit/` 仅用于旧版复查。首届邀请赛使用 `tools/invite.mjs`，旧的临时提示词不再适用。

### 0.35.1 机体与王牌基线

**名册变更**　[PR #21](https://github.com/NFElvis/aerial-arena/pull/21) 的 `90291e2` 在八人版 `09cdec0` 基础上合入，保留提交历史。旅者作为第一位竞技王牌直接开放。常驻八人和竞技王牌分组、分开记成绩，退役的鹞子未恢复。第一次启动可以从[竞技名册](http://127.0.0.1:4179/?silent=1&hangar=aces&pilot=voyager)确认拿到了合入后的构建。大厅中的提交号应与当前 `git rev-parse --short=7 HEAD` 一致。

**隼影调整**　隼影保留 C1 机体和全部原武器。程序给相对角度，鼠标移动天空中的目标点。只对后者估算拖动速度与下压手势。八人驾驶模板和挂载均未改。普通游隼、夜枭另在顶层接近时利用连续目视样本估算转弯。测试和源码指引见[隼影跟瞄实测](docs/reports/falcon-v351.md)。

| 原版改动 | 接手时怎么核对 |
| --- | --- |
| [版本显示](tools/web-version.mjs) | [静音大厅](http://127.0.0.1:4179/?silent=1)左上角有 `v0.35.1`。悬停显示提交详情。标题和大厅版本都来自 `package.json`，规则指纹由 [rule-build.mjs](tools/rule-build.mjs) 另算 |
| [驾驶](docs/PLAYING.md#手机横屏驾驶) | 手机竖屏拦截，飞行中转竖自动暂停，横回来点继续。滑杆保持油门，「加速」松手恢复预设，拖动画面只环视。电脑默认 R 装填、T 观察、C 环视。两端都已移除自动追敌。机库 R 环绕展示保留 |
| [转播与追弹](docs/PLAYTESTS.md#转播与导弹) | 复查菱形中心、追弹切近淡出、双弹各自点火与熄火。用[群岛 1023](http://127.0.0.1:4179/?silent=1&watch=aces&pilot=needle&rival=echo&seed=2&map=coast&director=1&frame=1023)核对弹体、喷口和目标。缩小横屏时核对计时、倍率、字幕和控制栏互不遮挡 |
| [八人联赛和五机对照](docs/reports/falcon-v351.md) | 0.35.0、0.35.1 各跑 5,376 局原整备联赛、3,840 局同驾驶同武器换机。新版另测 3,840 局同驾驶原整备换机。逐弹按离膛时距离统计，吊舱单列 |

**常驻八人**　[常驻名册](http://127.0.0.1:4179/?silent=1&hangar=aces)保留独立的 0 / 8 进度。历史报告沿用当时的编号、队伍和成绩。

[0.35.1 本版验收](docs/PLAYTESTS.md#0351-隼影与名册)合入时通过类型检查、894 项自动测试、单页构建、六图换座复核和浏览器横屏复查。机尾和涂装调整后再次通过类型检查、897 项自动测试、单页构建和浏览器画面复查。规则指纹为 `fb94b5f40d17caba9764236a73bee0553c5f101b895412d0d21477e2f805ba21`。加入旅者未改变这版飞行、武器、裁判和八名常驻的驾驶程序。改过飞行教官后重做机库数据，另跑 `node tools/pointing-review.mjs`。

### 旅者与竞技王牌

- **从玩家入口复查**　「开始对战 → 王牌挑战」里左右换组、上下选人，手柄用肩键换组。检查金色「竞技王牌」和 77 号逐电。机腹为白色，进气道外壳同色。深色机翼底面与浅色舵面沿用 #21，翼尖黄条应随舵面转动。常驻战绩存 `aa1.ace351.*`，旅者单独存 `aa1.competitive351.voyager`。只有从头打完的真人挑战记一次。练习、观看和接管均不推进通关。
- **机尾和涂装**　[喷口尺寸](src/nozzles.ts)供[机身曲面](src/hulls.ts)、尾焰、受损烟迹和终场使用。飞萤从座舱后逐渐收腰。机尾造型只影响显示，机长、翼展、飞行与碰撞沿用 0.35.1。[复查步骤](docs/PLAYTESTS.md#五机机尾与旅者涂装)。
- **复核实战**　[霓湾新城换边赛](http://127.0.0.1:4179/?watch=cast&pilot=voyager)仍可直接观看。其他配对从赛事中心进入。
- **维护程序和名册**　[src/challengers.ts](src/challengers.ts) 的 `roster` 只含八名常驻，`competitiveRoster` 为竞技选手，`opponents` 为可选并集。旅者来自[独立参赛文件](examples/challengers/voyager.pilot.js)，只更新了引擎声明，程序版本校验值以 `2cd9254f601a` 开头。保持 `id:voyager`、逐电、流光、`PPDDLNFB` 和首选长空。网页从 [aceReplay.ts](src/aceReplay.ts) 引入原文，命令行用 [builtin-pilot.mjs](tools/builtin-pilot.mjs)。不要把她送进常驻模板。换版先校验文件头、两席整备和模拟结果。
- **对局与身份**　赛事中心、裁判试赛和锦标赛都能单独选旅者。「全选常驻」只补齐原八人，默认四人仍是界鸥、孤针、剪霞、烛尾。报名、转播与领奖用 `cardOwner` 核对编号、呼号和机型。常驻评测与独立选手包不增加对手。试飞命令为 `node tools/duel.mjs ace:voyager ace:wick 2 --map=city`。正式换座、校验方法和 1,536 局评测见[接入记录](docs/reports/voyager-pr21.md)。不要把对同一套常驻模板的胜率当成对真人或其他作者的胜率。
- **改动后的复查**　[src/cupCast.ts](src/cupCast.ts) 定义两组参赛者和开局，[tools/court-example.mjs](tools/court-example.mjs) 构建时用真实裁判生成录像。飞行或武器变化可能让转播及固定开局测试发生变化，按场面重新选片，别锁死胜负。旧的 `versions/0.35.1/PR21/` 是本机审查材料，后续直接使用主分支。

[0.35.0 验收](docs/PLAYTESTS.md#0350-横屏驾驶与转播画面)涵盖 881 项自动测试、横屏触控模拟、R 装填、对手标记和导弹跟拍。[合并验收](docs/PLAYTESTS.md#0350-锦标赛与导播合入复查)另含四人循环赛、双局转播与普通接管。先跑 `npm.cmd run check`、`npm.cmd test`、`npm.cmd run build`。页面无自动刷新，涉及存档的测试换独立浏览器档案或端口。新旧电脑上的 `dist/`、个人歌单与本机赛事不随 Git 迁移。

### 基础玩法复查

1. **先看一次真的遮挡。** 在[霓湾新城战报](http://127.0.0.1:4179/?silent=1&watch=duel&map=city&seed=597&blue=hunter&red=ace&report=1)点「地形遮挡」，预期回到第 807 步。第 927 步起蓝方有 75 步没有目视，锁定进度归零。另在[峡湾](http://127.0.0.1:4179/?silent=1&watch=duel&map=fjord&seed=585&blue=hunter&red=ace&frame=459&view=pair)核对红方视角。验收链接静音，发给玩家的试玩或回放移除 `silent=1`。
2. **核对入场和地图。** [切换航线预览](http://127.0.0.1:4179/?silent=1&hangar=maps&map=canyon)只改示意图。正式开局在每图四组航线中随机抽一组，双方等高同速，地理两端与蓝红随机对应。普通对局和程序赛用同一几何。裁判同组交换选手，场内各席的位置和随机源保留。用 `tools/seat-review.mjs` 区分地形差异和处理顺序，用 `tools/theatre-review.mjs` 分开测镜像、外部选手、内战和换机。
3. **核对机体与驾驶。** [机库五机对比](http://127.0.0.1:4179/?silent=1&hangar=chart)与导出图片读取 `docs/reports/flight-v351.json`。修改机体后重做千米实测、常驻与竞技王牌的九个固定开局测试。常驻名片另列最近有记录的一期。
4. **程序赛按版本复核。** 规则 `arena-1v1-r3`，引擎 `0.35.1`。新观察量 `terrainFan` 只用自身与地形，未见目标时不提供其坐标。判胜、计算额度不变。第 8999 步的[加时判例](http://127.0.0.1:4179/?silent=1&watch=ruling&frame=8999&view=pair)按 → 后初代礁钟 25%，初代驰笺 24%。旧比赛配原版本。独立参赛者只领取 `npm.cmd run pilot-kit` 生成的三个文件。主仓库、现役源码、未公开开局、私人曲库、浏览器记录和原始比赛文件留在主办侧。
5. **看真实转播和击毁回看。** [霓湾新城反超前一步](http://127.0.0.1:4179/?silent=1&watch=cast&frame=1007)按 → 后才有反超字幕。局后关键回放按 K 应拍到当前镜头。转播的尾声从接触开始，使用普通终场的爆燃、断件与掠过时序，不能改变回放滑块上的比赛时间。

## 赛事解说 · 第一阶段

在 [霓湾新城表演赛](http://127.0.0.1:4179/?watch=cast) 底栏选择「解说」。[使用说明](docs/TOURNAMENT.md#赛事解说) · [选句与排期](src/commentary.ts) · [本机语音和设置](src/announcer.ts) · [专项测试](tests/commentary.test.mjs)。字幕默认开。播音只在当前页面主动启用，只用本机中文音色。测试使用独立档案和静音环境，浏览器的系统语音独立于网页混音，测试发声调用务必使用模拟接口。系统音色的自然度与实际响度需单独听评。

选句内容仅用当前及过去的真实记录，精编和原速各按实际播放时长排期。收尾判词在战报时才放出。手动倍率、暂停、隐藏界面、换局和退出导播都要核对停止播报。当前规则为 `arena-1v1-r3`，参赛引擎为 `0.35.1`。

## 暂停菜单换曲

暂停后点击「战斗音乐」，与大厅共用 [战斗曲库](src/librarySettings.ts) 和原播放器，离开子菜单归还控件并停止试听。大厅播放位置单独保留。[玩法](docs/PLAYING.md#飞行中换音乐) · [音乐测试](tests/library.test.mjs)。个人歌单仍限本机。正式赛与普通对局的音乐控件共用同一个播放器。

## 赛事节目 · 精编与全程

[双局精编](http://127.0.0.1:4179/?watch=cast)和[原速对照](http://127.0.0.1:4179/?watch=cast&pace=full)使用同一份 0.35.1 裁判记录。[airEdit.ts](src/airEdit.ts)按模拟步骤分配播放时间，手动倍率与全程原速优先。长空白段复用俯视相机和真实历史航迹。[airCamera.ts](src/airCamera.ts)处理长焦、对向拍摄和胜方特写。[airGraphics.ts](src/airGraphics.ts)绘制航迹和机况曲线。最后的回看在原始终局后另走展示时钟，保存收藏时一并记住节目模式和回看位置。颁奖依据全届成绩，切勿用末局胜者代替总冠军。不要向参赛程序提供比赛未来信息。

## 智能导播 · 锦标赛转播

[表演赛](http://127.0.0.1:4179/?watch=cast) · [控件与续播](docs/TOURNAMENT.md#看一场智能转播)。[转播计划](src/broadcast.ts)只读实际回放，生成镜头区间、慢放与事件字幕。[选镜界面](src/broadcastDesk.ts)显示开场、机况、战术和局间战报。[连播](src/cupCast.ts)跟随当局座次重排已得积分，完成该局后展示结果。转场只解压下一局，不重新执行参赛者。击坠近景沿用终场系统，接触前必须使用时间轴上的实际画面。

[表演赛生成器](tools/court-example.mjs)在构建时复飞两份当前参赛程序并校验动作。修改飞行、选手或导弹后复查[导播测试](tests/broadcast.test.mjs)与镜头样片。后台用独立档案和 `?silent=1&watch=cast`，玩家链接移除静音参数。直接链接不更改存档。普通完整对局回放支持导播开关，分享链接可加 `director=1`。导播目前不包含自动录屏。

## 锦标赛

入口为「赛事中心 → [锦标赛](http://127.0.0.1:4179/?hangar=cup)」。[玩法与赛制](docs/TOURNAMENT.md) · [验收](docs/PLAYTESTS.md)。赛事沿用现行模拟、裁判和 `.sortie.json`，没有改程序接口。开赛时冻结名单、装备和地图。循环赛双局都完成才计分。淘汰赛同分追加一组，仍同分依次按违规、净机况和预抽签位。三档普通 AI 继续只参加自由观战。

- [赛制](src/tournament.ts)和[精选](src/cupMoments.ts)由[界面](src/cupPanel.ts)与[赛事视图](src/cupViews.ts)使用。[逐局演算](src/cupRunner.ts)沿用比赛专用隔离环境，技术中止保留开局。参赛 AI 仍只能拿选手包。
- [本机存档](src/cupArchive.ts)使用独立数据库 `aa1.tournaments`。事件状态和当前录像一同提交，另一页若已更新记录将拒绝过期写入。普通导入程序只在本页，续赛按原文件校验值补齐。新建赛事需再次确认，收藏可跨届保留。测试用独立浏览器档案，勿操作玩家存档。

## 机库与 赛事中心界面更新

[赛事中心](http://127.0.0.1:4179/?hangar=match)负责全部自由配对。「裁判试赛」复用同一套名单，比赛记录和判例在「赛果与规则」。三档普通 AI 只飞自由观战，常驻八人、竞技王牌、编辑器程序和导入文件两种模式都可选。文件只保留到刷新。程序正文仅在启动后交给隔离运行环境。观战临时整备与真人机库分开，地图共用。王牌名册从开始对战进入，保留真人对局和程序导出。

入口逻辑见 [watchLobby.ts](src/watchLobby.ts) 和 [watchRoster.ts](src/watchRoster.ts)。[机场外景](src/airfield.ts)由机库坐标下的静态几何体构成，天空与飞行共用素材，构建不再内嵌旧机场全景。参见[实测清单](docs/PLAYTESTS.md)。

### 0.35.0 地形与终场验收记录（早于转播合入）

- **终场演出。** 在 0.35.0 规则上补了[击落回看与拍照](docs/PLAYING.md#回看最后一击)，[验收清单](docs/PLAYTESTS.md#0350-终场镜头复查)有典型局和实机图。命中时序由 `src/duelEnd.ts` 控制，`src/aftermath.ts` 单独采样失控和断件，镜头由 `src/finishStory.ts`、`src/endPortrait.ts` 与 `src/finaleCamera.ts` 取景。火光由 `src/killFire.ts` 与 `src/endInk.ts` 绘制。外观和音效只读原局，不能给比赛新增伤害事件。普通导播、手动观察、减弱晃动与倒放分别验收。

- **群岛 935 属于历史复测。** 鹞子相关对照在 `b11a303` 上运行，见[地形原报告](docs/reports/terrain-v350.md)。0.35.1 改用[回声对礁钟](http://127.0.0.1:4179/?silent=1&watch=aces&pilot=echo&rival=bell&seed=935&map=coast&frame=630&view=pair)练习躲开第一发长空，再到[峰林同局号](http://127.0.0.1:4179/?silent=1&watch=aces&pilot=echo&rival=bell&seed=935&map=pillars&frame=660&view=pair)观察首次目视。
- **拆开看颜色和地形。** 常驻联赛 2,688 局，蓝 1,352 胜、红 1,334 胜、平 2 局。96 组调换处理次序逐步一致。环礁与峰林各换了一条航线。群岛第二条等入口在同程序对飞时仍有偏向。正式赛继续同一开局换座，勿凭单局或总数判定公平。
- **改版后的代价。** 六图常驻联赛开场 12 秒后处于中央高空的时间占比从 54.7% 降到 31%。0 场机体接触、7 场撞地、20 场到时。独立开局的 768 场鹞子对局仍有 16 场接触、8 场撞地、69 场到时。优先复查外部程序不主动让行时的交会，观察孤针在峰林与苍鲸在通用挂载下的弱点，保留地形偷袭、高速折返与真人反打空间。
- **实际验收。** Node.js 24.22.2，类型检查、822 项测试、单文件构建、1,280 组鼠标改向、12 局裁判换座、60 局鹞子资格赛及记录复核通过。浏览器检查航线预览与地形侧视、五机对比与图片导出、遮挡后收起敌机标记、破招与回放接管、R3 换座及记录导入。跨环境复核有微小数值校准。普通模式名册内置程序现在使用正式比赛的计算量限额，普通自编入口的耗时限制不变。未做真人平衡与低配置帧率评估。

### 0.34.0 历史基线

以下入口、开局和数字按旧引擎复现。0.34.0 从 0.33.0 的 `11a344c` 开始。[维港实机与地形来源](docs/reports/harbour-v340.md) · [战术实测](docs/reports/tactics-v340.md)

- **先飞维港。** [沿港观光](http://127.0.0.1:4179/?silent=1&tour=city&physics=realistic&jet=falcon&clean=1)看九龙、港岛和水面倒影，再开[真人入口](http://127.0.0.1:4179/?silent=1&fly=free&map=city&physics=realistic&jet=falcon)检查塔楼近距遮挡。新图替换第 4 张暮湾新城，保留 `city` 编号。它以小 D 的 Z4 原型为基础，地标下方开放空间按实体处理。保留[地形出处、授权说明和重建命令](docs/reports/harbour-v340.md)。常规构建不要求下载源压缩包。
- **驾驶逻辑。** 八人共用 [新模板](examples/challenge/flight.template.js)，分开控制进场、偏转、拉开、反切、武器时机和脱离后的搜索。换过挂载的是烛尾、驰笺和礁钟。鹞子只更新文件头。接管另一席时按之前的真实观测重建飞行员记忆，保留本次决策尚未执行完的步数。`src/pursuit.ts` 从可见帧、开火和实际损失认定咬尾与反咬。调整模拟以后同时复跑九段招牌和九段败方逃脱。
- **程序赛。** 保留 `arena-1v1-r2`，交卷声明 `engine: 0.34.0`。独立参赛者只领取新生成的三个文件。主仓库、名册源码、调试数据、测试脚本和未公开赛程留在主办侧。网页裁判赛禁止接管。飞行模拟、锁定依赖或地图数据变化时必须重新生成记录并用浏览器复核。第 1140 步的垂直过顶分歧及回归测试见[战术报告](docs/reports/tactics-v340.md)。
- **性能。** 第一次战斗预先准备云层、飞机、喷流和命中特效。先看实战首局，再看回放和观光。检查最慢帧与初次载入时间。不要用观光帧率估计开火时的表现，也不要在跑批量对战时采集性能。

**交付验收**　Node.js 24.22.1。类型检查、805 项自动测试、63 项静音音频检查、单文件构建、干净副本安装及离线运行均通过。12 局裁判赛和 60 局资格赛代测完成，两组文件均通过浏览器复核。公开对照八名常驻对鹞子为 151 胜 41 负，换新开局为 141 胜 2 平 49 负。详见[战术报告](docs/reports/tactics-v340.md)。

### 0.33.0 历史基线

下列旧参数按 0.33.0 代码复现。当前版本的城市位置、王牌对手、镜头时刻和加时教学已经变化。

- **先查三个入口。** 该版本的鹞子挑战在名册第九项，亲自挑战、观看代表战、战绩、涂装和导出独立运行。固定八人名册与测试名单仍为 `roster`，网页可选对手使用 `opponents`。从[暮湾低空](http://127.0.0.1:4179/?silent=1&tour=city&clean=1&physics=realistic&jet=falcon&frame=575)检查改造后的水道，保留原碰撞体。[终场三段](docs/reports/closing-v330.md)请查赤砂 21 号、云岬 5 号、暮湾 11 号。此前 0.33.0 首轮镜头报告保留作历史对照。
- **看代码和实测。** `src/inbound.ts` 管六种速度和相对接近时间，`src/projectiles.ts` 管诱饵、回追和碰撞，`src/warning.ts`、`src/threatHud.ts` 与 `src/sound.ts` 一起提示来向和时机。`tools/decoy-fixture.ts` 提供离线对照，`src/chapters.ts` 负责赛后定位。运行 `node tools/defense-review.mjs` 复测 54 个开局。同向直飞固定距离释放仍有 54 批受损，提前脱离原航线并配合诱饵降至 4 批。见[攻防报告及风险](docs/reports/defense-v330.md)。
- **R2 试赛。** `arena-1v1-r2` 更新来弹信息与飞行模拟，保留判胜、计分和程序额度。重新生成独立选手包，陪练也须同版。不要给独立参赛者现役源码。0.33.0 已通过类型检查、775 项自动测试、独立网页构建、63 项离线音频检查、12 局换座复核和 60 局工具验收。代测界鸥 44 胜 16 负。外部独立交卷仍待实测。

- **参考分支**　选择性移植小 D 的 G7 终场表现与回看音效修正，保留 0.33.0 导弹和比赛模拟。引入 #17 的[外部挑战者鹞子](https://github.com/NFElvis/aerial-arena/blob/b11a3038a0b6e79e1a7ca5dd7c2391aeca85cf1f/examples/challengers/yaozi.pilot.js)，正文保留，文件头适配本版。主办方对照用 `node tools/sweep.mjs examples/challengers/yaozi.pilot.js`。不放进选手包。旧合并请求目标是 0.32.3，避免再整批合并。先看[画面对比、赛果与复验](docs/reports/branch-review-v330.md)。

### 0.32.5 及更早的历史基线

| 要复现的内容 | 代码提交 | 说明 |
| --- | --- | --- |
| 0.32.5 裁判、动力显示、诱饵对照 | [`22b7cda`](https://github.com/NFElvis/aerial-arena/commit/22b7cda9554dd37db96324c7b87ead9175b71b4d) | [比赛说明](docs/COMPETITION.md) · [实测与局限](docs/reports/referee-v325.md) |
| 0.32.4 八人王牌挑战 | [`1bf7f21`](https://github.com/NFElvis/aerial-arena/commit/1bf7f21f9c647646bc36e726918e4d470aa390f9) | [代表战与对位](docs/reports/aces-v32-4.md) |
| 0.32.2 至 0.32.3 武器平衡和五机试赛 | [`0418536`](https://github.com/NFElvis/aerial-arena/commit/0418536b16de7c59dea925668a16940f014cfd03) | [武器对照](docs/reports/armament-v32-2.md) · [自由整备试赛](docs/reports/cup-v32-3.md) |

**历史验收。** 0.32.5在 Windows、Node.js 24.22.2 和 npm 11.19.1 下通过类型检查、718 项测试及单文件构建。944 局裁判样本中，重叠的 472 局在单线程与四线程的逐局输出一致。测试用界鸥代替交卷跑完了 60 局，34 胜 26 负。外部模型的正式成绩仍待收卷后实测。批量比赛的模拟校验值以 `ef60870d7041` 开头，不能用代码提交号代替。

### 0.32.5 的交接要点

- **裁判和比赛记录**　先看[运行与复核说明](docs/COMPETITION.md)和[统计与局限](docs/reports/referee-v325.md)。在「赛事中心 → 裁判试赛」换座两局，或在「赛果与规则」导入一份 `.sortie.json`。R1 只用于裁判赛和陪练，普通对局继续按原规则。加时判定、座位积分、错误归责、半组不计分有独立测试。裁判记录只读。试赛参数尚未正式冻结。
- **45 分钟试写**　主办人与选手必须分开。`npm.cmd run coach` 仅在本机 4186 提供界鸥、烛尾、驰笺、两条固定航线与自对战。`npm.cmd run pilot-kit -- "../新目录"` 生成三个参赛文件，勿把主仓库发给选手。不要访问参赛者的工作进度或覆盖其目录。交卷后再用 `tools/试赛.cmd` 或 `node tools/qualify.mjs 文件.pilot.js` 在五名其他王牌和六图上换座试飞。计时和封存由主办方负责。
- **推力与诱饵**　实战和暂停面板分别显示动力舱耐久、同条件可用常规推力，耐久 0 时标为应急推力 30%。未改动力曲线。当前六种来弹均受短暂诱饵影响，继续按游戏几何接触结算。武器和诱饵机制未改。[对照报告](docs/reports/referee-v325.md#decoys)中 3,378 次完整释放对照，2,235 次将命中变为落空。长空在共同的防御逻辑下几乎只消耗诱饵。下一轮先试防御时机与飞行路线的关系，别用当前数据直接设定真人命中率。
- **归档**　正式比赛另存原交卷、赛程、记录、运行环境与原离线网页。主机侧使用 `node tools/referee.mjs --verify=目录` 复核。选手文件校验值和记录摘要不能证明发布者身份。不要把真实交卷、比赛目录、赛程编号、个人歌单或本地输出加入公开提交。

### 前两版保留的基线

- **0.32.4**　主菜单增加独立名册。五名初代保留，现役五人重做驾驶与武器运用，新增孤针、回声和并锋。点「观看代表战」看实战，Tab 换机，T 接管作为练习，Esc 可从头挑战当前王牌。AI 对决支持另一位王牌、夜枭或已保存的程序 A。内置王牌接管后恢复决策历史，用户程序仍会重新加载。

- **对照结果**　首批原五人 480 场换边内战，从初代 25 场接触、146 场到时变为现役 0 场接触、12 场到时。同样 720 场对夜枭，从 445 胜升至 638 胜。新旧同名互飞另有一次接触。共用程序的内战不代表真人难度，后续看[完整赛程与限制](docs/reports/aces-v32-4.md)。
- **0.32.4 历史参照**　八人内战主样本 5,376 场，93 场到时，29 场末段无伤，0 场空中接触，1 场触地。可归属伤害中导弹占 55.2%，主武器加吊舱占 44.8%。长空 8,918 次发射直接命中 26 次，来袭时对手用了 8,845 次诱饵。试验换掉一枚长空会改变后续的锁定和交会，别用这一项直接调整威力。先引入不同防御习惯，复查回声对驰笺、并锋两个极端对位。见[对位胜率图](docs/reports/aces-v32-4.svg)与[数据](docs/reports/aces-v32-4.json)。
- **0.32.2**　高空改平、持续跟瞄和避碰。四种主武器有不同的有效窗口，重新分配挂载的占位收益。双岚默认跟主炮联动，按 4 切换。两仓有独立冷却、预瞄、声源和弹道。程序用 `pod` 请求开关，`gun` 一直是主武器。详见 [BOT.md](BOT.md)。
- **0.32.3**　游隼和夜枭从实际局面选择挂载和开火节奏。赛后「机况走势」旁增加「武器明细」，核对双方有效伤害、近炸、接管前弹药和无法归属的合击。五机自由整备仍在测试，规则未冻结。
- **什么会影响旧录像**　八格拟真局的重击改变真实姿态。接触当步记录位置，后续飞行根据转动速度继续，不改写鼠标指向。旧链接会重算交锋与赛果。要复现历史结果请使用对应提交、开局、程序和操控记录。
- **验证入口**　Node.js 24，运行 `npm.cmd run check`、`npm.cmd test` 和 `npm.cmd run build`。用 `node tools/duel.mjs ace:needle ace:forge 2 --map=coast` 验证导出整备与座位交换。用 `tools/challenge-review.mjs` 复测大样本，[命令和已知限制](docs/reports/aces-v32-4.md)。其他评测见[实测与验收清单](docs/PLAYTESTS.md)。

[启动与更新](#接手后的前五分钟) · [从哪里改](#代码从哪里读起) · [已合入的改动](#已合入的改动) · [还没解决的事](#下一轮先看什么) · [可复制的交接语](#可直接交给新电脑上的-gpt)

目标是一场值得看、值得亲自重飞的 1 对 1。玩家能直接上手，高手能靠操控拉开差距，程序作者能用相同规则写出有个人风格的飞行员。以后可组织限时编程赛，让真人挑战同一位选手。优先验证单局体验，按证据决定取舍。详见[设计讨论纪要](docs/DECISIONS.md)和[制作规划](docs/PLAN.md)。

**换机时保留的按键约定**　取消玩家的一键左、右翻滚，按住 A / D 手动滚转。驾驶时 ← / → 默认空出，回放逐帧、菜单导航、手柄摇杆照常。旧键位中的两个废弃操作会被忽略，其他自定义键位保留。脚本的 `roll` 和演示航线仍可用。

**换机范围**　Git 包括源码、锁定依赖版本的文件、离线构建需要的图像与材质、示例程序、测试、实机截图和报告。全新开发环境无需复制原机的 `node_modules/`、`dist/`、`.cache/`、`tmp/`、`versions/`。若要延续已开始的比赛，请私下保留对应的离线网页、已交卷的原文件、完整赛程与比赛记录。未保存的对局无法从 Git 找回。游戏构建及常规测试无需访问朋友的仓库或安装 C++ 工具。旧版本的完整开发快照和外部参考源码没有随本仓库迁移。

**浏览器数据**　机型、地图、键位、每位王牌的胜负记录和自行保存的程序仅存在原浏览器。切换本机网址、端口或文件路径时可能使用不同存储。要保留自编程序，请在原机用当时的地址打开「赛事中心 → 编写程序」，依次将程序 A、B 复制为本地文本文件。在新机粘贴并点「检验并保存」。也可在「裁判试赛」选自编程序并导出含整备的 `.pilot.js`。普通上局回放在刷新后消失，已保存的裁判记录可在对应版本重新打开。仓库内的 [示例程序](examples/) 可以直接用。

**本地内容**　两版共用[七首内置配乐与署名](assets/bgm-masters/README.md)。个人曲库、清单、原始音频和 `dist/personal.html` 只留在获准使用的本机。新机器运行标准版无需这些内容。浏览器里导入的本地音频也不会随 Git 同步。

**后台测试静音，交付回放保留声音。** 开发中不向用户扬声器播放测试声音，不采集系统音频，不改变用户音量。优先用 `node tools/voice-audit.mjs` 生成独立的 `.cache/voice-audit.html`，浏览器打开后只在内存中检测。助手自行测试时用 [静音入口](http://127.0.0.1:4179/?silent=1)，其他测试地址也加 `silent=1`。发给玩家的回放用普通入口，保留原有局次、视角和帧号。首次点击播放或按键后按玩家设置发声。

## 接手后的前五分钟

**全新电脑**　先安装 Git 和 Node.js 24，在准备存放项目的目录运行下面的两行命令。已有本地副本时跳过克隆。

```powershell
git clone https://github.com/NFElvis/aerial-arena.git
Set-Location aerial-arena
```

**已有副本**　先在仓库根目录检查 `git status -sb`、`git remote -v` 和 `git branch -vv`。确认远端是 `NFElvis/aerial-arena`。工作区干净、当前开发成果已保留时，切换到主分支并更新。

```powershell
git fetch origin main
git switch main
git merge --ff-only origin/main
git log -1 --oneline
```

`--ff-only` 只允许直接接上已有提交。如果分支分叉，查看 `git log --oneline --left-right HEAD...origin/main`，保留本地提交再判断。正常开发从最新 `main` 开始。专门复现历史问题时按上表核对代码提交和模拟校验值。

在含有 `package.json` 的仓库根目录运行下列命令。使用 Node.js 24，其他系统把 `npm.cmd` 换成 `npm`。首次安装需要联网，已有目录运行 `npm ci` 会重建依赖目录。

```powershell
git status -sb
git log -1 --oneline
node -v
node -p "require('./package.json').version"
npm.cmd ci
npm.cmd run check
npm.cmd test
npm.cmd run build
npm.cmd start
```

1. 确认 Node.js 为 24 系列。浏览器标签标题应显示 0.35.1。终端出现 `AERIAL ARENA http://127.0.0.1:4179/` 后，保持它运行。打开[静音大厅](http://127.0.0.1:4179/?silent=1)并核对版本。玩家想直接试玩，可在 Windows 首次克隆后双击 [启动苍穹竞技场.cmd](启动苍穹竞技场.cmd)。
2. 服务提供 `dist/index.html`。修改源码后在另一终端运行 `npm.cmd run build` 并刷新。双击启动器遇到已有构建会复用它，根目录的 `index.html` 只是模板。遇到连接被拒绝或 4179 已被占用，请看 [README 排错表](README.md#验证与排错)。
3. 从[隼影自由飞行](http://127.0.0.1:4179/?silent=1&fly=free&jet=falcon)测微调、水平横拉、反打和斜下拖动。再打开[左翼失效](http://127.0.0.1:4179/?silent=1&tour=coast&route=leftWing&physics=realistic&frame=325)，检查局部烟迹并按 T 接管。在[双机观战](http://127.0.0.1:4179/?silent=1&watch=duel&physics=realistic&map=pillars&jet=falcon&red_jet=volt)里按 2 切换全局、Tab 换机、T 接管。
4. 无需打开浏览器就能复查输入和程序对战。第一条应报告 `total: 1280`，第二条应完成两局并交换位置。修改飞行、控制或镜头后还要在真实浏览器复查。

```powershell
node tools/pointer-run.mjs --full
npm.cmd run duel -- examples/pilot.js examples/rival.js 2 --map=pillars --physics=realistic
```

### 五分钟内值得核对的场景

在仓库根目录的另一个 PowerShell 窗口运行下面三行。首行新建试赛目录，后两行显示成绩并复核落盘文件。六图各换座一次应有 12 局完成，`pending`（待补赛）为 0，复核时 `verified`（通过场数）为 12。

```powershell
$trial = node tools/referee.mjs ace:shear ace:needle --maps=all --pairs=1 --key=45c27d92668efcf0568a0908cc9a02db | ConvertFrom-Json
$trial | Select-Object dir, scored, pending, players
node tools/referee.mjs "--verify=$($trial.dir)"
```

这个公开编号只作验收。独立参赛需要另外的未公开开局。陪练服务按需在另一个终端运行，`node tools/pilot-kit/arena.cjs --check` 应显示 `0.35.1 arena-1v1-r3 gull wick post`。仅游玩或看录像无需启动陪练。

下表保留早期版本的开发者检查点，当前数据先看[本版验收](docs/PLAYTESTS.md)。发给玩家时移除 `silent=1`。开局链接会按当前代码重算。长期保存比赛时应另存输入和版本，单靠开局编号无法保证跨版本复现。

先看[开发用加时判例](http://127.0.0.1:4179/?silent=1&watch=ruling&frame=8999&view=pair)。按 →，初代礁钟 14% 对初代驰笺 4%，时间应进入加时。点击「返回试赛」，核对判罚，另选两位王牌试赛。普通对战不加时。

| 打开场景 | 历史验收点，旧局次以 0.32.1 为准 |
| --- | --- |
| [扫射造成重创](http://127.0.0.1:4179/?silent=1&watch=duel&blue=hunter&red=hunter&seed=310&map=coast&jet=falcon&gun=classic&pack=RRMSLLNB&missile=comet&red_gun=classic&red_pack=MMMMSSLB&red_missile=standard&view=chase&frame=922&rate=0.5) | 第 922 步只显示「重创 · 机身」，下方没有损失数值或第二行说明。切换到座舱，再缩小窗口核对仪表 |
| [左翼中弹慢放](http://127.0.0.1:4179/?silent=1&watch=duel&blue=hunter&red=hunter&seed=456&map=coast&jet=falcon&gun=classic&pack=MMMMSSLB&missile=standard&red_gun=classic&red_pack=MMMMSSLB&red_missile=standard&view=chase&at=42.63&rate=0.25&clean=1) | 先看左翼火星、烟迹和下沉。按 H 恢复界面，倒回第 2585 步前，确认没有提前出现的破口或碎片。其余部位见[四段回放](docs/reports/flight-v32-1.md#关闭文字看受击) |
| [熔火环礁翻盘战报](http://127.0.0.1:4179/?silent=1&watch=duel&report=1&map=caldera&jet=volt&red_jet=wisp&blue=hunter&red=hunter&seed=10) · [最后七秒](http://127.0.0.1:4179/?silent=1&watch=duel&map=caldera&jet=volt&red_jet=wisp&blue=hunter&red=hunter&seed=10&frame=4892&view=pair) | 第 2604 步蓝方逐电 10%、红方飞萤 76%。点「蓝方最大劣势」从事件前三秒同框回看。按 T 接管，Esc 暂停后选「回看原局」。原局第 5312 步蓝方以 10% 对 0% 获胜 |
| [云岬群岛到时战报](http://127.0.0.1:4179/?silent=1&watch=duel&report=1&map=coast&jet=falcon&red_jet=falcon&pack=MMSLFFBB&red_pack=MMSLFFBB&blue=rookie&red=rookie&seed=0) | 两架隼影都用长航整备，02:30 蓝方 36%、红方 30%。点曲线定位。选中曲线后，左右键逐秒，Shift 加左右键逐帧，回车回看 |
| [叠羽双发](http://127.0.0.1:4179/?silent=1&watch=duel&blue=hunter&red=hunter&seed=346&map=caldera&jet=falcon&gun=classic&pack=DDDDMSNB&missile=twin&red_gun=classic&red_pack=MMMMSSLB&red_missile=standard&view=trail&frame=756&rate=0.5) | 两次离架相隔 22 步，中间按 T 接管后应继续第二拍。原局第 838 步已双中，接管后的命中结果按新姿态独立计算 |
| [过载视野](http://127.0.0.1:4179/?silent=1&fly=free&map=coast&jet=falcon) | 打开设置中的「过载视野」，用追尾或座舱视角持续按 S 拉起，松杆后恢复。仅验证本人驾驶，观战、回放和盲飞不显示黑视 |
| [键位设置](http://127.0.0.1:4179/?silent=1&settings=keys) | 「飞行操控」中仅有手动左右滚转。「观战与回放」保留上一帧和下一帧 |
| [边界提醒演示](http://127.0.0.1:4179/?silent=1&tour=coast&route=boundary&physics=realistic&frame=457) | 第 457 帧前方约 3.13 公里、约 10 秒。继续播放依次核对预警、转向提示、越界与回场 |
| [双岚整备](http://127.0.0.1:4179/?silent=1&hangar=arms&pack=PPMMSSSS) | 编辑后试飞不改已保存方案。确认后再开局核对数量。驾驶 Tab 换组、4 开关双岚联动，观战 Tab 换机 |

## 当前成果与限制

| 要确认的事 | 当前状态 |
| --- | --- |
| 游戏目标 | 浏览器里直接飞、看两名程序飞行员对战、回放中按 T 接管。新手能上手，高手能靠练习拉开差距。先做好单场 1 对 1 |
| 样机 | A-01 隼影作为参照，五机均有独立性能档案，已在统一的驾驶基础上区分速度、转向与滚转时机 |
| 正常入口 | 自由飞行、开始对战、王牌挑战、赛事中心、战机整备、选择地图。程序 A/B 在「赛事中心 → 编写程序」。双机观战或回放才用 2 看全局 |
| 最新实测 | [旅者评测](docs/reports/voyager-pr21.md) · [0.35.1 八人联赛与五机](docs/reports/falcon-v351.md) · [0.35.0 九人换座](docs/reports/aces-v350.md) · [0.35.0 地形与机型](docs/reports/terrain-v350.md) · [0.34.0 战术和比赛复核](docs/reports/tactics-v340.md) · [维港与首局性能](docs/reports/harbour-v340.md) · [导弹攻防](docs/reports/defense-v330.md) · [验收和复跑](docs/PLAYTESTS.md) |
| 仍待验证 | 实体手机锁方向与多指体验、真人连续观看终场的节奏、穿云和近地镜头遮挡、实体手柄与前台持续锁鼠。重点复查满油门反打、低空辅助和真人接管 |
| 比赛判定 | R4 裁判赛和陪练支持选择性加时。普通对局仍按原有时限结算。裁判原局只读，普通观战可按 T 接管 |
| 尚未实装 | 联机、云存档、外部模型的操作系统级隔离、对局进行中的整翼脱落与后续飞行模拟。0.29.0 已能在终场显示单翼折断 |

**五机和空域**　六张地图水平半径均为 8,200 米，高度上限 4,400 米。霓湾新城对战在海拔 244 到 381 米之间入场，自由试飞从原先的 590 米起飞。三名内置飞行员按规则决策。让行与改线意图分别保存在各自的快照里，接管时清除。自编程序可用 `pointer` 指向，详见 [BOT.md](BOT.md)。

**整备和存储**　五机共用八格，主武器单选。初始配置保存在 `pack`，当前库存保存在 `stock`。重试读取 `setupOf`，接管复制当时快照。新版用浏览器的 `aa1.setup31` 保存机型、挂载和地图，不迁移旧整备。只给与旧默认示例相同的栏位展示新示例，用户修改过的源码保留。参见 [0.31.0 评测](docs/reports/flight-v31.md)。

**外部贡献**　[#7](https://github.com/NFElvis/aerial-arena/pull/7) 从 0.26.0 分出。0.31.0 参考 `dd6828f` 的分类、脉冲选项与分组比较方法，重写了整备和计分，保留当前的五机驾驶、观战和回放。评测使用个人程序、内置电脑和真人三类证据，不能互相替代。

**飞行规则**　大厅和普通对战链接、`tools/duel.mjs` 使用 `matchSetup` 的拟真默认值。底层 `create` 直接调用时保留旧规则，新测试优先用 `matchSetup()` 或显式传入 `{physics:'realistic'}`。旧版样片与指定经典规则的测试单独看。游戏画面、无画面对局和接管共用固定步长模拟。

## 已合入的改动

下表追踪 0.32.1 合入的四项贡献及其后续变化。当前的试赛规则以[试赛手册](docs/COMPETITION.md)为准。

| 合并请求与来源 | 用途 | 当前范围 |
| --- | --- | --- |
| [#11 飞行员文件](https://github.com/NFElvis/aerial-arena/pull/11) · `4ae2916` | [命令行](BOT.md)读取身份、整备与文件指纹，换边时跟随程序 | 初代样例声明 0.31.1，可用于普通练习。0.32.5 的「裁判试赛」支持网页导入、预览和导出，正式试赛要求匹配的版本及规则。身份为作者自填 |
| [#9 比赛算力预算](https://github.com/NFElvis/aerial-arena/pull/9) · `5e044da` | 将程序超限与宿主运行异常分开记录 | R1 启用解释器计数，普通网页对局保持原行为。[最初的额度试验](docs/reports/brain-budget.md)保留作对照。见[比赛讨论 #8](https://github.com/NFElvis/aerial-arena/issues/8) |
| [#10 手柄操作](https://github.com/NFElvis/aerial-arena/pull/10) · `04fcad0` | 大厅、整备、飞行、暂停和赛后导航 | L3 + R3 同按释放诱饵，按住不连发。单挑短按 Y 仅提示，长按观察。起飞说明移到下方，实体设备仍需复查 |
| [#12 十三名飞行员](https://github.com/NFElvis/aerial-arena/pull/12) · `72d7e0c` | 八个测试程序和[五名王牌](docs/reports/aces.md) | [观看界鸥](http://127.0.0.1:4179/?watch=aces&pilot=falcon&seed=7193&map=coast&frame=870&view=pair)，按 Tab 切到红方再按 T 挑战。常规难度仍为三档。初代文件用于对照，内置王牌接管在 0.32.4 恢复历史决策 |

首次复验用 `node tools/duel.mjs examples/aces/falcon.pilot.js examples/aces/volt.pilot.js 2 --map=coast`。检查两名飞行员的身份、整备、指纹及换边。历史评测使用的规则版本可能与当前不同，不能按旧胜率承诺强度。

## 下一轮先看什么

**独立开发体验优先。** 先按[主办说明](docs/INVITATION.md)检验选手视角的时间分配、守密和复盘体验。保留首轮完整公开录像和固定首版陪练。`--trace` 与完整录像在赛后开放，不能把全知位置注入正在飞的驾驶程序。

**真人试玩的待办。** 从界鸥第 18 秒和旅者第 14 秒接管，比较提早让出炮线和继续抢攻的差别。复核[统一装备与自带装备的差异](docs/reports/falcon-v351.md)。不根据某个驾驶员的名次直接改机体。独立选手与普通挑战名册分开看，后续方案参见[制作规划](docs/PLAN.md)。

**并行关注**

1. **验证高手防御的代价。** 分开看真人在满油门、低速、迎头和追尾时能否读懂来弹。记录首轮受损、同局重飞、失去开火角度和重新瞄准的时间。对长空尤其要比较抢射和让出准线两种选择。已看到部分王牌延后诱饵几乎能全躲，不能据此给所有武器一起加追踪。见[对照和限制](docs/reports/defense-v330.md)。
2. **复核旧试赛时。** 旧测试限时 45 分钟，参赛者只拿同版选手包。收到原件后在未公开的独立开局跑 60 局。按对手、地图和座位复查违规、双方无损、相撞、逆转和加时。已经开赛的旧组继续用原引擎。重点看回声、礁钟之间的差异是否会在其他作者的驾驶程序上重现。

### 其他待验证项目

2. **区分整备和驾驶。** 固定同一架飞机，分别用擅长该武器的自编程序、游戏飞行员和真人对照。把擅长近距跟瞄的打法与远距抢先手的打法互换装备。先查谁真正利用了自己的优势。
3. **追查残余僵局和机型差异。** 重点看后半程导弹耗尽、只剩长空的近距离追逐、苍鲸的重载转向和夜枭驾驶隼影时的明显优势。保留霜脊峡湾 117 号和云岬群岛 1653 号难度对照作为一次触地和一次擦碰的检查入口。分开记录接触、击毁、满血到时和最后 30 秒无伤害。对比同开局换边，再换一批地图与程序复查。
4. **补真人验收。** 关闭命中提示辨认受损侧，复查满油门反打、五点钟斜下指向、长时间锁鼠和受击后的可控性。声音只做过离线信号验证，真实耳机听辨、实体手柄与手机操控仍需另测。

<a id="controls"></a>
## 需要保留的操控行为

这些细节来自先前多轮试玩修正。改控制或镜头后尤其要回归验证。

- [手机横屏驾驶](docs/PLAYING.md#手机横屏驾驶)使用 [方向控制](src/landscape.ts) 和 [独立触点](src/touchFlight.ts)。用触控模拟或真机测试，单独缩小桌面浏览器不会触发横屏限制。横屏时滑杆保持预设，按住「加速」临时推满，拖屏环视不能改变航迹。竖屏时暂停真人飞行，冻结回放时间，清除旧触点。
- W 俯冲，S 拉起，俯仰按当前机身坐标计算。倒飞、接近竖直和连续翻滚时都要检查。
- 鼠标指向影响飞行目标，追尾镜头跟机身。按住 C 可环视。俯仰或偏航键接管时允许观察，单独 A/D 滚转不应进入环视。大角度横拖时，指向圆和连线应保持一致。
- 默认键位由 `src/bindings.ts` 定义，`src/keyEditor.ts` 生成操作说明。手动滚转与自由观察互不抢占。方向键重新绑定后按实际键位执行，回放的逐帧绑定独立。
- 追尾视角从五点横扫到七点时，若仍在压右侧机翼且白圈从下方跨过机头，就接着顺时针滚。镜像动作反向。平飞反打、上半圈、小修正和已经追上白圈后重新横拉应单独检查。`skyTarget` 标明固定在天空中的目标。反复发送相对机头的误差没有鼠标轨迹，不能据此判定横扫。`cursorSweep` 和 `cursorPass` 要随回放保留，改平、直接操控与地面保护接管时要清除。
- 隼影的 Q/E、肩键和程序显式偏航共用飞行响应。短踩时机头先动、实际航迹随后变化，纯鼠标不重复叠加。键盘推杆后立即大幅反向指向，辅助操纵可在现有行程内短暂调用脚舵，显式按键优先。青色标记按速度方向投影。检查尾翼受损、高速反打和左右对称。
- 滚轮每格改变 5 个百分点并保持油门。按住 Shift 或深按右扳机，实际油门达到显示精度的 100% 后请求加力。临时覆盖期间 `savedLever` 保存滚轮档位，回放接管也要恢复。程序的原生推力指令保持原有语义。
- 键盘 T 和手柄长按 Y 只观察可见对手。真人驾驶已移除自动追敌。默认 R 装填主武器，B 空出。旧默认布局自动迁移，自定义 R 与装填键优先保留。拟真局的可见距离随云量变化。手柄不自动抢控制权，失联暂停，恢复时先回中。无标准设备时保留键鼠。
- 驾驶时 V 循环切换镜头，T 按住观察或开启「点按保持目标视角」。观战与回放用 T 接管。移除原来的 T 缓转，旧版「看向机身」默认留空，可改绑。旧存档只更新原默认键。调试三键冲突先打开[组合测试](http://127.0.0.1:4179/?silent=1&settings=keys)，不要据模拟输入推断实体键盘。
- 鼠标锁定依赖浏览器允许。L 或右上角按钮可重试，Esc 释放并暂停。窗口内首次定位可以用一次左键，移到中心已经激活后不再拦截左键。切出窗口再回来时要检查按键是否残留。
- 俯仰、倒飞和回放期间保留速度、高度、油门等仪表。首次使用默认开启主武器预瞄，保留玩家已有开关。预瞄只画标记。俯视画面中检查模型、航迹、标签和选中目标是否一致。
- 自编脚本、电脑飞行员和玩家共用模拟。程序接口见 [BOT.md](BOT.md)。游戏设置和工坊脚本由浏览器 `localStorage`（按地址隔离的本机存储）保存，键名前缀为 `aa1.`，两份代码是 `code0` 和 `code1`。换电脑不能从 Git 恢复浏览器里未导出的内容。
- 玩家要求油门、速度、高度、过载仪表的位置保持固定，白圈、对手与预瞄标记不挤动它们。优先让引导虚线在数字后方断开，在空白处安排对手机名。

## 代码从哪里读起

`src/contestRules.ts` 维护计时、有效命中与得分，`src/contest.ts` 处理选手和程序执行，`src/contestView.ts` 与 `src/programAction.ts` 限定可见量与操作。`src/contestSeries.ts` 负责换座和积分。`src/sortie.ts` 记录操作并核对每秒校验帧，`src/contestPanel.ts` 提供网页入口。`tools/referee.mjs` 和 `tools/qualify.mjs` 是主办方工具。改模拟代码前保留原构建，修改判例依赖后检查 `tools/court-example.mjs` 仍能生成符合说明的真实对局。

`src/main.ts` 的 `start` 负责创建场景和对局，`advance` 推进固定步长，`draw` 将插值结果交给视图、仪表和音效。模拟以每秒 60 步运行。`BRAIN=6` 表示每 6 步请求一次电脑决策。回放使用已保存的 `Match` 快照，接管从选中帧开启后续对局。自由飞行保留最近 180 秒的帧。

| 任务 | 先读的文件 | 建议验证 |
| --- | --- | --- |
| 入场、弯道地形与战报 | `src/approaches.ts`、`terrainFan.ts`、`terrainBreak.ts`、`arenaPicker.ts`、`contest.ts` | `tests/approaches.test.mjs`、`tests/terrain-break.test.mjs`，检查换座和丢失视野 |
| 霓湾新城地形、街区与遮挡 | `src/victoria/`、`terrain.ts`、`realismCity.ts`、`harbourFront.ts`、`world.ts` | `tests/harbour.test.mjs`、`tests/sight.test.mjs`、`tests/realismSettlement.test.mjs` |
| 接管与追击复盘 | `src/aceReplay.ts`、`aceMatch.ts`、`pursuit.ts`、`chapters.ts`、`debrief.ts`、`main.ts` | `tests/ace-drills.test.mjs`、`tests/pursuit.test.mjs`、`tests/challengers.test.mjs` |
| 首局绘制与加时判例 | `src/view.ts`、`atmosphere.ts`、`effects.ts`、`tools/court-example.mjs`、`src/aero.ts` | `tests/combat-warmup.test.mjs`、`tests/court-example.test.mjs`、`tests/body.test.mjs`，加上真实浏览器回放 |
| 机型驾驶、改线与空域 | `src/fleetPilot.ts`、`pilotProfile.ts`、`core.ts`、`boundary.ts`、`sight.ts` | `tests/flight-v311.test.mjs`、`pilot-styles.test.mjs`、`boundary.test.mjs`，搭配 `tools/pilot-style-review.mjs` |
| 八格整备 | `src/payload.ts`、`stores.ts`、`packEditor.ts`、`catalog.ts`、`loadout.ts`、`preparation.ts` | `tests/payload.test.mjs`、`parking.test.mjs`，换边比较用 `tools/pack-review.mjs` |
| 赛后复盘与接管 | `src/debrief.ts`、`debrief.css`、`main.ts`。接管用 `takenAt` 限定统计起点 | `tests/debrief.test.mjs`。按事件回看、按曲线定位、返回原局后再核对分段成绩 |
| 玩家键位 | `src/bindings.ts`、`keyEditor.ts`、`controls.ts`、`main.ts` | `tests/steering.test.mjs`、`controls.test.mjs`、`gamepad.test.mjs` |
| 鼠标指向与飞行动力 | `src/steering.ts` 的 `SkyCursor`、`aero.ts` 的 `aimRequest` 与 `instructor`、`airdata.ts`、`rigidBody.ts` | `tests/falcon.test.mjs`、`lower-turn.test.mjs`、`coordination.test.mjs`、`rigid-body.test.mjs`、`realistic.test.mjs` |
| 命中记录和机体反应 | `src/projectiles.ts` 记录接触位置，`core.ts`、`damage.ts` 结算，`impactResponse.ts` 写入角速度与烧痕位置，`hitFeedback.ts`、`duelHud.ts` 生成单行提示 | `tests/impact-response.test.mjs`、`hit-feedback.test.mjs`、`condition.test.mjs`。用同一组输入对比完好机和受损机 |
| 烟迹、烧痕和黑视 | `src/effects.ts`、`jet.ts`、`skinWear.ts`、`view.ts`、`loadVision.ts`、`hud.ts` | `tests/falcon.test.mjs`、`flaps.test.mjs`。前后拖动录像，确认烟迹和烧痕不会提前出现 |
| 开火与受击声音 | `src/weaponAudio.ts`、`weaponMix.ts`、`impactAudio.ts`、`strikeAudio.ts`、`sound.ts` | `tests/weapon-audio.test.mjs`、`flight-audio.test.mjs`。运行 `node tools/voice-audit.mjs`，静音打开生成的 `.cache/voice-audit.html` 查看 62 项检查 |
| 挂载节奏和追弹 | `src/armament.ts`、`payload.ts`、`stores.ts`、`projectiles.ts`、`trailView.ts` | `tests/armament32.test.mjs`、`tools/stores-review.mjs`。核对叠羽两拍之间的接管、切换和库存 |
| 控制与镜头 | `src/controls.ts`、`steering.ts`、`mouseLock.ts`、`chase.ts`、`ride.ts`、`bindings.ts` | `tests/controls.test.mjs`、`steering.test.mjs`、`body.test.mjs`、`ride.test.mjs`，另用独立浏览器实测 |
| 终场回放 | `src/duelEnd.ts` 取时间，`finishStory.ts` 选镜头，`finaleCamera.ts` 取景，`aftermath.ts`、`wreckage.ts`、`effects.ts` 绘制出局后的姿态和烟迹 | `tests/finish-story.test.mjs`、`duel-presentation.test.mjs`、`finale-camera.test.mjs`，复查片尾回拨和切换视角 |
| 双机接触 | `src/separation.ts`、`core.ts`、`interpolate.ts` | `tests/airframe-contact.test.mjs`，检查轻擦、正撞、分离后再次接触和回放接管 |
| 模拟、状态、可重放性 | `src/core.ts` 的 `create / sense / bot / step / clone`，再看 `interpolate.ts`、`chapters.ts`、`exhibition.ts` | `tests/core.test.mjs`、`flight.test.mjs`、`contact.test.mjs`，同一开局和帧号对比 |
| 机型和可视外观 | `src/fleet.ts`、`jet.ts`、`airframe.ts`、`sculpt.ts`、`variants.ts`、`finish.ts`、`surfaces.ts`、`distant.ts` | `tests/fleet.test.mjs`、`surfaces.test.mjs`，机库与飞行各看一次 |
| 近地环境、光照、性能 | `src/view.ts`、`world.ts`、`radiance.ts`、`atmosphere.ts`、`weather.ts`、`littoral.ts`、`budget.ts` | `tests/atmosphere.test.mjs`、`lowpass.test.mjs`、`coast.test.mjs`，同机同航线比较 |
| 地图、电脑避障 | `src/catalog.ts`、`regions.ts`、`terrain.ts`、`pillars.ts`、`valley.ts`、`contours.ts`、`tour.ts` | `tests/pillars.test.mjs`、`content.test.mjs`、`overhead.test.mjs`，`node tools/valley.mjs` |
| 王牌挑战 | `src/challengers.ts` 维护名册和装备，`examples/challenge/flight.template.js` 写常驻决策，`examples/challengers/voyager.pilot.js` 是独立竞技程序，`aceBay.ts` 控制机库，`acePaint.ts` 画徽记，`aceReplay.ts` 解析链接，`aceMatch.ts` 处理战绩与历史 | `tests/challengers.test.mjs`、`tests/ace-regressions.test.mjs` 和 `tools/challenge-review.mjs`。改动飞行或武器后复核固定开局 |
| 程序工坊 | `src/runtime.ts`、`worker.ts`、`brain.ts`、`legacy.ts`、`tools/duel.mjs` | 在网页验证和保存示例，再从命令行执行两局 |

表中省略了同目录内重复的路径前缀。单个测试文件可直接运行，例如 `node --test tests/pillars.test.mjs`。

### 修改时容易漏掉的地方

- `src/view.ts`、`hud.ts` 和镜头只消费状态。需要跨帧保留的新数据，应同时检查初始值、快照、插值、回放和接管。不要让渲染帧率决定飞行结果。
- 地图标识的顺序会影响 `world.ts` 的色调数组和 `palettes.ts` 的着色器编号。新增地图还要核对天气、试飞、缩略图、俯视上限和所有机型的净空。`tools/build.mjs` 按地图名读取预览图。
- 峰林近景网格与碰撞共享三角形。`src/pillars.ts` 缓存峰体高度并按区域查找。`src/contours.ts` 的小地图复用较粗的高度数据，只作方向参考。遮挡后主画面和程序失去对手的实时运动信息。最后坐标在 `lastSeen` 中冻结 4 秒，小地图用虚线圈表示。`target` 此时指向最后坐标。
- 构建把图像、示例、样式、脚本线程和运行环境全部写入 `dist/index.html`。新增资源时检查离线打开能否正常工作。`tools/serve.mjs` 提供 `/` 和 `/index.html`，按本机清单处理 `/flight-music/` 请求，不会单独提供 `assets/` 路径。
- `tools/soundcheck.mjs` 是可选的离线混音工具，额外依赖和安装命令在文件开头。它从隼影时速 1000 公里的平飞开始，写出 `.cache/soundcheck.wav`，不接入播放设备，普通构建和测试不需要运行。
- 网页标题和大厅的版本由 `tools/build.mjs` 从 `package.json` 读取。发布新版本时同步核对包锁与引擎版本，检查对规则指纹和参赛文件的影响。自动化测试放 `tests/`，版本记录和实机媒体分别放 `docs/reports/`、`docs/media/`。
- `tests/fixtures/flight-v310.json` 保留部分旧局状态，`endings-v310.json` 保留旧终场动作和镜头验证输入。改驾驶逻辑时要同时跑旧片段和整局，不能只靠某个开局的旧赢家判断镜头是否正确。

## 可直接交给新电脑上的 GPT

> 请接手原创网页 3D 空战游戏[苍穹竞技场](https://github.com/NFElvis/aerial-arena)。先保留本机改动，核对 GitHub 主分支、待审提案和问题。读 AGENTS.md、HANDOFF.md 开头、docs/DECISIONS.md 和 docs/PLAN.md，按需查 README.md、BOT.md、docs/PLAYTESTS.md、docs/COMPETITION.md。恢复 Node.js 24 环境，跑类型检查、自动测试和单文件构建，启动本机 4179，核对大厅左上角的版本与提交号。后台验收静音，给我的试玩和回放保留正常声音。私人曲库、比赛原件和浏览器存档留在本机。当前交接为 0.35.2 与文件赛 06。请先看 tools/duet/README.md 和 docs/reports/season-0352.md，禁止代替选手开钟。

## 历史资料

以下保留早期测试、样片与想法，方便查旧问题。数据和建议对应各自版本，旧链接会在当前版本重新计算。

<details>
<summary>展开 0.30.6 及更早的进展、复查工具与美术候选</summary>

### 0.30 系列

**0.30.6 地图与天气**　调整了霜脊峡湾、云岬群岛与熔火环礁，见[六图实测与山坡分布图](docs/reports/flight-v30-6.md)。飞行规则与天气仍以 0.30.6 为比较基础。

**近云复查**　0.30.6 发布前第二轮调整只改绘制。先修放大网格，再去掉会粘在屏幕上的随机颗粒，保留风吹着云体移动的细节。见[同机位左右对照](docs/media/cloud-light-v306.png)。云岬横移、熔火逆光和霜脊低飞都要看。不要只看截图中心或只用特意钻云的试飞评估普通对局。

**观战**　0.30.5。[当前观战复测](http://127.0.0.1:4179/?watch=duel&physics=realistic&map=coast&jet=falcon&red_jet=falcon&blue=hunter&red=ace&seed=33&frame=3608&view=pair)可以在同一帧检查目标框、机况和命中反馈。`src/reviewInterface.ts` 管 13 项观战显示偏好和五档双向调速。`src/hud.ts` 和 `src/mapHud.ts` 只在观战、回放时读取这些偏好。H 临时隐藏整套界面，不改选择，提示仅放在「界面」二级菜单。0.32.0 起由 `src/hitFeedback.ts` 记录实际损失、部位与伤情变化，`src/duelHud.ts` 按录制的游戏时间绘制单行战果和部位，不叠加扣点数字。详见[战果复测](docs/reports/flight-v32.md#命中反馈复测)。清理了未命中、脱险等事后文字，保留来袭告警、声音和统计数据。回放章节中的对应定位点保留，改名为「机动」。

**配乐**　0.30.5 把选曲、试听、连播、导入和移除合并到[大厅音乐栏](http://127.0.0.1:4179/?settings=music)。声音设置保留总开关、座舱语音和音效。`src/hangarMusic.ts` 管大厅控制与面板开合，`src/librarySettings.ts` 管共享曲目、战斗选曲和导入。沿用已有存储，无需重新导入。单曲与连播切换只改变播完时的行为。

**内置音乐**　0.30.4 从 `dot/bgm-20261216` 的 `842827e` 接入[四首开放配乐](assets/bgm-masters/README.md)。`tools/soundtrack.mjs` 核对原档后内嵌，`src/featuredMusic.ts` 定义分组和播放音量。打开[普通入口](http://127.0.0.1:4179/)，浏览器拦截时点击页面即可。右上角可恢复默认配乐。大厅单曲循环，三首战斗曲独立轮播，个人曲库保留在本机。[复测记录](docs/PLAYTESTS.md)。

**驾驶进度**　0.30.3 把三档飞行员的风格、五机操控特性和航线选择放在一起验证。见[对局实测](docs/reports/flight-v30-3.md)。普通档 1,440 局，近距离僵持 20 → 3，到时 39 → 25，机翼快速往复 10,476 → 7,099。用[新版 6% 机况逆转](http://127.0.0.1:4179/?watch=duel&physics=realistic&map=coast&jet=falcon&red_jet=falcon&blue=hunter&red=ace&seed=33&frame=3608&view=pair)复查 T 接管。移除了高过载时的急转耗速建议，保留机况与失速信息。

**上一轮**　0.30.1 统一五机三档的内置驾驶，0.30.2 加入机动襟翼、可选的过载视野和可接管的试飞。对照 [1,440 局普通跨机型实测](docs/reports/flight-v30-2.md)，相撞结束从 223 降到 1，同向空转从 134 降到 17，到时从 258 降到 39。普通、高档会短放襟翼。自编程序用 `flaps` 返回布尔值。正常飞行、试飞和程序都走相同的固定步长。收起襟翼时仍用 B1 的[飞行档案](docs/reports/flight-v30.json)做回归测试。

**复现**　[襟翼试飞](http://127.0.0.1:4179/?silent=1&tour=coast&route=flaps&frame=120)按 T 接管，再按 F 收回。默认 N 全屏，保留已有自定义项。镜头设置里关闭过载视野不改变驾驶。选图、整备、设置保留机库音乐进度，曲库试听暂时让出播放。个人曲库的曲名、出处和清单仅在本机 `music/`。不要提交个人录音或 `dist/personal.html`。旧版链接按当前驾驶重新演算，历史报告中给定帧的内容可能已经变化。

**驾驶后续候选**　复看[赤砂峡谷第 3,913 帧的擦碰](http://127.0.0.1:4179/?silent=1&watch=duel&physics=realistic&map=canyon&jet=volt&red_jet=orca&blue=ace&red=ace&seed=2235&frame=3830&view=pair)和长距离无进展的平局，再比较苍鲸和逆翎。`tools/fleet-review.mjs` 可按难度换边复跑，`tools/pilot-style-review.mjs` 只测同一情境下的机体驾驶差异。`tests/fixtures/flight-v302.json` 保留旧版已经进入险情的飞行状态。不要为追求零事故关闭机体碰撞。

**入口**　[静音盲飞](http://127.0.0.1:4179/?blind=1&silent=1)按 Esc 猜机型。观战按 C 打开完整视角选单。[隼影和逐电](http://127.0.0.1:4179/?silent=1&watch=duel&physics=realistic&map=coast&jet=falcon&red_jet=volt&blue=hunter&red=hunter&seed=5&frame=1704&view=pair)以第 1,704 帧查看两机受损后继续飞行。旧版[战损图](docs/reports/flight-v30.md#wear)保留作美术参照。

### 0.27 至 0.29 的历史记录

| 从 0.26.0 接手后 | 玩家能看到的变化 | 复查记录 |
| --- | --- | --- |
| [0.27.0 · 6eedab1](https://github.com/NFElvis/aerial-arena/commit/6eedab1d001665e5a240b56ff0a25231c15bdfc3) | 观战和回放按 C 直接选视角，可拖动观察。主界面与战斗独立选曲。设置里补全四种操控说明。 | [镜头、音乐与设置](docs/reports/flight-v27.md) |
| [0.28.0 · 36ffc21](https://github.com/NFElvis/aerial-arena/commit/36ffc21cec1a562d189f59c2e9a63d47feb90c8e) | 两机擦碰按部位受损，正撞可能同时出局。重算部分老对局会改变胜负或剩余机况。 | [空中碰撞](docs/reports/flight-v28.md) |
| [0.29.0 · b8994d0](https://github.com/NFElvis/aerial-arena/commit/b8994d090fff5f5c2d25ecdd2eabcd22518d11c4) | 终场新增胜方、出局方和随行。按对局记录选择滑坠、翻滚、带火下坠、单翼折断或解体。 | [七段对照和六张实机图](docs/reports/flight-v29.md) |

**接手顺序**　先按[启动步骤](#接手后的前五分钟)运行标准版，再看下表。发给玩家的回放链接去掉 `silent=1`，沿用游戏声音设置。下表是开发自测用的静音链接。玩家希望主制作人主动判断和验证，提出取舍，确有歧义再提问。

| 打开场景 | 确认结果 |
| --- | --- |
| [暮湾随行](http://127.0.0.1:4179/?silent=1&watch=duel&map=city&physics=realistic&seed=0&ending=1&shot=ride) | 按 C 依次选胜方、出局方和随行，应保持同一回放时刻。点「定格」停在出局瞬间，切回导播点「继续」，片尾显示红方剩余机况 100%。 |
| [单翼脱落](http://127.0.0.1:4179/?silent=1&watch=duel&map=fjord&physics=realistic&jet=wisp&red_jet=falcon&blue=hunter&red=hunter&seed=2&ending=1&shot=burst) | 前后拖动进度条。只有右翼单独飞离，回到接触之前机体恢复完整。 |
| [霜脊峡湾近距追击](http://127.0.0.1:4179/?silent=1&watch=duel&map=fjord&physics=realistic&seed=3&ending=1) | 从胜方身后看到接触，再切到对手翻滚。此局没有可随行的连续轨迹，菜单不显示「随行」。 |
| [雪山逆转](http://127.0.0.1:4179/?silent=1&watch=duel&map=fjord&physics=realistic&jet=wisp&red_jet=falcon&blue=ace&red=ace&seed=0&ending=1&shot=hero) | 红方曾落后 28 点，最后剩余机况 72%。只有该局记录中确实落后过至少 20 点才显示逆转。 |

**0.29.0 样片的限制**　七段样片来自电脑对局，不能代替真人连续对战的反馈。出局后的运动由最后一帧推演，只影响画面，不回写比赛结果或接管记录。普通游戏里的终场音效尚未做听感验收。个人曲库和离线包、七段静音样片及合辑留在原机，合辑路径为 `versions/0.29.0/replays/Aerial-Arena-0.29.0-Finales.mp4`。新电脑没有这些文件也能按上表重看游戏场景。

### 前两版与飞行复查

**0.28 复查**　[机鼻接触](http://127.0.0.1:4179/?silent=1&watch=duel&bump=head&ending=1&shot=contact)点「继续」看双方同时出局。[擦翼瞬间](http://127.0.0.1:4179/?silent=1&watch=duel&bump=wing&frame=181&view=observe)检查右翼损伤、机况与换机。旧版 1237 峡湾经典局在新规则下会碰撞，结局不同。保留原 0.27.0 归档。

**0.27 复查**　[定格之前](http://127.0.0.1:4179/?silent=1&watch=duel&map=coast&seed=1&physics=realistic&ending=1&shot=approach)点「定格」再按 C 选「观察」，拖动查看同一时刻。主动回看停在片尾，自动过场进入对局报告。整局回放原控制栏保留。主界面音乐与战斗音乐各自选曲和调音量。验收用静音入口和测试中的模拟播放器，主界面首次不会自行播放，私人曲目继续仅放在本机。

**操控、云层与接管**　[满油门斜拉中途接管](http://127.0.0.1:4179/?silent=1&tour=coast&route=diagonal&frame=66)按 T，让隼影保持原来的滚向接近白圈。用 `node tools/lower-turn.mjs --diagonal` 检查 600 组输入。[云层挡住视线的对局](http://127.0.0.1:4179/?watch=duel&physics=realistic&map=coast&jet=falcon&red_jet=falcon&blue=hunter&red=ace&seed=23&frame=2680)核对提示和最后位置。用[最后 8 秒](http://127.0.0.1:4179/?silent=1&watch=duel&physics=classic&map=fjord&seed=1237&frame=8520)接管，检查倒计时、机况比较和回看原局。单纯观看已保存的整场回放会停在末帧，过场由实战终局、报告按钮或对局链接中的 `ending=1` 触发。

[合并请求 #5](https://github.com/NFElvis/aerial-arena/pull/5) 已合入 `main`，合并提交为 `f95a6b6`，含 soyo174 的座舱修订 `fe5082d`。后续 0.24.0 补上回放栏避让、手动折叠和航迹描边。核对本机与远端时保留合并之后的改动。启动后先看[小窗口座舱](http://127.0.0.1:4179/?silent=1&tour=coast&route=boundary&physics=realistic&frame=360&view=cockpit)。用户要求暂时保留白圈靠近时仪表变淡的行为，`src/combinerHud.ts` 沿用原稿。手感复测继续使用下方航线。

**更早的版本**　0.23.1 的飞控和测试在 `f89db08`，基线为 [0.23.0 键鼠交接](docs/reports/flight-v23.md) 的 `4c1b998`。更早的 [0.22.6](docs/reports/flight-v22-6.md) 已在 `3cf8cc2` 和之前的提交中按 #1、#2、#4、#3 整合、修订四份提案。如果本机仍停在 0.22.5，先核对 `git status -sb`、`git branch -avv` 和 `git log -8 --oneline`，再按[同步步骤](#接手后的前五分钟)操作。

**连续滚转试飞**　打开[隼影下半圈转向](http://127.0.0.1:4179/?silent=1&tour=coast&route=clock)。18 秒内连续完成直拉五点、五点转七点和镜像动作。[第 430 帧](http://127.0.0.1:4179/?silent=1&tour=coast&route=clock&frame=430)右倾约 92°，横移前可按 T 接管。窗口模式先把鼠标放到画面中央。第 462 和 822 帧分别从相反方向越过倒飞。另测[键鼠交接](http://127.0.0.1:4179/?silent=1&tour=coast&route=handoff)的第 74、273、502、820 帧。驾驶时按住 T 观察对手，V 切换驾驶镜头。

**开发入口**　`node tools/lower-turn.mjs` 对照直拉与镜像横扫，追加 `--stress` 检查变速与抖动。`node tools/handoff-review.mjs` 跑原有固定组合，追加 `--stress` 单跑 6,400 组随机动作。`src/aero.ts` 管理机体姿态与交接，`src/controls.ts` 拆分按键和鼠标，`src/ride.ts` 和 `src/chase.ts` 仅管镜头。`src/sight.ts` 管理双方能读到的状态。旧自编程序请先看 [0.23.0 视野规则](BOT.md#visibility)。

### 0.22.5 基线与历史资料

1. **复现边界预警**　打开[边界试飞](http://127.0.0.1:4179/?silent=1&tour=coast&route=boundary&physics=realistic&frame=457)，检查距离约 3.13 公里、10 秒。第 803 帧进入临界，第 1043 帧越界。另用逐电试飞检查越界和交还操控。
2. **区分显示和飞行规则。** 0.22.5 当时的六图水平半径为 7000 米，高度上限为 3650 米。`src/boundary.ts` 以水平速度求直飞交点，`src/boundaryFence.ts` 在云雾之后绘制虚线，`src/hud.ts` 与 `src/mapHud.ts` 标出距离与圆弧。`src/core.ts` 的 `airspace` 仍决定何时接管和交还。调整提醒无需改飞行模型。重跑 `node --test tests/boundary.test.mjs tests/airspace.test.mjs`。
3. **保留本机资料。** `versions/0.22.5/` 在原机留有标准网页、个人离线网页及源码压缩包。新电脑按下文从源码重建标准版即可。个人音乐、收藏清单和浏览器本地偏好不随仓库转移。两套告警的 48 条成品已经在 `assets/cockpit-voice/`，构建无需 `vws/`、原始语音包或转换工具。
4. [外部试玩评审](docs/reports/review-2026-12-15.md)基于 0.22.3 试玩及 0.22.4 源码核对。仍可用作锁鼠、退出锁定和接管首帧的复测线索。

已从美术分支 `dot/art-audio-2026-12-15` 的 `d025252` 和 `61828bf` 选取美术、飞行音效、座舱语音和本地曲库，未接入三首程序生成配乐。构建使用的两份飞机录音位于 `assets/flight-audio/`。用户喜欢飞机和游戏，希望制作方能独立发现问题、给出证据、质疑方案并承担取舍。沟通用简体中文，先讲玩家能感受到什么。

### 飞行、画面与声音沿革

- P1-A 至 P1-C 已完成大气、云层、尾焰、热浪、地形、海面和近地场景的前几轮调整。见 [穿云](docs/reports/flight-v10.md) 与 [掠海](docs/reports/flight-v11.md)。
- P1-D 与 P1-E 涵盖 [机体与舵面](docs/reports/flight-v12.md)、[镜头、凝结和速度感](docs/reports/flight-v13.md)。
- **P1-F1、P1-F2 已完成**。新增机体环境光、舱盖反射、近地表面细节与「天柱峰林」。主峰实际遮挡视线并参与碰撞，电脑飞行员会评估绕行路线，贴壁镜头会收近。
- 0.23.1 修正单笔陡斜下压和跨机头下方的滚转选向，增加[连续试飞与对照](docs/reports/flight-v23-1.md)。
- 0.23.0 增加[可接管的键鼠试飞](docs/reports/flight-v23.md)，修正横拉下压、反打、按键接手与镜头回正，让参赛者使用同一套视野和最后观测。工坊和回放处理小窗口遮挡。
- 0.22.6 整合并修订四份操控提案，见[偏航与输入对照](docs/reports/flight-v22-6.md)。
- 0.22.5 增加十秒预警、四秒转向提示、小地图交点、界外距离与[斜向回场试飞](docs/reports/flight-v22-5.md)。同一帧反复跳转能重现相同读数，隐藏界面时一并隐藏边界。
- 0.22.4 增加独立的优香中英日语音包，原标准中英俄保持不变。`src/voicePacks.ts` 管理两套选择，选项与录音表见[语音实测](docs/reports/flight-v22-4.md)。
- 0.22.3 原三档驾驶逻辑已并入 `src/fleetPilot.ts`。当时只用于双方都是拟真隼影、双方都是默认初始挂载的对局。`src/aero.ts` 增加只读轨迹记录 `recentTurn`，表示近期持续转向，旧的转向会逐渐淡出。新旧同档、跨档和满油门对照用 `tools/pilot-review.mjs`。参见[三档验收](docs/reports/flight-v22-3.md)。
- 0.22.2 独立调节引擎与风声、动作与碰撞、座舱告警。`src/mixer.ts` 将配乐与音效分开，告警、受损、失速均不调低配乐。`src/effectWorker.ts` 在飞行加载时准备 70 段短音。参见[本次实测](docs/reports/flight-v22-2.md)和[录音来源](assets/flight-audio/README.md)。
- 0.22.1 增加[雪峰接管](http://127.0.0.1:4179/?silent=1&tour=fjord&route=ridge&frame=0)。触地重生由 `respawned` 标记，重生时把当前白圈重新映射到新飞机，回放保存同一方向。详见[排查报告](docs/reports/flight-v22-1.md)。普通鼠标位移直接生效，只有锁定后出现的孤立极端值会等待后一个样本验证。锁鼠原始输入默认开启，可在飞行设置关闭。
- 本机精选从带时长的 M3U8 清单登记，见 `tools/import-playlist.mjs`。主界面和战斗独立选择，战斗音乐延续到结算。使用范围限本机游戏及个人离线版。`music/`、`music.7z`、`music/selection.json`、`dist/personal.html` 和带录音的本机专用存档留在本机，不随源码上传。标准构建不依赖这些文件。原机先构建标准版，再用 `node tools/personal-copy.mjs` 重新生成个人版。服务启动时读取清单，替换清单后需重启服务。网页代码更新后直接刷新即可。
- 0.22.0 以玩家满油门为主要条件。[满油门起点](http://127.0.0.1:4179/?tour=coast&route=power&frame=0&silent=1)按 T 接管。鼠标跟踪历史、松手收稳和连续反打保存在飞机快照中。用 `tools/full-power.mjs` 和 `tools/duel-study.mjs` 分开测鼠标输入序列与程序对战，见[历史实测](docs/reports/flight-v22.md)。新音效在 `src/impactAudio.ts` 和 `src/engineAudio.ts`，语音清单和来源在 [assets/cockpit-voice/README.md](assets/cockpit-voice/README.md)。
- 0.21.1 引入本地曲库。0.30.0 之后移除旧内置录音与在线推荐区。处理未锁鼠回中、仪表文字避让和暂停重飞。速度分档和对局分布分别由 `tools/handling-speeds.mjs` 与 `tools/speeds.mjs` 生成，见[历史实测](docs/reports/flight-v21-1.md)。
- 0.21.0 允许隼影在已有侧倾时接下拉继续滚转，允许穿越倒飞。见[连续转向试飞](http://127.0.0.1:4179/?silent=1&tour=coast&route=bank&physics=realistic&rate=0.5)。`cursorArc` 与 `cursorDrop` 保存在对局帧中，`SkyCursor.resume` 从剩余误差恢复白圈。手动滚转与指向辅助可使用更大滚转速度，自动翻滚、程序常规操纵及地形余量沿用原速。图像和声音只读显示状态。座舱语音从 `src/cockpitAlerts.ts` 和 `src/cockpitAudio.ts` 进入，设置在 `src/main.ts`。
- 0.20.0 用机头指向和实际航迹分别决定纠偏与滚转。见 `src/aero.ts` 的 `cursorBank` 与 `cursorDemand`。用 [17 秒试飞](http://127.0.0.1:4179/?silent=1&tour=coast&route=tracking&physics=realistic) 和 `node tools/tracking.mjs` 对照。双机对局的 `postBreakArc` 随快照保留，网址支持 `seed` 和 `swap`。详见[对照与局限](docs/reports/flight-v20.md)。
- 0.19.0 整理大厅和飞行仪表，改善小幅偏航、横拉抬头、斜下转向、镜头回正和受损侧偏滚。[数据与限制](docs/reports/flight-v19.md)。
- 0.18.0 采用自有刚体运动计算，分开五个区域的耐久。[历史对照页](http://127.0.0.1:4179/?silent=1&lab=flight)读取仓库内的 [0.18 数值](docs/reports/flight-v18.json)。只有从头复现外部对照才需另备参考文件和 0.17 原机快照，详见[对照报告](docs/reports/flight-v18.md)。页面上的试飞链接使用当前构建。
- [0.17.0](docs/reports/flight-v17.md) 调整边界返回、逐电回环和高空画面。[0.16.1](docs/reports/flight-v16-1.md) 集成 Dot 的机体与地图美术，修正横拉后下压和纯滚转。Git 历史始于 0.14.0，0.16 至 0.19 的工作合并交接，各中间版本用报告追溯。
- 0.15.0 将失速下沉放到两种操控共用的飞行步骤。机体姿态和速度方向分开记录，纯滚转不再额外承担转弯阻力。用 `node tools/handling.mjs` 查看五机低速对照、鼠标稳定时间和迎面交会距离。测试见 `tests/handling-v15.test.mjs`。
- 0.15.1 的转弯随速度、操控幅度及最近几秒的负荷变化。运行 `node tools/turns.mjs` 比较短转、长转与补油，`--csv` 可输出隼影逐公里数据。保持 `sustained` 随接管、回放和程序观察一起传递。相关测试见 `tests/energy.test.mjs`。峰林的 40 场内置电脑对局有 37 场打满时限，仍需单独评估节奏。
- 调整飞行规则时，分别复测内置电脑与 `examples/` 下的程序。0.15.1 沿用上版程序时，60 场中有 48 场打满时限。A 增加收杆保速、B 增加短暂拉平后降至 5 场。浏览器中手工保存过的代码仍需按需载入新示例。后续评测应使用更多独立程序。

### 早期复测入口

1. **单场节奏。** 双隼影常规控油 540 场对照中，最后一分钟机况不变且双方各自同向净转至少一圈的场次从 16 降到 5。优先看[暮湾新城开局 4 换边](http://127.0.0.1:4179/?silent=1&watch=duel&map=city&physics=realistic&jet=falcon&red_jet=falcon&seed=4&swap=1&view=top&at=90)。另 120 场蓝方固定满油门的测试中仍有 23 场末段无伤害。后者是测试脚本强制油门的结果，常规观战网址不会强制油门。
2. **锁鼠仍需独立浏览器确认。** 内置浏览器已验证接管，但曾显示未锁定。建议在 Chrome 或 Edge 验证大幅横拖、Esc 退出、重新锁定与失焦恢复。
3. **性能数据受设备限制。** 原开发机 1280 × 720、固定 100% 渲染比例下，峰林精细画质试飞的短测均值为 128.75 帧/秒。换电脑先在同机建立基线。用 [带统计的峰林航线](http://127.0.0.1:4179/?silent=1&tour=pillars&route=tour&jet=falcon&at=11&view=chase&quality=2&bench=1&fixed=1&clean=0)，记录画幅、画质、渲染比例和取样区间。`fixed=1` 停用动态分辨率，`bench=1` 显示统计。
4. **画面近似。** 当前机身反射用 96 个方向的地形轮廓与云量近似，近处其他飞机和树木不逐一进入反射。林木只作视觉细节。旧五张地图已共享光照更新，差异化布局仍有提升空间。

### 可复现的画面对照

| 检查点 | 固定画面 |
| --- | --- |
| 机背金属和玻璃 | [伴飞第 32 帧](http://127.0.0.1:4179/?silent=1&tour=coast&route=speed&jet=falcon&frame=32&view=escort&quality=2&clean=1) · [原图](docs/media/metal-v14.jpg) |
| 峰林转弯 | [低空第 1375 帧](http://127.0.0.1:4179/?silent=1&tour=pillars&jet=falcon&view=chase&frame=1375&quality=2&clean=1) · [原图](docs/media/valley-v14.jpg) |
| 掠海高光 | [掠海第 681 帧](http://127.0.0.1:4179/?silent=1&tour=coast&route=skim&jet=falcon&frame=681&view=chase&quality=2&clean=1) · [原图](docs/media/sea-v14.jpg) |
| 对局遮挡和小地图 | [观战第 600 帧](http://127.0.0.1:4179/?silent=1&watch=duel&map=pillars&jet=falcon&red_jet=volt&view=chase&frame=600&quality=2) · [原图](docs/media/valley-hud-v14.jpg) |

### 历史候选与工具

**建议下一轮先看真人录像。** 连续试几局隼影 1 对 1，分别记录玩家获胜、落败、相撞和时间到时愿意看到哪一秒。优先检查云中、贴山和楼顶的镜头能否看清接触，留意是否反复跳过同一段。找出值得保留的精彩操作后，再判断是否需要从更早的对局画面开始回看。此项尚未开发。

按[试飞计划](docs/PLAN.md#next)推进手感与单场对战。前台锁鼠和手感确认后，优先分清持续交锋与重复绕圈，保留有意拉开距离的玩法。前两条命令分别复跑六张图开局 0–9 和 10–14 的同机样本，每场交换位置再跑一遍。第三条包含前两组和另外 360 场，共 540 场。

```powershell
node tools/encounters.mjs --standard
node tools/encounters.mjs --standard --holdout
node tools/encounters.mjs --review
```

此前提出的三项美术工作留作候选，适合围绕同一段试飞逐项验证。

- **P1-G1** 继续改善机头、进气道、翼身过渡、喷口、座舱内部和机腹的外观。可先在隼影上做同帧对照，再评估其他四架飞机。
- **P1-G2** 近地水汽、环境交互、过云明暗和远近层次。保留画质分档与性能对照。
- **P1-G3** 逐张重审旧地图的路线和开局。群岛强调开阔海面，峡谷强调多层窄谷，峡湾强调山口，城市强调立体街区，环礁强调内外空域。用实际走线、接触和遮挡统计检查区别。

</details>
