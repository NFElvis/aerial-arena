# 0.32.1　分区受击、单行提示与黑视

2026 年 12 月 17 日 · 0.32.1。基线是 [0.32.0 单行命中提示版](https://github.com/NFElvis/aerial-arena/commit/22cc5e08a5ad18467faf5aa1978216333872969a)。主武器、导弹、挂点限制及其设计取舍见[武器手册](armament-v32.md)。本轮没有改动上述数值。

## 关闭文字看受击

以下链接打开本机服务，以四分之一速度播放，隐藏界面并静音。按 H 恢复界面。链接指定开局和时刻，游戏会用本机代码重算。

| 真实对局 | 中弹步 | 观察重点 | 截图 |
| --- | ---: | --- | --- |
| [云岬群岛 · 左翼](http://127.0.0.1:4179/?silent=1&watch=duel&blue=hunter&red=hunter&seed=456&map=coast&jet=falcon&gun=classic&pack=MMMMSSLB&missile=standard&red_gun=classic&red_pack=MMMMSSLB&red_missile=standard&view=chase&at=42.63&rate=0.25&clean=1) | 2585 | 左侧向外甩出浅色火星，单侧带出短烟迹，左翼下沉 | [追尾](../media/v32-1-wing.jpg) |
| [霜脊峡湾 · 尾翼](http://127.0.0.1:4179/?silent=1&watch=duel&blue=hunter&red=hunter&seed=446&map=fjord&jet=falcon&gun=classic&pack=MMMMSSLB&missile=standard&red_gun=classic&red_pack=MMMMSSLB&red_missile=standard&view=chase&at=70.23&rate=0.25&clean=1) | 4241 | 机尾甩动，火星沿尾翼方向散开，烟迹断续 | [追尾](../media/v32-1-tail.jpg) |
| [暮湾新城 · 动力舱](http://127.0.0.1:4179/?silent=1&watch=duel&blue=hunter&red=hunter&seed=315&map=city&jet=falcon&gun=classic&pack=MMMMSSLB&missile=standard&red_gun=classic&red_pack=MMMMSSLB&red_missile=standard&view=chase&at=29.55&rate=0.25&clean=1) | 1800 | 受损侧喷口短暂喷火，尾焰不稳，拖出较暗烟迹 | [追尾](../media/v32-1-engine.jpg) |
| [霜脊峡湾 · 机身](http://127.0.0.1:4179/?silent=1&watch=duel&blue=hunter&red=hunter&seed=310&map=fjord&jet=falcon&gun=classic&pack=MMMMSSLB&missile=standard&red_gun=classic&red_pack=MMMMSSLB&red_missile=standard&view=chase&at=11.45&rate=0.25&clean=1) | 714 | 较集中的短闪和灰烟，机头轻微下沉 | — |

## 运动与位置

当前八格拟真对局中，一次直接接触超过 4 点时，会给机体增加一小段转动趋势。正常飞行控制从下一步开始对抗这次偏转，鼠标指向不受改写。两侧机翼按方向相抵。机身仅在单发至少 30 点时有轻微下沉。擦伤只计原有损伤，不加直接撞击造成的转动。

用隼影以 185 米/秒平飞，在相同位置分别注入 34 点接触，测试方法见 [impact-response.test.mjs](../../tests/impact-response.test.mjs)。以下是固定条件下的对照，不代表每一场遭遇。

| 测试 | 0.32.0 | 0.32.1 |
| --- | ---: | ---: |
| 左翼命中后 0.2 秒向左偏滚 | 1.28° | 4.29° |
| 右翼命中后 0.2 秒向右偏滚 | 1.28° | 4.29° |
| 左翼命中后 1 秒向左偏滚 | 1.98° | 2.01° |
| 尾翼命中后 0.2 秒机头水平偏转幅度 | 0.00° | 0.97° |

各部位只保存最强的直接命中位置。烧蚀附在机体表面，烟迹按各历史时刻的受损情况重建。近炸没有直接接触点，不会凭空画出破口。原本能看到的短促来袭闪光和右侧本机仪表保留。更改姿态会改变后续交火，0.32.0 的胜率记录只适用于当时构建。

## 声音与黑视

翼面受击使用金属撕扯和薄板振动。尾翼有两次不等间隔的敲击，动力舱有低沉抖动和泄气声，机身是居中的闷响。自身受击声比打中对方的确认声更近。主武器连中时限制重复发声，同一发的声音变化跟随事件编号。终场在接触时先发出部件声，后面再按结局播放解体或失控声。

无窗口浏览器中用离线混音验证 62 项，未接入扬声器。四点入射样本的左翼受击左右声道有效幅度为 0.0598 和 0.0148，右翼为 0.0127 和 0.0486，机身为 0.0489 和 0.0489。这是方向和信号检查，尚未做玩家听辨统计。

在个人驾驶中打开「过载视野」后持续拉起，实测[黑视与 +8.8 倍重力读数](../media/v32-1-blackout.jpg)，以及[松杆恢复](../media/v32-1-recovery.jpg)。最高强度下不变暗的中央区域半径由画面半轴的 54% 调至 30%，外围最深处不透明度由 67% 调至 80%。保留原来的起效与消退时间、负过载红视和仪表显示。观战和回放不模拟黑视。

## 验证

类型检查、588 项自动测试、标准版单文件构建通过。标准版 43,601,297 字节。在 Edge 浏览器检查单行提示、无文字回放、动力舱、左翼、尾翼和黑视。自动测试还覆盖右翼、机身、同帧双翼、轻弹、擦伤、烟迹回退、接管与主武器连中变体。

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run build
node tools/voice-audit.mjs
```
