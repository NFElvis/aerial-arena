# 0.27.0 · 终场导播、视角选单和主界面音乐

2026 年 12 月 16 日　[玩法](../PLAYING.md) · [项目首页](../../README.md) · [上一版](flight-v26.md)

## 终场能看清什么

云岬群岛这一局，原先的特写只能看到接触点亮起。调整取景和末段速度后，接触之前已经能看见从右侧入画的物体。录像保留原有对局结果与时间。以下是同一场比赛的游戏截图。

| [接触前 5 毫秒](http://127.0.0.1:4179/?silent=1&watch=duel&map=coast&seed=1&physics=realistic&ending=1&shot=approach) | [定格](http://127.0.0.1:4179/?silent=1&watch=duel&map=coast&seed=1&physics=realistic&ending=1&shot=contact) |
| --- | --- |
| ![接触前](../media/flight-v27-approach.jpg) | ![出局瞬间](../media/flight-v27-contact.jpg) |

1. 打开[完整终场](http://127.0.0.1:4179/?silent=1&watch=duel&map=coast&seed=1&physics=realistic&ending=1)。导播先用 1 秒展示两机的位置，镜头切近后逐渐放慢。把录像最后 1.4 秒和后续的画面效果合在一起，这一段约 5.3 秒。记录很短时直接跟拍，避免反复切换。
2. 点「定格」，打开视角选单，选「观察」拖动。进度仍在同一个位置。主爆炸晚于接触画面，结果移到左下角。选「特写」会从头跟拍出局机，选「同框」则保持两机视角。
3. 用[普通观战入口](http://127.0.0.1:4179/?silent=1&watch=duel&map=coast&seed=1&physics=realistic&view=observe)四倍速看到最后，实测自动过场进入红方获胜的报告。点「回看终场」再打开视角菜单，播放暂停。方向键加回车可选择观察视角。手动回看播完会停住，点「重播」可继续复查。
4. [霜脊峡湾时间到](http://127.0.0.1:4179/?silent=1&watch=duel&map=fjord&seed=1237&physics=classic&ending=1)时蓝方从 60% 降至 56%，红方从 94% 降至 58%，红方领先 2 个百分点。回看时可以一直停留对照。

| 在相同的出局时刻转到另一侧 | 时间到的机况对比 |
| --- | --- |
| ![观察角度](../media/flight-v27-observe.jpg) | ![最后 30 秒](../media/flight-v27-score.jpg) |

## 整局回放和观战

在 [960 × 540 的复查场景](http://127.0.0.1:4179/?silent=1&watch=duel&map=coast&seed=1&physics=realistic&frame=646)中，点「视角」直接选「观察」，左键拖动、滚轮拉近再换战机。两次读数都停在第 646 帧，镜头保持相对角度。按 C 打开菜单改选「同框」，当前战机在前景。普通观战也实测了播放中拖动。整局回放沿用原来的进度、逐帧和接管操作。

| 十种双机视角 | 暂停拖动后 |
| --- | --- |
| ![视角选单](../media/flight-v27-menu.jpg) | ![整局回放观察](../media/flight-v27-drag.jpg) |

## 音乐与设置

在[静音主界面](http://127.0.0.1:4179/?silent=1)分别选择「霜潮」和「Daredevil」，刷新后仍分别选中，原有的战斗连播开关和两个音量都保留。测试后恢复为「旋风华尔兹」和「关闭战斗音乐」。正常入口点播放才开始听主界面音乐。两套曲目和音量可以跨刷新保存，播放进度只在本次打开网页期间保留。

| 主界面音乐栏 | [四种操控模式](http://127.0.0.1:4179/?silent=1&settings=control) |
| --- | --- |
| ![独立选歌](../media/flight-v27-music.jpg) | ![操控说明](../media/flight-v27-controls.jpg) |

## 验证范围

- Node.js 24 下运行 `npm run check`、`npm test`、`npm run build` 和 `node tools/personal-copy.mjs`。458 项测试全部通过，个人离线版带有本机精选 11 首。标准单文件和源代码包不含个人录音。
- 浏览器在 1280 × 720、960 × 540 和 390 × 740 下分项检查。全程静音，未录制系统声音。以模拟播放器检验点击播放、暂停、分别续播、移除和静音。未实际外放评价音质，也未连接实体手柄。
- 两机距离很远时，远处的飞机仍可能很小。特写根据录像选取侧面，复杂山地和极端翻滚仍需更多实战样本。当前保留原始飞机位置和胜负规则。
