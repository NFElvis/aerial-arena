# 苍穹竞技场 · 开发交接

**交接日期 2026-12-14**　·　**首个 Git 基线 v0.14.0**　·　[私有仓库 NFElvis/aerial-arena](https://github.com/NFElvis/aerial-arena)　·　默认分支 `main`

这是给换电脑后接手项目的开发者和 GPT 的工作说明。先对照最近提交和当前用户请求，再使用本页的历史信息。安装方法见 [README](README.md)，当前本地版本见 [0.15.1 转弯与能量管理](docs/reports/flight-v15-1.md)。此前的 [0.15.0 飞行与操控](docs/reports/flight-v15.md) 和 [0.14.0 画面](docs/reports/flight-v14.md) 保留原始结果。

**2026-12-14 的交接状态**　这轮只定方向，游戏基线仍为 `077f87f`（0.15.1）。选择性加时、统一过载限制和有限信息等属于后续工作。下次进入开发先比较隼影反向转弯的输入、姿态、航迹和镜头，再决定保留或重做哪些部分。

| 新会话需要知道什么 | 从哪里读 |
| --- | --- |
| 为什么做这款游戏，哪些已经拍板，哪些提议曾被搁置 | [设计讨论纪要](docs/DECISIONS.md) |
| 本轮优先解决什么，哪些数值只是候选，何时重构 | [持续更新的制作规划](docs/PLAN.md) |
| 怎样重现右倾反向、接管记分、重飞时间和判罚争议 | [实测与验收清单](docs/PLAYTESTS.md) |
| 给玩家快速浏览的首版概览 | [六页图文版，2026-12-14 快照](docs/editions/PLAN-2026-12-14.pdf) |

后续按当前请求和实际版本更新以上状态。旧版 PDF 保留为当日快照。没有聊天记录也能从这四份材料恢复设计背景。

## 接手后的前五分钟

1. 在仓库根目录查看 `git status -sb` 和 `git log -5 --oneline --decorate`。用 `node -v` 确认 Node.js 版本。原环境为 24.22.2，锁文件由 npm 11 系列使用。
2. 新克隆先运行 `npm ci`，然后 `npm run check`、`npm test`、`npm run build`。Windows 可直接使用 `npm.cmd`。0.15.1 有 187 项测试。`npm ci` 会重建本地依赖目录，已安装依赖的旧工作区可先按需检查。
3. `npm start` 后打开[游戏大厅](http://127.0.0.1:4179/)。若已有对应服务，构建后刷新即可。开发时可用 `npm run dev` 合并构建和启动。它不会监控源码变化。
4. 先看[天柱峰林低空试飞](http://127.0.0.1:4179/?tour=pillars&jet=falcon&view=chase&quality=2)，切到「绕峰」，按 T 接管。接着看[双机观战](http://127.0.0.1:4179/?watch=duel&map=pillars&jet=falcon&red_jet=volt)，按 2 看俯视、Tab 换机。检查游戏页有无脚本报错、贴图丢失或空白画面。
5. 如果任务涉及自编程序，运行 `npm run duel -- examples/pilot.js examples/rival.js 2 --map=pillars`，确认两局都能结束。结果中的胜场顺序对应输入程序，双方每局交换位置。

## 项目定位和当前进度

用户的长期目标是无需游戏客户端、打开网页就能玩的原创 3D 飞行对战游戏。重视鼠标指向的直观性、机体重量与速度感、拟真画面、流畅度、可复现的 AI 对局，以及新手容易接管和练习。优先用真实游戏画面判断外观。沟通以简体中文为主，术语首次出现时说明作用，给出能打开的本机链接和实测结果。

- 已有 5 架原创战机、6 张地图、3 档内置电脑飞行员、2 个可编程席位、机库、试飞、观战、回放、拍照、自由飞行、键位设置和本机批量对局。
- P1-A 至 P1-C 已完成大气、云层、尾焰、热浪、地形、海面和近地场景的前几轮调整。见 [穿云](docs/reports/flight-v10.md) 与 [掠海](docs/reports/flight-v11.md)。
- P1-D 与 P1-E 涵盖 [机体与舵面](docs/reports/flight-v12.md)、[镜头、凝结和速度感](docs/reports/flight-v13.md)。
- **P1-F1、P1-F2 已完成**。新增机体环境光、舱盖反射、近地表面细节与「天柱峰林」。主峰实际遮挡视线并参与碰撞，电脑飞行员会评估绕行路线，贴壁镜头会收近。
- 此次迁移保留 0.14.0 游戏逻辑，新增文档分层、忽略规则、跨平台文本换行、`npm run dev` 和首次启动构建。早期发布包保留在原机器，Git 历史从本次基线开始。
- 0.15.0 将失速下沉放到两种操控共用的飞行步骤。机体姿态和速度方向分开记录，纯滚转不再额外承担转弯阻力。用 `node tools/handling.mjs` 查看五机低速对照、鼠标稳定时间和迎面交会距离。测试见 `tests/handling-v15.test.mjs`。
- 0.15.1 的转弯随速度、操控幅度及最近几秒的负荷变化。运行 `node tools/turns.mjs` 比较短转、长转与补油，`--csv` 可输出隼影逐公里数据。保持 `sustained` 随接管、回放和程序观察一起传递。相关测试见 `tests/energy.test.mjs`。峰林的 40 场内置电脑对局有 37 场打满时限，仍需单独评估节奏。
- 调整飞行规则时，分别复测内置电脑与 `examples/` 下的程序。0.15.1 沿用上版程序时，60 场中有 48 场打满时限。A 增加收杆保速、B 增加短暂拉平后降至 5 场。浏览器中手工保存过的代码仍需按需载入新示例。后续评测应使用更多独立程序。
- 当前为单机版。没有联网多人服务、账号系统、数据库、云端存档或训练中的模型。电脑飞行员按规则决策，`examples/` 下是可编辑脚本。

<a id="controls"></a>
## 需要保留的操控行为

这些细节来自先前多轮试玩修正。改控制或镜头后尤其要回归验证。

- W 俯冲，S 拉起，俯仰按当前机身坐标计算。倒飞、接近竖直和连续翻滚时都要检查。
- 鼠标指向影响飞行目标，追尾镜头跟机身。按住 C 可环视。俯仰或偏航键接管时允许观察，单独 A/D 滚转不应进入环视。大角度横拖时，指向圆和连线应保持一致。
- Q/E 偏航。滚轮每格改变 5 个百分点并保持油门，释放输入后不自动回中。Shift 短时加力。
- 驾驶时按住 T，缓转将大幅转向输入限制到八成。小幅鼠标修正、飞行目标、滚转、油门和回正保留原有行为。观战、试飞回放时 T 接管。旧键位存档中 T 已被占用时，缓转自动使用空闲键。
- 鼠标锁定依赖浏览器允许，L 或点击画面重试，Esc 释放并暂停。切出窗口再回来时要检查按键是否残留。
- 俯仰、倒飞和回放期间保留速度、高度、油门等仪表。默认关闭预瞄提示，开启后只显示标记。俯视画面中检查模型、航迹、标签和选中目标是否一致。
- 自编脚本、电脑飞行员和玩家共用模拟。程序接口见 [BOT.md](BOT.md)。游戏设置和工坊脚本由浏览器 `localStorage`（按地址隔离的本机存储）保存，键名前缀为 `aa1.`，两份代码是 `code0` 和 `code1`。换电脑不能从 Git 恢复浏览器里未导出的内容。

## 代码从哪里读起

`src/main.ts` 的 `start` 负责创建场景和对局，`advance` 推进固定步长，`draw` 将插值结果交给视图、仪表和音效。模拟以每秒 60 步运行。`BRAIN=6` 表示每 6 步请求一次电脑决策。回放使用已保存的 `Match` 快照，接管从选中帧开启后续对局。自由飞行保留最近 180 秒的帧。

| 任务 | 先读的文件 | 建议验证 |
| --- | --- | --- |
| 控制与镜头 | `src/controls.ts`、`steering.ts`、`mouseLock.ts`、`chase.ts`、`ride.ts`、`bindings.ts` | `tests/controls.test.mjs`、`steering.test.mjs`、`body.test.mjs`、`ride.test.mjs`，另用独立浏览器实测 |
| 模拟、状态、可重放性 | `src/core.ts` 的 `create / sense / bot / step / clone`，再看 `interpolate.ts`、`chapters.ts`、`exhibition.ts` | `tests/core.test.mjs`、`flight.test.mjs`、`contact.test.mjs`，同一开局和帧号对比 |
| 机型和可视外观 | `src/fleet.ts`、`jet.ts`、`airframe.ts`、`sculpt.ts`、`variants.ts`、`finish.ts`、`surfaces.ts`、`distant.ts` | `tests/fleet.test.mjs`、`surfaces.test.mjs`，机库与飞行各看一次 |
| 近地环境、光照、性能 | `src/view.ts`、`world.ts`、`radiance.ts`、`atmosphere.ts`、`weather.ts`、`littoral.ts`、`budget.ts` | `tests/atmosphere.test.mjs`、`lowpass.test.mjs`、`coast.test.mjs`，同机同航线比较 |
| 地图、电脑避障 | `src/catalog.ts`、`regions.ts`、`terrain.ts`、`pillars.ts`、`valley.ts`、`contours.ts`、`tour.ts` | `tests/pillars.test.mjs`、`content.test.mjs`、`overhead.test.mjs`，`node tools/valley.mjs` |
| 程序工坊 | `src/runtime.ts`、`worker.ts`、`brain.ts`、`legacy.ts`、`tools/duel.mjs` | 在网页验证和保存示例，再从命令行执行两局 |

表中省略了同目录内重复的路径前缀。单个测试文件可直接运行，例如 `node --test tests/pillars.test.mjs`。

### 修改时容易漏掉的地方

- `src/view.ts`、`hud.ts` 和镜头只消费状态。需要跨帧保留的新数据，应同时检查初始值、快照、插值、回放和接管。不要让渲染帧率决定飞行结果。
- 地图标识的顺序会影响 `world.ts` 的色调数组和 `palettes.ts` 的着色器编号。新增地图还要核对天气、试飞、缩略图、俯视上限和所有机型的净空。`tools/build.mjs` 按地图名读取预览图。
- 峰林近景网格与碰撞共享三角形。`src/pillars.ts` 缓存峰体高度并按区域查找。`src/contours.ts` 的小地图复用较粗的高度数据，只作方向参考。山体挡住对手后，常规视角隐藏标记，程序仍可正常读取 `view.other`。
- 构建把图像、示例、样式、脚本线程和运行环境全部写入 `dist/index.html`。新增资源时检查离线打开能否正常工作。`tools/serve.mjs` 只提供 `/` 和 `/index.html`，不会单独提供 `assets/` 路径。
- `tools/soundcheck.mjs` 是可选的离线混音工具，额外依赖和安装命令在文件开头。它会重新写入 `docs/media/sound-v9.wav`，普通构建和测试不需要运行。
- 新版本应同步检查 `package.json`、`package-lock.json` 和 `index.html` 页脚。自动化测试放 `tests/`，版本记录和实机媒体分别放 `docs/reports/`、`docs/media/`。

## 已知问题和复测入口

1. **峰林电脑对局容易拖到时限。** 0.14.0 的固定 30 局中，29 局曾在可见后再次被山体隔开，24 局打满 150 秒，3 局撞山，1 局平局。若改路线，使用 `node tools/valley.mjs` 对照同样的开局，分别记录遮挡、撞山、时限和平均时长。
2. **锁鼠仍需独立浏览器确认。** 内置浏览器已验证接管，但曾显示未锁定。建议在 Chrome 或 Edge 验证大幅横拖、Esc 退出、重新锁定与失焦恢复。
3. **性能数据受设备限制。** 原开发机 1280 × 720、固定 100% 渲染比例下，峰林精细画质试飞的短测均值为 128.75 帧/秒。换电脑先在同机建立基线。用 [带统计的峰林航线](http://127.0.0.1:4179/?tour=pillars&route=tour&jet=falcon&at=11&view=chase&quality=2&bench=1&fixed=1&clean=0)，记录画幅、画质、渲染比例和取样区间。`fixed=1` 停用动态分辨率，`bench=1` 显示统计。
4. **画面近似。** 当前机身反射用 96 个方向的地形轮廓与云量近似，近处其他飞机和树木不逐一进入反射。林木只作视觉细节。旧五张地图已共享光照更新，差异化布局仍有提升空间。

### 可复现的画面对照

| 检查点 | 固定画面 |
| --- | --- |
| 机背金属和玻璃 | [伴飞第 32 帧](http://127.0.0.1:4179/?tour=coast&route=speed&jet=falcon&frame=32&view=escort&quality=2&clean=1) · [原图](docs/media/metal-v14.jpg) |
| 峰林转弯 | [低空第 1375 帧](http://127.0.0.1:4179/?tour=pillars&jet=falcon&view=chase&frame=1375&quality=2&clean=1) · [原图](docs/media/valley-v14.jpg) |
| 掠海高光 | [掠海第 681 帧](http://127.0.0.1:4179/?tour=coast&route=skim&jet=falcon&frame=681&view=chase&quality=2&clean=1) · [原图](docs/media/sea-v14.jpg) |
| 对局遮挡和小地图 | [观战第 600 帧](http://127.0.0.1:4179/?watch=duel&map=pillars&jet=falcon&red_jet=volt&view=chase&frame=600&quality=2) · [原图](docs/media/valley-hud-v14.jpg) |

## 后续方向

按[下一轮试飞计划](docs/PLAN.md#next)先做飞行手感与标准一对一。允许根据证据调序、删项和重构。保留能复查的旧版对照，不要求保留旧实现。每次报告主动指出最差的样本、未验证的部分和接下来最值得修的问题。

此前提出的三项美术工作留作候选，适合围绕同一段试飞逐项验证。

- **P1-G1** 继续改善机头、进气道、翼身过渡、喷口、座舱内部和机腹的外观。可先在隼影上做同帧对照，再评估其他四架飞机。
- **P1-G2** 近地水汽、环境交互、过云明暗和远近层次。保留画质分档与性能对照。
- **P1-G3** 逐张重审旧地图的路线和开局。群岛强调开阔海面，峡谷强调多层窄谷，峡湾强调山口，城市强调立体街区，环礁强调内外空域。用实际走线、接触和遮挡统计检查区别。

## 可直接交给新电脑上的 GPT

> 这是《苍穹竞技场》。请先看 AGENTS.md、HANDOFF.md、docs/DECISIONS.md、docs/PLAN.md 和 docs/PLAYTESTS.md，核实当前版本与本地改动。以本轮需求为准，分清已定目标、参数试案和实际已上线能力。主动试玩、质疑方案、做新旧对照。能证明体验更好就敢于重做，别把计划当固定排期。用简体中文说明玩家能感觉到的变化、证据和仍未验证的地方。
