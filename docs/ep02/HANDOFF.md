# 第二期《谁更会教？》交接

**建议下一个里程碑是两台真实电脑之间的脚本联调。** 先验证朋友电脑能接收 Opus 任务、重连和返回点播结果。保持双方为脚本模式，确认要正式录制后再使用模型额度。

[制作策划案 4.0](PLAN.md) · [课堂指令](../../tools/director/LESSON.md) · [双机操作](../../tools/director/LINK.md) · [朋友电脑说明](../../tools/director/link/教练端说明.md) · [游戏开发指南](../../HANDOFF.md)

## 1. 接手范围

- 分支为 `feature/ep02-teaching`，从第一届封存提交 [7a7d779](https://github.com/NFElvis/aerial-arena/commit/7a7d77901dcf505b1c017ce2167df857cd409edb) 建立。只接入教学、导演台、回放分析和测试。飞行操控试验及其他游戏界面改动在各自的开发线继续。
- 保持首届 0.35.5 规则、06.5 选手包、依赖锁文件及 `cups/01/` 原始字节。主机按 [首届环境记录](../../cups/01/results/engine.json) 校验裁判。新练习和回放写入本机目录，不回写公开赛果。
- 主机负责三位学生、Astra、程序版本、裁判、素材整理。朋友电脑只接收刃班的老师任务。学生可以阅读和修改本班当前的整份源码，老师只能获得对话与战况。老师可谈参数、指出手册问题、改口和出题。主持台自动拦截明显程序片段，只有学生私下提交的程序能进入裁判。
- 本分支提供源代码与制作方案。首次检出需要自行生成本机课堂结果、配对文件及教练端便携包。既有账号、私下答复和原始录制目录不随 Git 分发。

## 2. 从空目录启动

主持机使用 Windows x64、Node.js 24.22.2（运行教学脚本的环境）和 Git for Windows。双机模式还用到 OpenSSL（在主机生成本次连接证书），程序会先检查 Git 默认安装目录，再查系统命令路径。安装依赖需要网络，本地脚本排练不需要模型账号。

```powershell
git clone --branch feature/ep02-teaching --single-branch https://github.com/NFElvis/aerial-arena.git aerial-arena-ep02
Set-Location aerial-arena-ep02
node --version
npm ci
node tools/director/cli.mjs lesson --help
node cups/01/verify.mjs
```

先确认版本显示 `v24.22.2`，帮助页列出 30 / 30 / 40 / 20 分钟及额外的 5 分钟选稿，首届两轮各 8,640 局通过核验。之后双击根目录的 [启动双机导演台.cmd](../../启动双机导演台.cmd)，或运行 `node tools/director/link-control.mjs`。选项 1 和 2 都只运行脚本。选项 3 进入正式录制确认流程。

### 只验证一堂课

```powershell
node tools/director/cli.mjs lesson rehearse demo-first
node tools/director/cli.mjs lesson replay demo-first
node tools/director/cli.mjs lesson view demo-first
```

依次生成单堂课堂、两场首届复飞和 `versions/lessons/demo-first/课堂回看.html`。可追加 `node tools/director/cli.mjs lesson clips demo-first 1` 补录第一稿变化最大的练习，再运行一次 `lesson view` 更新页面。课号应以英文字母开头，仅使用字母、数字、下划线和短横线，每次新开使用新课号。

### 验证整期与掉线恢复

```powershell
node tools/director/cli.mjs lesson link simulate demo-full
```

主机会在本机启动独立的脚本教练进程。第一条回答写盘后会故意断开一次，应看到重连及补发。这里不用手动重启进程。结束后打开 `versions/lessons/demo-full/导演台.html` 和同级的 `战术室.html`。

已完成的期号可用 `node tools/director/cli.mjs lesson episode demo-full --report` 重新核验并生成页面。只修改台词或展示时，可用 `node tools/director/cli.mjs lesson link simulate demo-edit --reuse=demo-full` 复排。只有程序、赛程、裁判均匹配的离线比赛才能复用。验证全新比赛时省略复用参数。

## 3. 下一次两机联调

1. 主机在仓库根目录执行下列打包命令，使用一个还不存在的输出目录。只把生成的教练端目录压缩给朋友。内含运行程序及许可，无需安装游戏。
2. 两台电脑连接可互访的私有网络。主机选择启动器的 **2**，输入新期号和朋友可访问的主机内网地址。窗口会打印本期配对文件和现场进度页路径。
3. 单独私下传递本期 `pair.json`。朋友解压便携包，把配对文件放在 `coach.mjs` 同级，双击「开始模拟.cmd」。确认双方显示已连接。每期第一次成功配对将绑定该设备。
4. 在主机打印的「现场.html」查看进度。确认远程教练自主点播、三班同步期中、独立选稿、封信和采访都能完成。课内消息不需手动转发。
5. 只有双方明确同意正式录制后才使用新期号、正式配对文件和双方的正式入口。主机需要可用的豆包及 Astra 本机调用环境。朋友端需原生 Claude Code（Claude 命令行工具）和 Opus 权限，使用本地 `opus` 别名，实际模型名需看回执。正式模式会消耗两边的模型额度。

```powershell
node tools/director/pack-link.mjs ".cache/ep02-coach-win" --portable
```

不要把默认的单机整期命令当成远程模式。单机 `lesson episode` 的正式入口要求主持机能调用两位老师。朋友电脑上的 Opus 使用 `lesson link host` 或启动器的双机入口。两端不互传登录信息。

## 4. 时间与裁判口径

| 阶段 | 计入学生学习时间 | 结束时 |
| --- | ---: | --- |
| 翻旧作业 | 30 分钟 | 沿用原装 |
| 再来一把 | 30 分钟 | 沿用原装，期中考后五人交流 |
| 机库开放 | 40 分钟 | 可换装，老师封信离场 |
| 独立改稿 | 20 分钟 | 沿用第三阶段装备，全部交卷后拆信 |

每位学生共有 120 分钟学习时间。每阶段另外给 5 分钟选稿，最多另计 20 分钟。有效发言和生成改稿走学习时钟。老师、排队、裁判、查录像和没有有效输出的技术等待单独记录。脚本提前收工很正常，脚本毫秒数不能估计正式录制时长。

选稿开始后，不允许再改程序、加练或发起点播。未取得有效选择就沿用该阶段第 0 稿，记录为未选。核对「独立选稿.csv」时应分清学生主动选择第 0 稿和超时回退。

一份稿用四名陪练、六图、红蓝换边，共 48 局固定练习。战术室允许查首届上下半场、比较本班已验证稿、安排专项加练。比较旧稿用 `阶段.稿号`。课堂收到带时间的文字与数据，网页提供俯视轨迹，三维画面在游戏里导入回放。看录像、补片和专项加练都不进入毕业分。

## 5. 已验证的基准与尚未验证的范围

下表来自本机全新双进程脚本排练 `study-120-01`。没有使用旧局缓存，没有调用真实模型。成绩由首届裁判计算。局数供相同脚本验收，改了剧本和稿件后请按实际记录核对。

| 检查项 | 已验证结果 |
| --- | --- |
| 三班四阶段 | 12 次选稿均主动确认，含主动选回第 0 稿 |
| 师生点播 | 教师 6 次、学生 6 次，共 12 次，关联 20 条回放 |
| 固定练习与专项加练 | 1,200 局和 8 局，分开统计 |
| 考核 | 期中 336、擂台 192、七人毕业 1,344、挑战师父 1,152，共 3,024 局 |
| 首届第 1708 局重飞 | 原稿和三份毕业稿共 4 局，另计 |
| 回放核验 | 53 条，含课堂点播的 20 条，校正 0 次 |
| 双机脚本通信 | 15 次独立答复，模拟掉线一次，缓存补发一次 |
| 网页检查 | 1366 和 390 像素宽度下的 11 幕导演台、12 条战术室记录通过 |

这次验收覆盖本机两个独立进程。朋友电脑的网络、Claude Code 实际登录和权限、真实跨机教学仍待验证。旧版 Astra 单堂真实试课用的是旧时钟，不能据此宣称新版 120 分钟流程已经通过真实模型验证。

## 6. 接手代码与定位异常

| 要改什么 | 从这里开始 |
| --- | --- |
| 单课、时钟、独立选稿、口头交流 | [单课入口](../../tools/director/lesson.mjs)、[师生循环](../../tools/director/lesson-flow.mjs)、[规则](../../tools/director/lesson-policy.mjs) |
| 三班汇合、封信、毕业赛、断点 | [整期调度](../../tools/director/episode.mjs)、[裁判池](../../tools/director/episode-arena.mjs) |
| 主动点播、比稿和加练 | [战术室执行](../../tools/director/study-room.mjs)、[战术室网页](../../tools/director/study-page.mjs) |
| 双机主机、接收端、模型调用 | [双机入口](../../tools/director/link.mjs)、[主机](../../tools/director/link/host.mjs)、[教练端](../../tools/director/link/coach.mjs)、[Opus 适配](../../tools/director/link/opus.mjs) |
| 本地脚本台词与作业 | [三班脚本](../../tools/director/episode-cast.mjs)、[远程替身](../../tools/director/link/double.mjs) |
| 成绩、补片和交付文件 | [核验](../../tools/director/episode-check.mjs)、[选片](../../tools/director/episode-films.mjs)、[报表](../../tools/director/episode-report.mjs) |

- 进度查 `versions/lessons/期号/progress.json`。临时断网会重连。主机中断后保留原目录、模式、课号和地址，原命令追加 `--resume`，移除原有的 `--reuse`。代码与请求内容变化可能使旧答复不能复用，此时用原提交恢复，或改用新期号。
- 朋友端在生成回复前写入开始标记。若在调用后、落盘前异常退出，无法确认是否已经计费，需核对该条任务。不要盲目删状态反复调用。
- 裁判指纹或工具版本不符时，先核对 Node.js 精确版本、Windows 架构、`package-lock.json` 和首届规则文件，不跳过校验。查不到整期页面时先确认进度已完成。
- 本机开发时运行 `npm run check` 和下列相关测试。浏览器脚本另外需要 Playwright（浏览器自动化测试工具）与可用浏览器，详情见 [导演台测试](../../tests/browser/episode.mjs) 和 [战术室测试](../../tests/browser/study.mjs)。

```powershell
node --test --test-concurrency=2 tests/director-episode.test.mjs tests/director-lesson.test.mjs tests/director-link.test.mjs tests/director-study.test.mjs tests/director.test.mjs tests/duet-school.test.mjs tests/frozen.test.mjs
```

## 7. 哪些文件可以交给别人

节目预览时，可单独交付审核过的策划案、导演台与战术室网页、公开对话、成绩与选片表。两个网页和 `replays/` 保持同级。回放、成绩和公开对话可能剧透，按发布计划选择。

**不要整目录上传** `versions/`、`.cache/` 或教练端用户目录 `.aerial-arena-coach/`。其中可能有票据、私钥、未通过的消息、程序草稿和赛程材料。`pair.json` 只给本期指定的教练设备。程序使用的账号和凭据始终由各自的电脑管理。
