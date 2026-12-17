# 0.32.0 挂载、追弹和末段收尾

2026 年 12 月 17 日。基于 0.31.1（0837243）的单行命中反馈版。[机库](http://127.0.0.1:4179/?hangar=arms&pack=DDDDMSNB&missile=twin)、[隼影对局](http://127.0.0.1:4179/?fly=duel&jet=falcon&gun=classic&pack=DDDDMSNB&missile=twin&red_jet=falcon&red_gun=classic&red_pack=MMMMSSLB&red_missile=standard&map=caldera&level=hunter&seed=346)、[半速追弹](http://127.0.0.1:4179/?watch=duel&blue=hunter&red=hunter&seed=346&map=caldera&jet=falcon&gun=classic&pack=DDDDMSNB&missile=twin&red_gun=classic&red_pack=MMMMSSLB&red_missile=standard&view=trail&frame=756&rate=0.5)、[岩鹰特写](http://127.0.0.1:4179/?watch=duel&blue=hunter&red=hunter&seed=310&map=coast&jet=falcon&gun=classic&pack=RRMSLLNB&missile=comet&red_gun=classic&red_pack=MMMMSSLB&red_missile=standard&view=trail&frame=640&rate=0.5)、[碎云擦伤](http://127.0.0.1:4179/?watch=duel&blue=hunter&red=hunter&seed=328&map=fjord&jet=falcon&gun=heavy&pack=MMSSNNFB&missile=nova&red_gun=heavy&red_pack=MMMMSSLB&red_missile=standard&view=trail&frame=5039&rate=0.5)。

## 玩法与画面

八个位置按机头朝向玩家时的顺序展示，实际左右以飞行员为准。点一个位置只标记对应物件。点已装备弹种的名称改变首选。选整套方案只会改变挂载和首选。八格可留空，叠羽、岩鹰和双岚都按组增减。五机使用相同规则。本轮不把不存在于当前模型的机腹挂点画进菜单。

![隼影整备与机翼位置](../media/v32-hangar.jpg)

在整备页点「试战」，默认回看本方第一次离架前的片段，使用半速追弹镜头。试战仍按正常决策运行，若本方没有离架记录就回到普通镜头。观战、回放可以手动切到「追弹」。真人操控不强制切镜。无论在哪一拍接管，都以该模拟步为起点。

[看叠羽离架的实机截图](../media/v32-trial.jpg) · [查看碎云擦伤和对手机体同框](../media/v32-hit-graze.jpg)

![岩鹰在云岬群岛上空](../media/v32-rock.jpg)

| 游戏选择 | 玩家能察觉的差异 |
| --- | --- |
| 猎隼、流光 | 基准匀速连发与先提速后积热。流光短暂停顿仍保留部分转速 |
| 雷鸣、星弦 | 等停火充能与追求连续接触。星弦停火回充，脱离后聚焦消退 |
| 双岚 | 单击承诺三对，余量不足时打完余量。切换等到本轮结束，备用仓独立恢复 |
| 青隼、雨燕 | 青隼保持简单。雨燕只有首轮落空才有一次提前接续，切走或耗尽即失效 |
| 长空 | 开局准备 9 秒，单独恢复。独立倒计时不会因换组重置 |
| 碎云 | 正中和擦伤互斥。擦伤反馈比正中轻，完全落空没有命中闪光 |
| 叠羽 | 两拍间隔 22 个模拟步。第一拍已落空或已命中都要等第二拍单独结算，提前结束的比赛除外 |
| 岩鹰 | 两格只放一件。每件在机时滚转上限降低 4 个百分点，离架自动卸重，无切换减重 |
| 诱饵舱、加力舱 | 有限次数的额外储备，或更长的持续加力时间。两者均占用携带位置 |

## 对照局

工具为 [stores-review.mjs](../../tools/stores-review.mjs)，复现命令在文末。所有对局都使用隼影，两侧主武器一致。六图各选四个开局，轮换四个主武器，每局交换座次再跑一次。对手固定均衡，双方为游隼。每套 48 场。这里的胜数统计被测方案，打满时间也按游戏原有判胜规则计入。

下表是加长空预热前的第二轮 384 场。首轮另跑过 144 场，缠斗原有四枚和双岚，24 场里有 17 场耗尽。本轮让缠斗与炮战分开，缠斗不再固定带双岚。样本量和方案均有变化，不能把两轮数字当作单因素试验。

| 方案 | 胜 | 平 | 打满时间 | 最后一件已结算且对方仍在飞 | 平均时长（秒） |
| --- | ---: | ---: | ---: | ---: | ---: |
| 均衡 | 21 | 6 | 2 | 2 | 73 |
| 缠斗 | 22 | 2 | 4 | 6 | 67 |
| 双发 | 33 | 0 | 4 | 4 | 59 |
| 重载 | 31 | 2 | 3 | 0 | 64 |
| 擦击 | 21 | 2 | 3 | 5 | 71 |
| 远巡 | 42 | 2 | 1 | 0 | 48 |
| 炮战 | 24 | 4 | 5 | 10 | 70 |
| 长航 | 13 | 8 | 7 | 11 | 82 |

**开局差异**　同一批 24 场小样本中，双方都用均衡、仅让一侧首选长空，该侧赢 21 场。将远巡首选改成青隼后赢 9 场。只改长空机况分或只延长公共恢复，早段优势仍很明显。开局准备从 8 秒变为 9 秒时，同组结果跃变，表明内置飞行员的固定决策节奏对数字有很大影响。

**最终复测**　远巡保持原分值，预热阶段在后台计时。相同的 48 场重跑，远巡 21 胜 3 平，5 场打满时间，平均 73 秒。再用夜枭换一组开局，双发 9 胜、重载 8 胜、远巡 14 胜，各 24 场且无平局。这些结果说明强弱会随飞行员和开局改变。9 秒是待真人验证的选择，不能由一组电脑样本推定最终平衡。

## 真人试玩反馈

- 机炮难收尾。首次使用默认显示琥珀色提示，已有选择保留。玩家打完库存且最后一件结算后，战报记录当时对手机况及之后的命中数。接管前就打空、开局没带或终场仍在飞行的情况不臆造收尾数据。只保存在本局内存中。
- 看不出双岚的用途。明确标为机炮吊舱，方案改名为炮战。按 4 切换时遵循已有改键。
- 推杆泛红与受击混淆。红视从画面上方向下渐变，过载读数提示红视。受击仍然是短促边缘闪光。
- 方向舵用于微调机头。补充提示，未放大偏航、修改飞行辅助或放宽碰撞范围。
- 仍需真人样本。对局能否收尾、连发是否费力、两拍有没有等到第二次结果的紧张感，须分开记录。不能把换边结果或自动浏览器操作计为真人试玩。

![推杆时的过载提示](../media/v32-load.jpg)

## 复现

在 Node.js 24 下运行。当前版本直接跑全组会包含预热后的长空，不能逐项复原上表中旧的远巡结果。

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run build
node tools/stores-review.mjs 4
node tools/stores-review.mjs 4 --long
node tools/stores-review.mjs 2 --holdout
node tools/stores-review.mjs 1 --clips
```

`--long` 单测远巡。`--holdout` 换用夜枭和另一批开局。`--clips` 额外输出录像查询参数。整备穷举包含 4,814 种合法八格内容，不含首选、主武器、机型或地图的排列。

最终类型检查和 582 项自动测试通过，标准版构建为 43,592,910 字节。示例程序分别带叠羽和岩鹰换边两场，均正常结束。近景模型细化后曾超出渲染预算，已拆分机库特写与普通飞行的细节等级，保留原性能门槛。

在无窗口 Edge 中关闭声音，验证 1440 × 900、1280 × 720 和 390 × 844 的整备页面。检查位置标记、清空、重新混装和保存。检查回放选单、追弹视角、两拍之间接管、机库试战、负过载，以及弹体结束时的构图。武器音效使用离线录音和浏览器混音测试，全程未外放。没有使用真实手柄或实体手机。

## 武器声音复测

[声音合成](../../src/weaponAudio.ts)与[开火事件混音](../../src/weaponMix.ts)只消费已发生的画面记录。流光用连续机械声表示转速，启停、过热和换仓均单独处理。雷鸣读取离架时的威力，双岚左右声道各用一个变体。叠羽两拍分声道，碎云擦伤采用更轻的面板声。命中字幕按接触后的实际损失结算，声音仍保留各挂载的特征。

- 通过 [12 秒飞行复测](../../tools/soundcheck.mjs) 与 [武器声音离线复测](../../tools/weapon-check.mjs)。后者沿用前者的可选本机依赖，执行 `node tools/weapon-check.mjs`，录音写入 `.cache/weapon-current/`。此依赖不进入浏览器游戏或标准构建。
- 44.1 千赫兹立体声对照采用同一组开火输入。流光机外第 1.36 至 1.94 秒的均方根电平从 −27.3 升至 −19.9 分贝（以数字满幅为参照）。这是波形能量的比较，未测扬声器声压。保留飞行声的满加力场景峰值为 0.5751，动作通道归零时输出为零。
- 无窗口 Edge 离线测试完成 57 项检查，含 93 段缓存、满油门加开火、战损、各通道音量与静音、驾驶和观战语音。左右峰值分别约 0.535 和 0.553。告警与独立配乐测试信号的最大误差 0.000000143。没有接入系统输出。

## 命中反馈复测

[战果记录](../../src/hitFeedback.ts)在两机碰撞结算后、当步武器伤害结算前后取整机机况差。记录跟随比赛画面，飞行员程序的输入保持原样。只读已经发生的命中。每步为 1/60 秒，同一步接触的多发合并结算。相邻主武器命中相隔不超过 12 步会汇总。导弹与致命一击另起一条。多区同时中弹会列出各区，耐久新耗尽的部件排在前面。屏幕只显示一行战果和部位，实扣数值仅用于内部判定。

单步实扣至少 30 点提示重击。重创沿用整机机况从 35% 以上降到 35% 或以下的规则。部件提示沿用本机告警的 22% 损耗线、机况图的 60% 变红线和耐久耗尽事件。各条线只影响提示。旧版四区的机身与动力仍合并显示。终场、回放末帧与战报中的终局事件都从最后一击读取，碰撞、坠毁与时间判胜保留各自的结局。

| 静音回放 | 实际结果 | 截图 |
| --- | --- | --- |
| [左翼与尾翼连中](http://127.0.0.1:4179/?silent=1&watch=duel&blue=hunter&red=hunter&seed=346&map=caldera&jet=falcon&gun=classic&pack=DDDDMSNB&missile=twin&red_gun=classic&red_pack=MMMMSSLB&red_missile=standard&view=chase&frame=981&rate=0.5) | 第 973、976 步先后打中左翼和尾翼，各扣 2 点，合计 4 点 | [两区同列](../media/v32-hit-wings.jpg) |
| [扫射造成重创](http://127.0.0.1:4179/?silent=1&watch=duel&blue=hunter&red=hunter&seed=310&map=coast&jet=falcon&gun=classic&pack=RRMSLLNB&missile=comet&red_gun=classic&red_pack=MMMMSSLB&red_missile=standard&view=chase&frame=922&rate=0.5) | 第 905 步进入重创，第 917 步机身耐久耗尽。第 922 步显示「重创 · 机身」 | [追尾](../media/v32-hit-burst.jpg) · [小窗口座舱](../media/v32-hit-cockpit.jpg) |
| [冰谷擦伤](http://127.0.0.1:4179/?silent=1&watch=duel&blue=hunter&red=hunter&seed=328&map=fjord&jet=falcon&gun=heavy&pack=MMSSNNFB&missile=nova&red_gun=heavy&red_pack=MMMMSSLB&red_missile=standard&view=trail&frame=5039&rate=0.5) | 第 5036 步机身擦伤，扣 8 点，机身累计损耗超过变红线 | [旧提示](../media/v32-graze.jpg) · [新提示](../media/v32-hit-graze.jpg) |
| [动力舱中弹终场](http://127.0.0.1:4179/?silent=1&watch=duel&blue=hunter&red=hunter&seed=328&map=fjord&jet=falcon&gun=heavy&pack=MMSSNNFB&missile=nova&red_gun=heavy&red_pack=MMMMSSLB&red_missile=standard&ending=1&shot=burst) | 第 8059 步只剩 8 点机况，终场显示「红方被击毁 / 动力舱中弹」 | [终场](../media/v32-hit-finish.jpg) |

在无窗口 Edge 浏览器中静音核对 1440 × 900、880 × 495、667 × 375 与 390 × 844 的追尾和座舱画面。小尺寸座舱使用左侧空位，竖屏避开右下机况栏。补充[接触、连射、回放与接管测试](../../tests/hit-feedback.test.mjs)。尚未用实体手机实测。
