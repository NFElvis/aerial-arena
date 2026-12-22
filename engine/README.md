# 苍穹竞技场 0.35.5 推演内核

参赛程序仍为 JavaScript，入口、观测、动作、计时和计算额度不变。离线网页和标准选手包加载随包分发的 Rust/Wasm。本地训练另提供原生模块。三者都保持每秒 60 个物理步、每 6 步一次决策。

## 直接使用

在仓库根目录用 Node.js 24 执行 `npm ci` 之后，常规构建不需要 Rust、联网下载内核或额外服务器。

```sh
npm run build
npm run build:lab
node -p "require('./dist/flight-lab/physics.cjs').backend"
node dist/flight-lab/examples/plan.cjs
```

- 打开 `dist/index.html`，选「赛事中心 → 锦标赛」。[网页办赛](../docs/TOURNAMENT.md)可暂停和续赛。
- `dist/flight-lab-0.35.5.zip` 是公开推演包。离线使用只需解压和 Node.js 24。它只包含公开的推演模块、实验数据、文档和示例。
- 正式[文件赛](../tools/duet/README.md)由主办人生成完整新席位。独立推演包不含计时器、裁判、对手、交卷凭据或赛事数据。已发放的席位按原版本完成比赛。
- `backend` 报告当前进程实际使用的 `wasm`、`native` 或 `js`。标准包默认使用 Wasm，独立原生包用于同机训练。验证方法和数据见[实测报告](../docs/reports/rust-355.md)。

## 维护 Rust 源码

[构建记录](wasm.json)给出编译器、Rust 源码和二进制摘要。常规打包会核对两份摘要。修改 `src/*.rs`、`Cargo.toml` 或 `Cargo.lock` 后，使用带有 wasm32 标准库的 Rust 工具链重新生成产物。请一并保存 Rust 源码、`arena-flight.wasm` 和 `wasm.json`。无需把 Cargo 的目标目录或本机原生模块放进仓库。

要复现提交的 Wasm 文件，请使用构建记录中的编译器版本。Windows 下用项目构建命令，它会只在这次 Wasm 编译中规范源码路径的分隔符，避免错误信息中嵌入的平台路径导致文件摘要不同。核对时请同时检查编译器、源码和产物三项。

```sh
rustup target add wasm32-unknown-unknown
cargo fmt --manifest-path engine/Cargo.toml --check
cargo clippy --manifest-path engine/Cargo.toml --locked --release -- -D warnings
cargo clippy --manifest-path engine/Cargo.toml --locked --release --target wasm32-unknown-unknown -- -D warnings
npm run build:engine -- --wasm
node --test tests/rust-flight.test.mjs tests/rust-open.test.mjs
```

原生训练支持 Linux glibc x64、Windows x64 和 Node.js 24。使用对应平台的 Rust 编译器和系统链接器。本机仅构建原生模块时用下列命令。省去 `-- --native` 可同时构建 Wasm 与本机原生模块。

```sh
npm run build:engine -- --native
npm run build:lab -- --native
node tools/engine/compare.mjs --native
node -p "require('./dist/engine/linux-x64/physics.cjs').backend"
```

上例的最后一行用于 Linux，Windows 改用 `win32-x64`。产物在 `dist/engine/<平台>-x64/`、`dist/flight-lab-<平台>-x64/` 和对应 ZIP。平台为 `linux` 或 `win32`。Linux 上安装相应 Rust 目标和 MinGW-w64 后也可交叉编译。

```sh
npm run build:engine -- --native --target=x86_64-pc-windows-gnu
npm run build:lab -- --native=win32
```

在目标系统上设置环境变量 `AA_TEST_NATIVE=1` 运行 `node --test tests/rust-flight.test.mjs`，会要求原生模块确实启用。原生适配器用 Node-API 交换浮点数组，并依赖目标 Node 24 的 V8 数学符号。加载器检查同目录文件的摘要、平台和启动算例。其他版本、缺少符号或库文件时可走 Wasm。独立推演缺少可用的 Wasm 时保留 JS 物理路径。运行选手程序仍需支持 QuickJS 使用的 Wasm。已锁定 Rust/Wasm 的正式文件赛遇到版本不符或加载失败时会停止出榜。

## 一致性边界

- [飞行动力学](src/flight.rs)和[刚体积分](src/body.rs)保持两次 120 Hz 半步、四次中点迭代和原运算顺序。每个半步按当时的高度重新取大气参数。跨系统幂运算曾出现末位差异，故由宿主 JS 提供。三角函数和指数使用同一宿主的数学实现。不得用快速数学近似替换回放需要的运算。
- [地形](src/terrain.rs)沿用原高程公式，分块上界只跳过一定净空的位置。[石峰](src/pillars.rs)只生成查询到的顶点，按原 Float32 网格舍入，再以双精度插值。[云层](src/weather.rs)读取由原版代码生成的纹理。霓湾新城地形与建筑、低空桥塔和灯塔仍由原有几何查询处理。
- [构建插件](../tools/engine/plugin.mjs)在构建时选择加速实现。姿态指令、动作解码、碰撞、胜负、QuickJS 程序与计量仍沿用原规则。观察字段从原公开名单按原顺序生成对象，避免每次建立大量临时数组。
- 一个线程独占一个长度为 1024 的 Float64Array。索引 0 是操作号。0 检查宿主数学函数，1 和 2 推进半步，3 装入地图，4 查询高程，5 检查视线，6 探测三条航路，7 和 8 装入和查询云层，9 批量检查低空恢复采样。Wasm 扩容后立即重取数组视图。原生端每次检查类型、长度、对齐和非共享缓冲区，调用结束后不持有 JS 指针。
- 以同一运行环境下冻结的 JS 模拟为数值基准。跨系统运行相同的 Wasm 仍会使用各自的宿主数学函数。长时间不校准的试验可能出现可测的位置偏差，近垂直飞行时还可能放大姿态偏差，详见[跨系统对照](../docs/reports/rust-355.md#跨系统对照)。比较提交时请使用同一主办环境。
- 冻结指纹仍由[原裁判及依赖](../tools/frozen.mjs)计算。网页将工作线程构建摘要记入新录像。文件赛 06.5 继续以 `judge.toolHash` 封存 `pilot-worker.cjs`。席位与主办台加载同一份工作线程，保留原有 AA 接口、QuickJS 计数和工具额度。文件赛逐局在原 JS 裁判内重新解码并复核操作和检查点，要求零校正。已开赛的场次保留原来的工作线程。
