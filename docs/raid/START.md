# 第二期双人开发交接

> 当前主线请先读 [最新交接](CURRENT.md) 和 [工程约定](../../AGENTS.md)。以下是历史分工。行岳和长昼本轮暂缓，未明确委托不要自行启动。

**试玩或继续开发 R9「余烬」请看 [王牌战交接](R9.md)。** 下方克隆命令用于巨兽分工，仅取 `integration/raid-r2`。已有巨兽工作目录时，另找一个空目录试玩 R9 即可。

[八项任务和验收](WORK.md) · [行岳与导播详图](协作任务书.md) · [合并清单](INTEGRATE.md) · [运行 R1](README.md) · [选手练习](选手练习.md)

**给协作者**　本轮你负责两场巨兽战，可以先做 A「行岳」，并行开 C「长昼」，再接 D 护航机、E 巨兽损毁。模型、专属武备、行为、阶段、关键分区都放在各自任务目录里。主负责人负责 [R2 共享模拟](R2.md)、[王牌战](R9.md)和最终集成。下面以 A 的分支举例。

> 我是苍穹竞技场第二期协作者。请从 https://github.com/NFElvis/aerial-arena 的 integration/raid-r2 最新提交开始，读根目录 AGENTS.md 和 docs/raid/START.md、WORK.md、协作任务书.md。先做 A，分支 art/xingyue。实际查看现有样机，按任务验收开发，保留原有接口与独立检查。只交当前任务的源文件、测试和说明。使用我自己的账号和仓库副本，合并请求目标为 NFElvis/aerial-arena 的 integration/raid-r2，由主负责人审核合并。若没有可写远端或未获发布授权，先做本地提交并交付 Git bundle。不要改正式游戏、其他模块和公共分支。

## 谁负责什么

| 位置 | 用途 |
| --- | --- |
| `main` | 首届比赛环境。保留原判定与交卷文件。 |
| `combat/tempo-e8` | E8.4 普通试飞历史。 |
| [challenge/formation-r1](https://github.com/NFElvis/aerial-arena/tree/challenge/formation-r1) | R1「围猎折锋」归档，交接提交 `9bce06a`。可玩提交 `55227ce`。 |
| [integration/raid-r2](https://github.com/NFElvis/aerial-arena/tree/integration/raid-r2) | 第二期唯一集成目标。主负责人审核、试合、复测完成后才更新。 |
| `lead/raid-core` 等 | 主负责人自己的开发线，处理多目标模拟、胜负、训练、真实镜头接入与版本交付。 |
| `art/xingyue` 等 | 协作者自己的任务分支。每项单独创建、单独提审。见[任务清单](tasks.json)。 |

两台电脑分别用自己的 GitHub 账号。协作方优先使用 **Fork（自己账号下的仓库副本）**。**Pull Request（合并请求，简称 PR）** 用来把一组提交送到原仓库审核。不要共享账号、凭据或一台电脑上的工作目录。没有原仓库写权限也能在本地开工。

## 新电脑第一次开工

在空目录里运行下列命令。安装 Git 与 Node.js 24。Windows 如拦截 `npm.ps1`，把 `npm` 换成 `npm.cmd`。

```sh
git clone --origin upstream --single-branch --branch integration/raid-r2 https://github.com/NFElvis/aerial-arena.git aerial-arena-partner
cd aerial-arena-partner
git switch --no-track -c art/xingyue upstream/integration/raid-r2
npm ci
node tools/raid/team.mjs list
node tools/raid/team.mjs show A
node tools/raid/build.mjs
node tools/raid/workbenches.mjs
```

- 初次先打开 `dist/raid/index.html` 里的「战斗录像」。了解战机尺度、交战速度与镜头后，再打开 `dist/raid-labs/先打开这里.html`。
- Git 开发只编辑 `examples/` 下的源文件。工作台重建会刷新预览，`dist/` 的修改不会进入 Git。之前收到的离线包如有独立修改，先比较并把改稿引入任务分支，勿直接重建覆盖。
- 如果已有克隆，先看 `git status -sb` 和远端名。原仓库在协作者电脑上称为 `upstream`，个人副本称为 `origin`。不要覆盖已有远端或未提交改动。只克隆了主分支时可用 `git fetch upstream refs/heads/integration/raid-r2:refs/remotes/upstream/integration/raid-r2` 补取。
- 同时做另一项时，用单独工作目录。例如 `git worktree add --no-track -b film/raid-director ../raid-director upstream/integration/raid-r2`，再在新目录运行 `npm ci`。这两个目录共享 Git 历史，源码、依赖和构建产物各自独立。新任务从最新集成分支分出，避免把另一个任务的改动带进来。

## 交出一份成果

以 A 为例，先完成独立预览和测试。在确认信任本地代码后执行。检查命令只列出越界路径，不删除、提交或推送文件。

```sh
node tools/raid/ally-lab.mjs --from-source
node --test tests/raid/ally-contract.test.mjs
node tools/raid/team.mjs check A upstream/integration/raid-r2
git diff --check
git add -- examples/boss-lab/行岳.js
git diff --cached --stat
git commit -m "行岳：完成外形、炮塔与损伤状态"
```

提交信息按实际内容写。如果还有本任务的测试或说明，逐项添加。避免把个人配置、练习录像、私有数据、素材源包或生成页面提交进去。交付前可运行 `node tools/raid/verify.mjs` 完整核对。它会执行当前工作树内的代码，处理外来稿件时先审阅。

### 方式一 · 提交 PR

1. 在本人账号下创建或使用现有仓库副本。只有在名为 `origin` 的远端不存在时，运行 `git remote add origin https://github.com/YOUR_NAME/aerial-arena.git`，将 `YOUR_NAME` 换成本人账号。个人副本即使只包含主分支，也可以推送本地从原仓库集成线创建的新分支。
2. 在获准发布后，执行 `git push -u origin art/xingyue`。在 GitHub 选择原仓库 `NFElvis/aerial-arena` 的 **base（接收分支）** `integration/raid-r2`，**head（来源分支）** 选本人副本的 `art/xingyue`。检查页面上的文件差异只属于 A。请勿接受默认的 `main` 目标。
3. PR 标题使用 `[A] 行岳 · 本次交付内容`。按[提审模板](../../.github/PULL_REQUEST_TEMPLATE.md)写明起点、操作方法、验收、已知局限与素材来源。把 PR 链接和 `git rev-parse HEAD` 发给主负责人。后续修订继续提交到本分支，保留审核历史。

### 方式二 · 发回一份离线提交包

无可写远端时，在干净、已提交的任务分支执行以下命令。

```sh
node tools/raid/team.mjs bundle A upstream/integration/raid-r2
```

命令生成并校验 `.cache/raid-A-提交号.bundle`。Git bundle 是只带本任务新增提交的文件，需要主负责人已有共同历史。把文件、命令显示的起点和终点、验收说明一起交回。工具会检查所有中间提交的路径。含多条分支合并记录时优先走 PR。

## 出现冲突时

先关注任务内可以独立完成的部分。若需要共享接口，在 `docs/raid/deliveries/A/` 写下最小样例、旧接口缺了什么、期待的输入输出。主负责人决定如何兼容。不要为通过测试而改共用检查器、调整战斗数值或覆盖另一边的提交。集成后再从最新接收分支开下一项。
