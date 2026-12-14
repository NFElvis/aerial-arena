# 苍穹竞技场开发入口

- 和用户用简体中文沟通。先读 [HANDOFF.md](HANDOFF.md) 的当前进度，再看[设计讨论纪要](docs/DECISIONS.md)和[制作规划书](docs/PLAN.md)。按任务查 [README.md](README.md) 的模块表和[实测与验收清单](docs/PLAYTESTS.md)。当前需求及实际代码优先于历史记录。
- 主动复现体验问题、提出判断、比较方案和说明取舍。允许根据证据调整顺序、撤回或重做。区分已定方向、参数试案和已实装功能，避免让用户重复回答已有结论。
- 工作目录是包含 `package.json` 的仓库根目录。先看 `git status -sb` 和最近提交，保留用户未提交的改动。Windows 使用 PowerShell，若脚本策略阻止 npm，直接用 `npm.cmd`。
- 安装用 Node.js 24 和 `npm ci`。运行 `npm run dev` 构建并在本机提供网页。改代码后另开终端运行 `npm run build` 并刷新。已有服务会读取新文件。根目录的 `index.html` 是模板。
- 立项方向是原创网页 3D 飞行游戏。保留单文件离线运行、真人接管、程序对战与可复现回放。游戏模拟在 `src/core.ts`，显示帧率与模拟步长分离。涉及控制时核对 [操控约定](HANDOFF.md#controls)。
- 代码改动后按影响范围运行 `npm run check`、`npm test`、`npm run build`。画面和输入的修改还要看真实浏览器表现。记录已验证内容和限制，区分实测、历史数据和建议。
- `dist/`、`versions/`、`.cache/`、`node_modules/` 都属于本机。测试代码在 `tests/`，实机照片和报告分别在 `docs/media/`、`docs/reports/`。
