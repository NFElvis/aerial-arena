# 苍穹竞技场 · 配乐原档与署名

本机版和公开版共用[七首内置曲目](../../src/featuredMusic.ts)，大厅两首，默认《天际线》，战斗五首，默认《终点》。两版均按 `SHA256SUMS` 检查原档，在音乐栏提供署名。本机网页内嵌录音，公开试玩从同一站点按需读取。个人精选另由本机加载。

## OpenGameArt 的四份录音

这四份录音来自 [dot/bgm-20261216 的原档提交](https://github.com/NFElvis/aerial-arena/commit/842827edb932bcf8be00be94e99c476cd410541e)，共 24,915,110 字节（约 23.8 MiB）。两首 MP3 和一首 WAV 保持作者原文件，《Col Legno》由该分支转换为 FLAC，原档核验方法见下。游戏自 0.30.4 起收录这四首。

| 位置建议 | 作品、作者与授权来源 | 公开下载的最高原始音频与入库格式 | 原帖下载 / 收藏 |
| --- | --- | --- | ---: |
| 主菜单 · 滑出前 | **The Field Of Dreams** — pauliuw，[作者原帖](https://opengameart.org/content/the-field-of-dreams) | [MP3](https://opengameart.org/sites/default/files/the_field_of_dreams.mp3)，约 320 kb/s，3,385,581 B，1:24.64 | 10,918 / 254 |
| 战斗 · 逼近／追逐 | **Col Legno** — Vehicle，[作者原帖](https://opengameart.org/content/col-legno) | [作者 WAV](https://opengameart.org/sites/default/files/Vehicle%20-%20OGA%20-%20Col%20Legno.wav) 12,688,884 B；入库为同样本 FLAC 16-bit，6,222,280 B，1:11.93 | 625 / 14 |
| 战斗 · 壮阔交锋 | **Battle Theme A** — cynicmusic / The Cynic Project，[作者原帖](https://opengameart.org/content/battle-theme-a)，[cynicmusic.com](https://cynicmusic.com/) · [pixelsphere.org](https://pixelsphere.org/) | [MP3](https://opengameart.org/sites/default/files/battleThemeA.mp3)，可变码率均值约 274 kb/s，3,289,143 B，1:35.90 | 20,108 / 275 |
| 战斗 · 高强度对决 | **Fight for Better Future [Rock/Metal]** — nene，[作者原帖](https://opengameart.org/content/fight-for-better-future-rockmetal) | [WAV](https://opengameart.org/sites/default/files/fight_for_better_future.wav)，PCM 16-bit，12,018,106 B，1:08.13 | 654 / 26 |

均为双声道 44.1 kHz。原帖上的乐谱和 MIDI 不是这份录音的无损文件；两首 MP3 没有找到可确证的公开原版无损录音，因此保留作者发布的 MP3，不转成 WAV 冒充更高音质。数字来自 2026-12-16 读取的作者原帖，为素材页对应录音的累计下载与作品收藏，不代表听众评分或独立用户数。

## 授权

四份录音均来自作者本人发布的页面，该页面将这首作品及所附录音标示为 [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/)（[法律文本](https://creativecommons.org/publicdomain/zero/1.0/legalcode.en)）。CC0 允许发布原音频和修改版本；保留上表署名为尊重作者与方便溯源，不暗示作者为本游戏背书。此说明仅适用于上表明确列出的四个音频，不适用于作者的其它曲目或任何游戏代码。Battle Theme A 原帖作者已说明更换过旧许可；采用原帖明确标示的 CC0。作者在原帖提及其它 Pixelsphere 曲目可能需要许可，本目录不包含那些曲目。

在当前目录可用 `sha256sum -c SHA256SUMS` 核对入库文件。

**Col Legno 无损复核：**作者 WAV SHA-256 为 `cd903ce0bd7812b81247ffad5bfce242f879ab4babe1bee08d86dcf0f33960c8`。入库 FLAC SHA-256 为 `46fd4bccd11809c076ffc5b648ffe5ac5580fb96424dbc8943df593c41f01ace`。两者均为 44.1 kHz、双声道、16-bit、3,172,177 个立体声采样帧；全程解码为交错 PCM s16le 的 SHA-256 均为 `761f480ffd41195f52b58be343311cf90c57159e9dda0c75ab9ee1721d8db269`。可用 `ffmpeg -v error -i 文件名 -map 0:a:0 -c:a pcm_s16le -f hash -hash sha256 -` 复核。

**额外备选：**Emma_MA 的 [Determined Pursuit (epic orchestra loop)](https://opengameart.org/content/determined-pursuit-epic-orchestra-loop) 也为 CC0，作者原始 WAV 可在原帖直接下载。它是更快、更持续的追逐配乐；本目录不收录这首，避免为压低发布文件体积做有损处理。

## 播放音量

按素材分支的测量值，四首综合响度依次约为 −23.4、−13.7、−10.3、−13.4 LUFS（衡量整首录音听起来有多响的单位）。[播放器](../../src/featuredMusic.ts)只在播放时给三首战斗曲分别乘以 0.68、0.46、0.66，再应用用户设置的音量。三首的目标响度均约为 −17 LUFS。大厅曲保留原始电平，使用独立音量。录音文件保持不变。

## 原档提交时的选曲说明

- 主菜单需要让人愿意停在机库，而不是音乐一响就像进入决战。选安静、层次慢开的旋律，为按钮、环境与装备预览留出空间。
- **Col Legno** 的管弦节奏偏紧、明暗分明，放在目标逼近、对峙转入追逐的段落。与更明亮的 *Hope* 相比，这首的高能段和低能段拉得更开，1–4.3 kHz 频段能量占比更低，初步判断能给座舱提示音留更多空间；仍需正式混音时验收。
- **Battle Theme A** 以弦乐和号声拉开规模，放在较开阔的空域或壮阔交锋；音乐本身有起收，不强制做整曲硬循环。
- **Fight for Better Future** 用吉他、贝司和鼓给高强度交锋另一种颜色，不让三首都像同一段管弦配乐。相对合适做选项而非所有对局的默认背景。

离线实测原档综合响度依次约为 −23.4、−13.7、−10.3、−13.4 LUFS，不能用同一个默认增益当作响度平衡。若之后正式接线，建议保留原档并单独调整运行时增益，以正常飞行声与告警清晰度验收；先不擅自对原录音做归一化。最终出局几秒优先保留游戏自己的风声、引擎和环境声。该轮只做素材归档和静音验证，未用实机扬声器或耳机做听感验收。

## Scott Buckley 的三份录音

以下三首由 Scott Buckley 创作，授权为 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。两版都使用作者发布的完整 320 kbps MP3 原文件。播放时调整音量，未修改音频文件。

| 文件 | 曲目与原始发布页 | 用途 |
| --- | --- | --- |
| `horizons.mp3` | [Horizons](https://www.scottbuckley.com.au/library/horizons/) | 大厅默认 |
| `terminus.mp3` | [Terminus](https://www.scottbuckley.com.au/library/terminus/) | 战斗默认 |
| `simulacra.mp3` | [Simulacra](https://www.scottbuckley.com.au/library/simulacra/) | 战斗 |
