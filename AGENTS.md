# Aerial Arena · 工程约定

## 第二期并行开发

- 先读取 [双人交接](docs/raid/START.md) 和 [任务分工](docs/raid/WORK.md)，运行 `git status -sb`、`git remote -v`。不要把带认证信息的远端地址写进日志。R1 发布基线是 `challenge/formation-r1`。第二期从 `integration/raid-r2` 的最新提交开分支，合并请求指向 `NFElvis/aerial-arena:integration/raid-r2`。
- 在协作者会话中按任务编号使用 [任务清单](docs/raid/tasks.json) 的分支与目录。没有指定编号且用户明确要求开工时，先做 A。每项独立交付。改动跨界时，用本任务目录的说明记录所需接口。不要自行代替集成方合并、修改裁判或改动其他工作树。
- 在主负责人的会话中负责共享模拟、接口、平衡、比赛工具与集成。按 [合并清单](docs/raid/INTEGRATE.md) 验收，不要直接在接收分支上开发。项目目录名不能证明操作者角色，以本次委托为准。
- Git 里改 `examples/` 源文件，勿把 `dist/` 当工作稿。运行 `node tools/raid/team.mjs show A` 可查范围，`node tools/raid/team.mjs check A` 检查已提交与本地未提交文件。把 A 换成实际任务编号。R1 与后续协作的完整本地复核入口为 `node tools/raid/verify.mjs`。检查陌生提交时先审查代码，再在干净隔离的副本里执行。

## 基础工程

- 在包含 `package.json` 的仓库根目录使用 Node.js 24 和 `npm ci`。命令与模块索引见 [README](README.md)。
- `src/core.ts` 的模拟步长独立于显示帧率。更改操控后核对[默认操作](docs/PLAYING.md)，同时检查键鼠、触屏、观战接管和程序驾驶。
- 按改动范围运行 `npm run check`、`npm test`、`npm run build`。影响画面或输入时在浏览器复核。[测试记录](docs/PLAYTESTS.md)区分自动化结果与实机体验。
- `dist/`、`dist-public/`、`versions/`、`.cache/` 和 `node_modules/` 为本机产物。竞赛公示材料在 [cups/01](cups/01/)，使用 `node cups/01/verify.mjs` 核对。保留正式交卷原始字节及文件换行，试写版本放到其他目录。
