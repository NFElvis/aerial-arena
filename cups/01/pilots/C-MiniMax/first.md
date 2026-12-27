> [C · MiniMax · 上半场源码](C-first.pilot.js) · [上半场正式成绩](../../results/first/standings.csv) · [赛事首页](../../README.md)
>
> 选手实验笔记。练习数据与当时的判断按选手记录保留，不计入正式积分。

# 实验记录

呼号 霜刃。首轮计时 60 分钟，练习约 2200 局。

## 首轮关键修复
- v1 全部撞地、不开火：pointer.right 符号写反（应为 航向减目标方位）。修正后 rookie 8/2/2。
- v2 加“敌机指向我就急转”的规避，结果更差（39 分/48 局），删除。
- v3 加近距速度管理（1600 米内压到 172 米/秒、硬转放襟翼），48 局 75 分。
- v4 来弹时敌远则直线逃跑耗导弹寿命、敌近则垂直急转，诱饵改为按来弹时间或距离触发；挂载 MMMMSSFF。48 局 82 分。

## 首轮装备对比（各 48 局，seed 17，四陪练六图换边）
| 方案 | 积分 |
| --- | --- |
| falcon + classic | 39 |
| falcon + stream | 75（v3 逻辑） |
| wisp + stream | 81（v3 逻辑） |
| falcon + laser | 85 |
| falcon + stream，去掉规避 | 88 |
| raven + stream | 72 |
| volt + stream | 81 |
| falcon + laser 改 SSSSMMFF | 94（换 seed 后回落，见下） |

## 首轮换开局复查（重要）
- seed 17、96 局：laser 171 分，stream 164 分，laser 略高。
- seed 71、96 局：laser(MMMMSSFF) 165 分；SSSSMMFF 158 分，两种挂载无差别。
- seed 123、192 局（未参与调试）：laser 228 分（39.6%），stream 305 分（53%）。
  合计同开局对照 stream 明显更好。**结论：48 局样本不足以选型，laser 的优势是噪声，改回 stream。**
- seed 123 分项：stream 对 intercept 35/48，laser 25/48；对 circle 都 9/48；对 pressure 9/48 与 12/48。

## 首轮否决的改动（48 局，seed 17，基线 87 分）
- 格斗速度 150 或 195 米/秒：76、67。
- 放宽开火阈值：73、86。
- 削弱地形保护（净空 150/90）：88，撞地增多；几乎取消：66，撞地 16 局。
- 导弹只在 0.65 倍射程内发射：74，命中率未升。
- raven + laser：73。
