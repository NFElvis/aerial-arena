# 0.29.0 · 从追击到胜方掠过

2026 年 12 月 16 日　[玩法](../PLAYING.md) · [上一版实测](flight-v28.md)

## 七段终场

七局都是拟真规则、两架隼影、蓝方游隼对红方夜枭。下表链接从对应对局的终场开始，使用本机 4179 端口并保持静音。前六段使用导播，最后一段主动选择出局方。时间是合辑中的起点。

| 起点 | 对局与开局编号 | 观察重点 |
| --- | --- | --- |
| 0.00 秒 | [云岬群岛 1](http://127.0.0.1:4179/?silent=1&watch=duel&map=coast&physics=realistic&seed=1&ending=1) | 从红方身后切入随行，在接触前回到蓝方近景。带火下坠后，红方以 44% 机况掠过海面。 |
| 7.13 秒 | [暮湾新城 7](http://127.0.0.1:4179/?silent=1&watch=duel&map=city&physics=realistic&seed=7&ending=1) | 蓝方只剩 2 点机况。先从红方身后看见接触，再看尾部受损的蓝方翻滚。 |
| 14.75 秒 | [云岬群岛 9](http://127.0.0.1:4179/?silent=1&watch=duel&map=coast&physics=realistic&seed=9&ending=1) | 右翼损伤很重。右翼从原模型分开，机身和另一侧机翼继续翻转。 |
| 21.48 秒 | [赤砂峡谷 9](http://127.0.0.1:4179/?silent=1&watch=duel&map=canyon&physics=realistic&seed=9&ending=1) | 机身重创，保留剧烈解体，烟雾和碎片晚于接触。 |
| 28.38 秒 | [云岬群岛 5](http://127.0.0.1:4179/?silent=1&watch=duel&map=coast&physics=realistic&seed=5&ending=1) | 蓝方同样只剩 2 点机况，机体沿原方向滑坠，保留完整轮廓。 |
| 36.00 秒 | [霜脊峡湾 0](http://127.0.0.1:4179/?silent=1&watch=duel&map=fjord&physics=realistic&seed=0&ending=1) | 蓝方曾落后 28 点机况，最后保留 72%。黑烟从极光前划过后，切回蓝方飞越雪峰。 |
| 43.62 秒 | [暮湾新城 3](http://127.0.0.1:4179/?silent=1&watch=duel&map=city&physics=realistic&seed=3&ending=1&endView=reverse) | 从红方回望来向，跟住出局机直到片尾。蓝方最终剩余 22%。 |

| [随行](http://127.0.0.1:4179/?silent=1&watch=duel&map=coast&physics=realistic&seed=1&ending=1&shot=ride) | [出局方回望](http://127.0.0.1:4179/?silent=1&watch=duel&map=city&physics=realistic&seed=3&ending=1&endView=reverse) |
| --- | --- |
| ![从航迹旁看向云下的对手](../media/flight-v29-ride.jpg) | ![暮湾新城上空从出局方回望](../media/flight-v29-reverse.jpg) |
| [单翼脱落](http://127.0.0.1:4179/?silent=1&watch=duel&map=coast&physics=realistic&seed=9&ending=1&shot=burst) | [失控翻滚](http://127.0.0.1:4179/?silent=1&watch=duel&map=city&physics=realistic&seed=7&ending=1&shot=fall) |
| ![一侧机翼脱离主体](../media/flight-v29-wing.jpg) | ![机身翻转，烟迹保留原航向](../media/flight-v29-spin.jpg) |
| [带火下坠](http://127.0.0.1:4179/?silent=1&watch=duel&map=fjord&physics=realistic&seed=0&ending=1&shot=fall) | [胜方飞越](http://127.0.0.1:4179/?silent=1&watch=duel&map=fjord&physics=realistic&seed=0&ending=1&shot=hero) |
| ![极光下的烟迹与火焰](../media/flight-v29-fire.jpg) | ![曾落后 28 点的蓝方掠过雪峰](../media/flight-v29-hero.jpg) |

## 镜头和结果的关系

- 比赛结束前，只从本局连续记录中取画面。相邻两帧之间平滑显示，保持原来的接触顺序。贴身追击尽量留在胜方身后。随行要求能追溯至离架前且中途没有缺帧。截短的接管录像保留能完整看到的部分。
- 真人落败时优先从自己这一侧回望，不追加对手的庆祝镜头。撞地直接跟住出局机。双机相撞先看交会。双方出局没有胜方镜头。时间到沿用机况对比。
- 剩余机况到零决定出局。演出参考损伤部位、擦碰程度与最后接触记录。严重正撞或重创的机身可解体，一侧重损可折翼，动力段损伤可带火，尾部重损可翻滚，轻擦或较轻的最后一次接触可以整机滑坠。阈值属于游戏演出取值。同一份录像重复播放，结果保持一致。
- 判定之后只使用末帧的朝向、速度和受损状态推演短暂画面。烟、零件和断翼随回放时间取样。碰到地形时缩短镜头，胜方前方空间不足时省去飞越。没有新的碰撞判定、额外得分或接管记录。
- 胜方掠过时显示剩余机况。曾落后 20 点以上才写逆转，差值取可用录像中双方机况的最大差，排除结束那一帧。

## 已验证和限制

- 类型检查、477 项测试、标准网页和个人离线版构建通过。新增测试见 [终场故事和画面](../../tests/finish-story.test.mjs)。额外按每秒 60 帧取样检查 15 局和 1 个正撞开局的时间顺序，随行镜头中的跟随对象均能在画面内找到。残血轻擦和近地极限用构造场景验证。
- 浏览器中，云岬群岛开局 1 在接触前 0.47 秒切换胜方、出局方和随行，保持同一时间。点击定格、继续、片尾再次定格均可操作。暮湾新城开局 7 没有随行入口，可以直接切观察。
- 本机 `versions/0.29.0/replays/Aerial-Arena-0.29.0-Finales.mp4` 含七章，1920 × 1080，每秒 60 帧，共 3,064 帧。通过游戏绘制程序逐帧导出，省略操作按钮，保留片内字幕。逐段和整片解码检查通过。影片没有音轨，未外放、录音或改变系统音量。普通游戏会按镜头调用已有非音乐音效，未做听感验收。
- 录像样本来自电脑对局。实际驾驶时的情绪、是否愿意连续看完，以及穿云和贴近建筑时两架飞机能否同时看清，仍需更多真人对局验证。
