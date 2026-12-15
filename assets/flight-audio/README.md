# 引擎环境录音

《苍穹竞技场》中的两段喷气声使用了 [Work With Sounds 的原始录音](https://commons.wikimedia.org/wiki/File:WWS_SaabJ35DDrakenstartengineandtaxiing.ogg)。录音作者为 Work With Sounds / Torsten Nilsson，声音由瑞典林雪平空军博物馆 Flygvapenmuseum 提供。原录音日期为 2009 年 2 月 25 日。录音与这两段处理过的样本均按 [CC BY 4.0（知识共享署名 4.0）](https://creativecommons.org/licenses/by/4.0/) 使用。

选取原件约 76.4 秒与 104.45 秒起的片段，混合为单声道，减弱持续啸声和次低频，限制峰值，降采样到 14700 赫兹并交叉淡化循环接缝。游戏按不同视角、油门与速度调整音量、音高及高频衰减。两段素材为非音乐环境录音，用于虚构游戏的听觉表现。原作者及博物馆未参与游戏制作或为其背书。

开发时可把原文件保存为 `.cache/jet-source.ogg`，运行 [转换脚本](../../tools/prepare-flight-audio.py) 重新生成素材。日常构建直接读取这里的 WAV 文件。
