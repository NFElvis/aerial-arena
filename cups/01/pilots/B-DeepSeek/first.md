> [B · DeepSeek · 上半场源码](B-first.pilot.js) · [上半场正式成绩](../../results/first/standings.csv) · [赛事首页](../../README.md)
>
> 选手实验笔记。练习数据与当时的判断按选手记录保留，不计入正式积分。

# 首轮实验记录

呼号：苍穹赤隼。最终首轮装备：volt 逐电 + laser 星弦 + MMMMLLFF（青隼×4、长空×2、诱饵舱×2，共4诱饵）。

## 关键改动与实测

1. 初始 falcon/heavy/MMMMLLFF 基线（seed11，48局）：17胜3平28负，43分；对circle 0-12、pressure 0-12。主要问题：开火过严、指向未补偿、地形撞山、无失联记忆。
2. 改用 raven/laser/MMMMLLFF，加入 AA.projectile 命中预测后才开火、去掉襟翼（襟翼配 pointer 会改变配平，使机头偏离目标约0.02 rad）、pointer 提前量 0.36s、失联位置记忆追击、terrainFan 选安全侧避石峰。
   - seed11 48局：30胜0平18负，89分（rookie12-0、intercept12-0、circle1-11、pressure5-7）。
   - 地形避免后 pillars 图由0-8变为可胜，不再撞石峰。
3. 将机型换为 volt（速度/加速更高，便于脱离和保持能量），仍用 laser+MMMMLLFF：
   - seed11 48局：34胜0平14负，101分；rookie12-0、intercept12-0、circle4-8、pressure6-6。保留为正式 entrant.pilot.js 并 submit（version 3，hash d965dd43...）。
   - seed73 48局：29胜0平19负，87分；seed107 48局：28胜0平20负，83分。Rookie/intercept 基本全胜，主要失分仍在 circle（缠斗）与 pressure（导弹压制）。
4. 否决的对照：
   - 装 SSSSSSFF（雨燕×6）或 MMMMRRFF（岩鹰×2）：seed11 分别85/84分，低于101分，回退。
   - 6×青隼（MMMMMMFF）：95分，回退。
   - 机枪换 heavy：94分（pressure7-5但circle1-1-10），回退。
   - 机枪换 stream：96分，回退。
   - 提高巡航角速度190/205：95分，回退；低速恢复阈值提高到166导致频繁平飞压制火力，严重回退，否决。
   - 提前量与指向增益/机动规避实验：局部模拟改善但实战波动或回退，未替换。

## 结论与风险

- AA.projectile 精确筛选激光开火显著提高命中率（约85%+命中/发射）；但对高机动目标垂直窗口很窄，circle/pressure 仍常靠缠斗或导弹取得优势。
- 风险：对 circle/pressure 型近距缠斗/多导弹对手胜率偏低；正式比赛对手未知，最终以 entrant.pilot.js 的 version 3 为准。
