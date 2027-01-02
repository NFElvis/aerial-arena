# 当前交接 · R15C.1 实战练习

2027-01-02 收工。**下一轮尚未开工。** 新会话先读 [工程约定](../../AGENTS.md) 和 [本次收工记录](R15C1-CLOSE.md)，核对实际状态。只要求交接、熟悉或建议时只读汇报。

| 需要什么 | 从哪里开始 |
|---|---|
| 换会话 | [可复制的提示词](NEXT-SESSION.md) · [工作树与登记](SESSION.md) |
| 运行游戏 | [构建入口](../../README.md) · [玩法](../PLAYING.md) · [当期计划](R15C1-PLAN.md) · [验收](R15C1.md) |
| 源码 | 主开发目录 `aerial-arena-raid`，集成分支 `lead/raid-core`。游戏代码 `c58b70f`，成品 R15C.1，对战规则 AA-R15C。发布查远端 `main`。 |
| 战术与比赛 | [原四席复盘](TRIAL-OPEN-RESULTS.md) · [战术实验](TACTICS-RESULTS.md) · [R15C](R15C.md) · [Opus 补测与下一步](R15C1-CLOSE.md) |
| 旧交接 | [历次记录](HISTORY-R11-R15C1.md) · [路线](ROADMAP.md)。旧版的“当前”与授权只对应写作当日。 |

## 先核对

```powershell
git status -sb
git log -5 --oneline
git worktree list
git ls-remote origin refs/heads/main refs/heads/archive/cup-01
Get-ChildItem -LiteralPath '..\苍穹竞技场-协作登记' | Sort-Object LastWriteTime -Descending | Select-Object -First 6
```

本机根目录 `D:\AI-Projects\Codex work`。直接试玩 `苍穹竞技场-R15C.1-实战练习-20270102\苍穹竞技场.html`。旧路径查 `苍穹竞技场-历史版本\目录索引.md`。未跟踪的 `docs/raid/R10-THEATER-DESIGN.md` 留在主开发树，勿覆盖。首届 `aerial-arena`、E8、网页站和视频工程均单独保留。

## 接下来解决什么

用户优先双机策略、真人手感与比赛观赏性。四席邀请测试已结束，Opus 5.6 外部交卷已独立补测，原榜不变。现版原四席 288 局中 241 局开局迎头互射，99 局随后长盘旋。Opus 对四席 192 局中分别为 165 和 16。两种现象要分开研究，不能用单个强程序证明平衡已经解决。

射击训练诊断、远弹持续观察、掩护与再切入均为建议，尚未改规则。下一轮按用户明确委托先登记和写计划。R15.1、R16、第二届冻结和开赛均暂停。不要重启旧赛区、擅自调用付费选手或发布。
