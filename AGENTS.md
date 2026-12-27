# Aerial Arena · 工程约定

- 在包含 `package.json` 的仓库根目录使用 Node.js 24 和 `npm ci`。命令与模块索引见 [README](README.md)。
- `src/core.ts` 的模拟步长独立于显示帧率。更改操控后核对[默认操作](docs/PLAYING.md)，同时检查键鼠、触屏、观战接管和程序驾驶。
- 按改动范围运行 `npm run check`、`npm test`、`npm run build`。影响画面或输入时在浏览器复核。[测试记录](docs/PLAYTESTS.md)区分自动化结果与实机体验。
- `dist/`、`dist-public/`、`versions/`、`.cache/` 和 `node_modules/` 为本机产物。竞赛公示材料在 [cups/01](cups/01/)，使用 `node cups/01/verify.mjs` 核对。保留正式交卷原始字节及文件换行，试写版本放到其他目录。
