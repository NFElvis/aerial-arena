# 苍穹竞技场 · 开发指南

[启动与安装](README.md#install) · [驾驶与观战](docs/PLAYING.md) · [程序接口](BOT.md) · [文件赛](tools/duet/README.md) · [第一届苍穹杯](cups/01/) · [验收清单](docs/PLAYTESTS.md)

## 第一届环境与开发分支

第一届比赛沿用 0.35.5、选手包 06.5、`arena-1v1-r7`。封存依据见[原始对局与回放](cups/01/results/README.md)、[裁判信息](cups/01/results/engine.json)和[冻结检查](tools/frozen.mjs)。本次键鼠改动只影响真人驾驶和显示。开发和调参使用独立分支，旧环境保留原规则、计分、飞行程序、依赖与回放。更改比赛内核时另建版本，保留旧赛入口及原有核对值。

## 飞行试验 E3

- [新飞控](src/e3/response.ts)负责入弯压坡、俯仰响应、跟随拖动和宽弧转弯。仅改变操纵需求。[基础气动](src/e2/model.ts)、[力与力矩积分](src/e2/forces.ts)和[定高曲线](src/e2/envelope.ts)与 E2 共用。E2 调用不带新飞控的积分入口。
- [主界面](src/main.ts)经[试飞入口](src/e3/session.ts)选择规则。新建状态、配平、双方驾驶、接管与重开使用同一版本。首届挑战、文件赛、正式裁判和旧演示独立。王牌与盲飞练习战绩分版保存。键鼠普通模式的机动环视默认开启，保留先前保存的开关。
- [打包插件](tools/envelope/physical-plugin.mjs)从封存的控制器生成独立的 E2 和 E3 模块。接入点不唯一时中止构建。直接导入 `src/core.ts` 仍得到首届实现。运行 `node tools/duel.mjs hunter hunter 2 --fleet=E2` 可单独对照上一版。
- [试飞台](tools/envelope/e3-bench.mjs)按 60 Hz 统计机头、航迹、指向稳定时间及各机出弯。调整后按[测量说明](docs/reports/energy-e3.md)重测，核对机库、首秒读数、出弯、接管与首届隔离。保留[原 E2 数据](docs/reports/energy-e2.json)。

## 接手后的前五分钟

| 目标 | 入口 | 核对点 |
| --- | --- | --- |
| 运行游戏 | Node.js 24，首次执行 `npm ci`，然后 `npm run dev` | [打开大厅](http://127.0.0.1:4179/)，查看左上角的版本和提交编号 |
| 修改界面 | [入口](src/main.ts) · [根模板](index.html) | 重新执行 `npm run build`，刷新页面。完整的离线游戏在 `dist/index.html` |
| 修改物理 | [模拟](src/core.ts) · [飞行动力](src/aero.ts) · [推演内核](engine/README.md) | 比较相同机型、开局和输入，区分飞行状态和镜头变化 |
| 编写飞行程序 | [程序说明](BOT.md) · [示例](examples/) · [观测与操作](tools/duet/kit/CONTROLS.md) | 在游戏的受限解释器中检查程序，核对呼号、整备和判罚 |
| 复现节目对局 | [赛事档案](cups/01/) · [复现说明](cups/01/results/) | 运行 `node cups/01/replay.mjs first 7743`，从赛事中心打开输出文件 |
| 另办比赛 | [文件赛](tools/duet/README.md) · [自动调度](tools/director/README.md) | 每场独立签发，保护身份文件、交卷原件和登录资料 |

## 新电脑先看这里

在同一地址和浏览器中使用本地存档。迁移前从「赛事中心 → 编写程序」分别复制程序 A、B，单独保存本机导入的图像、音频及比赛记录。转移录像时保留能读取它的游戏构建，复现程序赛还需要对应内核和依赖。[公开试玩站构建](docs/PUBLIC-SITE.md)和单文件游戏有不同的音频与资源打包方式。

## 五分钟内值得核对的场景

1. 在[自由试飞](http://127.0.0.1:4179/?fly=free&jet=falcon)确认飞行方向、油门、俯仰和滚转，暂停换镜头后恢复。
2. 在[双机观战](http://127.0.0.1:4179/?watch=duel&map=coast)切换战机，接管红方并重飞。复查回放与实时飞行能否独立操作。
3. 在「赛事中心 → 赛果与规则」打开一份同版本比赛记录，查验终场、拖动进度、切换镜头。首届正式赛使用 0.35.5 / 06.5 / `arena-1v1-r7`。

<a id="controls"></a>
## 操控与回放

键位以游戏中的设置页为准。驾驶时 T 观察目标，普通观战时 T 接管当前战机。Tab 在双机间切换观察对象。导入的正式比赛记录只读。输入映射和提示要同时覆盖键鼠与触屏，程序仍按固定的模拟步提交操作。

- [操控与设置](docs/PLAYING.md) · [飞行程序](BOT.md) · [历史对照报告](docs/reports/)
- [比赛规则](docs/COMPETITION.md) · [模拟与判定](src/contest.ts) · [回放校验](src/sortie.ts)
- [设计依据](docs/DECISIONS.md) · [模块与测试](docs/PLAN.md) · [完整模块表](README.md#项目架构)

## 验证

`npm run check` 检查类型，`npm test` 运行自动化测试，`npm run build` 生成单文件网页。公开试玩包另用 `npm run build:site`。改动飞行、武器或裁判时，保留原版比赛所需的代码与依赖。第一届的源码、图像和核对值独立于日常构建。
