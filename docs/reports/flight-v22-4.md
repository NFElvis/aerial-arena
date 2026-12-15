# 0.22.4 · 优香 2.0 与标准座舱

打开[座舱告警设置](http://127.0.0.1:4179/?settings=voice)，先选语音包，再选语言。默认沿用原有标准座舱选择。优香首次选择时使用中文。两包各自记住语言或仅提示音，切换时先取消未完的试听。语音包切换不影响音乐和其他声音设置。

| 语音包 | 支持语言 | 数量 |
| --- | --- | ---: |
| 标准座舱 | 中文、英语、俄语 | 24 |
| 优香 2.0 | 中文、英语、日语 | 24 |

## 录音选择

玩家提供的 `优香_语音告警_2.0` 包含三个语言目录。只从各目录下的 `aircraft_gui.assets.bank` 读取选定的语音。下表省略原条目的 `vws_` 前缀。加号表示同一套录音里的两条短句连续播报。

| 游戏告警 | 优香中文 | 优香英语 | 优香日语 |
| --- | --- | --- | --- |
| 拉起 | pull_up | pull_up | pull_up |
| 过载 | over_g | over_g | over_g |
| 高度过低 | altitude | altitude | altitude |
| 迎角过大 | critical_angle | critical_angle | critical_angle |
| 动力失效 | engine_failure | engine_failure | engine_failure |
| 危险接近 | caution | dangerous_close | caution |
| 被锁定 | attack_air | warning + lock | attack_air |
| 导弹来袭 | warning + missile | warning + missile | warning + missile |

中日两版的 `dangerous_close` 实际是近地警告，遇到两机接近时选用“注意”，配合原有电子音与画面。被锁定时，中日两版使用空中雷达告警，英语使用警告和锁定的组合。保留原录音语义。未新增游戏尚未模拟的故障提醒，也没有引入包内的菜单或结算音效。

## 处理和检查

新包 24 个成品共 124,164 字节，位于 `assets/cockpit-voice/yuuka/`。去低频噪声、调整音量并转为单声道 22,050 赫兹的 MP3。保留原始文件和标准座舱 24 个成品。可选导入脚本 `tools/prepare-yuuka.py` 接收三种语言的父目录，使用 Python、numpy 和 soundfile 0.14。日常运行与构建无需原包。

核对标准包每个文件与 0.22.3 源码快照完全一致。代码检查、构建和 333 项测试通过，浏览器独立静音页通过 58 项检查，包括在内存中逐一比对 48 条语音。静音游戏页实测中文、英语、日语选项，刷新后优香日语保留，换回标准仍为原中文。已恢复测试前选择。测试没有向玩家设备外放或采集系统音频。
