# 主负责人合并清单

[协作者开工入口](START.md) · [任务边界](WORK.md) · [R1 原始交付](https://github.com/NFElvis/aerial-arena/commit/55227ce1d918611c5da74833a4c67666c3093b45)

## 长期分工

主负责人在 `lead/raid-core` 或新的专用分支工作。接管多人模拟、通用目标与伤害、王牌关卡、玩家操作、正式比赛工具、版本与最终合并。协作者在自己的仓库副本上优先交付 A、C、D、E 的巨兽专属内容。一项只对应一份提审。不要对同一组源码同时开两份整合工作。

当前王牌开发版为 [R6 余烬](HANDOFF.md)，共享接口见 [R2 日蚀行动](R2.md)。行岳与长昼均未接入 R6 正式战斗。保留 `main` 首届比赛和 `combat/tempo-e8` 的历史。所有第二期模块仍用 `integration/raid-r2` 集中复核。集成线通过验收后再单独决定发布，不在本流程更新默认分支。

主负责人已提供分区导出、分段碰撞和部件失效接口。A 和 C 交出外形与战术后接入实际部件，D 接收离舰点，E 订阅战斗事件。先按独立试验验收，再将真实战斗数据接到表现上。巨兽部署后还需专测多目标感知、武器切换和地面载具运动。

## 收件与试合

先看 PR 链接、来源账号、目标分支、提交号、任务说明和源码差异。由主负责人账户在**可信的集成副本**操作。下面以 A 和 PR 123 示范，数字、提交和目录名要换成实际值。接收方原仓库远端名为 `origin`。不要把示例编号当成待处理请求。

```sh
git fetch origin refs/heads/integration/raid-r2:refs/remotes/origin/integration/raid-r2
git fetch origin refs/pull/123/head:refs/remotes/review/pr-123
git rev-parse origin/integration/raid-r2 review/pr-123
git log --oneline origin/integration/raid-r2..review/pr-123
git diff --stat origin/integration/raid-r2...review/pr-123
git diff --check origin/integration/raid-r2...review/pr-123
node tools/raid/team.mjs check A origin/integration/raid-r2 review/pr-123
```

收到离线提交包时用下面三条替代获取 PR 的命令。先核对 `list-heads` 中的提交与协作者发来的终点一致。把 `review/ally-a` 用作待验收引用。若前置提交缺失，先从原仓库取回，不用强制覆盖。

```sh
git bundle verify incoming.bundle
git bundle list-heads incoming.bundle
git fetch incoming.bundle HEAD:refs/remotes/review/ally-a
```

用可信版本的 `team.mjs` 先检查范围，另行人工审查补丁。检查源文件、素材出处、外部请求和新增脚本。范围检查只匹配文件名，不能证明代码可信。遇到越界改动请分开提审，不能直接丢弃对方文件。未审查的构建、测试、页面与本地导播模块都可能执行代码。另一个 Git 工作目录只能隔离改动，不能隔离系统权限。对不确定的外来提交使用没有凭据和私人文件的隔离环境。

确认代码后，从当前最新集成提交另建候选工作目录：

```sh
git worktree add -b review/merge-123 ../arena-review-123 origin/integration/raid-r2
cd ../arena-review-123
git merge --no-ff --no-commit review/pr-123
git status -sb
git diff --cached --check
npm ci
node tools/raid/verify.mjs
```

如果有冲突，在候选目录协调双方意图。不要整文件偏向一方覆盖另一方。若暂时无法处理，仅在确定是本次新建、无他人工作的候选目录中取消本次试合，原开发目录保持不变。

## 验收与最终合并

1. 类型、独立构建、双工作台、练习引擎一致性、E8 与各代组队测试、协作者模块测试和首届比赛材料均应通过。检查预览时用 `dist/raid-labs/`，防止读到离线工作台暂存的脚本。含 R6 的候选版本按[王牌战验收](HANDOFF.md#复测清单)额外检查驾驶、音轨和三场内置录像。
2. 模型任务补看全景、近景、遮挡、损毁、倒放。导播任务检查 4608、4631、4672，再换未提供的开局。画面或输入改动用 `node tests/raid/browser.mjs`，环境配置见 [R1 验收](README.md#验证)。模拟或规则改动还需复跑配对样本和双程序训练，核对旧录像兼容性，保留旧版入口。
3. 合并前重新获取目标与来源分支。若任一提交变化，在最新基线上重新试合。PR 用 GitHub 合并并保留两边的历史，核对目标与刚审核的来源提交。只在原仓库的 `integration/raid-r2` 合并，不同时推送本地试合提交。离线包或没有 PR 的本地分支验收通过后，由主负责人提交本地合并并普通推送到集成线，远端变动导致拒绝时先重新集成。
4. 合并后读回远端提交，核对两个父分支的提交均已包含。对外报告已合并内容、提交号、验收结果和剩余问题。共享接口的正式接线由主负责人另开提交，避免把未验证的试制件直接切为默认玩法。

`.github/workflows/raid-review.yml` 为指向集成分支的 PR 准备了只读权限的自动检查。触发情况以真实 PR 页面为准。合并仍由主负责人决定。未收到 PR 链接或离线提交包时，没有可合并的协作者改动。
