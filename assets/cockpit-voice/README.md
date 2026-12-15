# 座舱语音

0.22.4 增加独立的 `yuuka/`（优香 2.0），含中文、英语和日语共 24 条提示。由玩家提供的声音包提取，仅选择适合八类现有告警的台词。对应关系和导入方式见[双语音包实测](../../docs/reports/flight-v22-4.md)。

## 标准座舱 · 中文、英语和俄语

0.22.1 使用 24 个独立短句，共 164,952 字节。每种语言的八类告警统一使用玩家提供的本地 `vws/` 中同一位说话者的录音。没有改动原件。下表中的名称省略了 `vws_` 前缀和 `.wav` 后缀。加号表示同一个人的两条短句，中间留 50 毫秒间隔。

| 游戏提示 | 中文 xiao906 | 英语 betty | 俄语 rita |
| --- | --- | --- | --- |
| 高度过低 | low_consumables | altitude | altitude |
| 迎角过大 | critical_angle | critical_angle | critical_angle |
| 危险接近 | dangerous_close | dangerous_close | dangerous_close |
| 动力失效 | engine_failure | engine_failure | engine_failure |
| 拉起 | pull_up | pull_up | pull_up |
| 过载 | over_g | over_g | over_g |
| 被锁定 | attack_air | warning + lock | attack_air |
| 导弹来袭 | warning + missile_launch | missile | missile |

按实际台词选取。中文 `low_consumables` 读“高度过低”，`critical_altitude` 读“决断高度”。俄语 `lock` 读“允许发射”，`lock_cockpit` 是关闭座舱盖的提醒。俄语被锁定时采用空中雷达威胁提示，来袭用“导弹”短句，配合画面和电子音区分状态。这两句属于相应情境下的提示，和中文并非逐字对应。

新语音为单声道、22050 赫兹。源文件虽带 WAV 后缀，文件内容为 Ogg 格式。可选的 [导入脚本](../../tools/prepare-vws.py) 用 Python 的 `numpy` 和 `soundfile` 0.14 完成滤波、保留起音、去尾静音和响度匹配。正常构建不需要 Python。游戏通过浏览器离线解码，运行 `node tools/voice-audit.mjs` 可以验证实际调用与文件逐个对应。原始文件留在本机。

## 历史记录 · 以下八条旧语音仅用于 0.21.0 至 0.22.0

为《苍穹竞技场》离线制作的八条合成女声。一个文件只含一句话，提示音、重复间隔和播报优先级由游戏控制。两种语言均随单文件版本内嵌，不需要联网、安装语音包或调用操作系统朗读。录音与下列制作记录来自美术分支提交 `61828bf`，0.21.0 播报时降低引擎和风声。

| 文件名 | `zh/` 普通话 | 解码时长 | `en/` 美式英语 | 解码时长 |
| :-- | :-- | --: | :-- | --: |
| `pull-up.mp3` | 拉起 | 672 ms | Pull up | 605 ms |
| `over-g.mp3` | 过载 | 633 ms | Over G | 726 ms |
| `locked.mp3` | 已被锁定 | 967 ms | Enemy lock | 765 ms |
| `incoming.mp3` | 导弹来袭 | 993 ms | Missile incoming | 933 ms |

## 来源与选声

先查过 [Kenney 的 CC0 人声包及台词表](https://opengameart.org/content/voiceover-pack-40-lines) 等现成素材，未找到授权明确、台词齐全的中英双语套装。这里没有截取商业游戏音轨，也没有采集或克隆演员的声音。以下模型只用于制作，仓库不分发模型、声音向量或推理程序。

- 普通话：[Kokoro-82M-v1.1-zh](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh)（Apache-2.0），[ONNX 版本](https://huggingface.co/onnx-community/Kokoro-82M-v1.1-zh-ONNX/tree/6cc0f0d2ebe369a68b0df87c2b65c1af8c0ac3e3)。`zf_005` 和 `zf_008` 的风格向量按 2:1 混合，表中语速系数依次为 1.12、1.08、1.22、1.26。使用普通话专用版以保留“起”与“载”的声调。
- 美式英语：[Kokoro-82M v1.0](https://huggingface.co/hexgrad/Kokoro-82M)（Apache-2.0），[声音说明](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md)，[ONNX 版本](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/1939ad2a8e416c0acfeecc08a694d14ef25f2231)。`af_bella` 和 `af_kore` 的风格向量等权混合，语速系数依次为 1.01、1.04、1.04、1.075。“G”单独读字母；“Enemy lock”区别于己方锁定。

## 制作与复核

使用两版的 `onnx/model.onnx`（浮点模型），按 [Misaki](https://github.com/hexgrad/misaki) 0.9.4 词典和音标整理短句，按音标长度取风格向量，在 ONNX Runtime 1.32.0 的 CPU 后端分别渲染。供重配时对照的输入如下；普通话中的“我”“应”是模型韵母代码，不是额外台词。

| 短句 | 普通话 | 美式英语 |
| :-- | :-- | :-- |
| pull-up | `ㄌㄚ1ㄑㄧ3!` | `pˈʊl ˌʌp!` |
| over-g | `ㄍ我4ㄗㄞ4!` | `ˈOvəɹ ʤˈi!` |
| locked | `ㄧ3ㄅㄟ4/ㄙ我3ㄉ应4!` | `ˈɛnəmi lˈɑk!` |
| incoming | `ㄉㄠ3ㄉㄢ4/ㄌㄞ2ㄒㄧ2!` | `mˈɪsᵊl ˈɪnkˌʌmɪŋ!` |

人声采用轻度通话滤波（165 Hz 高通、5.95 kHz 低通，420 Hz 降 1.1 dB、2.05 kHz 升 2.7 dB）、温和压缩与首尾淡入淡出；不额外叠加底噪。FFmpeg 7.1.6 / libmp3lame 编码为单声道、24 kHz、80 kb/s 的 MP3，保留无缝播放信息，八段共 69,600 字节。

八段均解码回听。解码后逐条测量，综合响度约 −18.45 LUFS（pyloudnorm 0.2.0），最高估算真峰值 −4.88 dBTP（4 倍过采样）。另在 Chromium 158 的离线页面中，以 24、44.1、48 kHz 三种采样率用 Web Audio 分别解码并渲染八段音频，24 次均有声、无削顶。表中时长为解码后的音频长度，不含游戏另外播放的提示音。更换配音后请复测首字、节奏、峰值与两种语言的音量差。
