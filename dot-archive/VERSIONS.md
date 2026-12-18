# 历次终局与旧港区：版本对照

这是一组不同基线的历史试映，不是可叠加安装的连续更新。源码补丁请只在所列提交的全新独立副本上使用。`main`、已有分支和玩家存档都不在归档范围。

| 项目 | 对应来源 | 本次保留的历史事实 |
|---|---|---|
| 旧版终局 R1 | 0.30.0 [85a424e](https://github.com/NFElvis/aerial-arena/commit/85a424e6aa3f09a84b74f8cef0fa4419bf598c33) → [R1 93358b2](https://github.com/NFElvis/aerial-arena/commit/93358b22003f78aa9e62831a3366c2a4a980d621) | 发行过离线试玩版、四镜对照图和同局 7 秒影片。 |
| 旧版终局 R2 | [R1 → R2 bb599a7](https://github.com/NFElvis/aerial-arena/commit/bb599a77e6137b2991cf2b054f2a024480929c48) | 发行过离线试玩版和双屏对照图。 |
| 旧版终局 R3 | [R2 → R3 c4efd11](https://github.com/NFElvis/aerial-arena/commit/c4efd11a04b26304a055eeaf763387561f6411b8) | 发行过离线试玩版和暮湾／云岬对照图。 |
| 云岬 R4b | 历史云岬局部试映；没有独立核实的 R4b 源码提交号 | 只交了全屏短片和 R1/R4b 上下同帧短片；没有交付整包。勿与后来的 G4 混淆。 |
| 暮湾新港「潮岸」 | 旧独立观光试飞，游戏内标识 0.30.0-B1；精确生成提交未核实 | 发行过独立离线试玩，不是 Z3/Z4，不替换普通暮湾，不进入对战池。 |
| G4 / G5 | 同为 v0.31.1 [0837243](https://github.com/NFElvis/aerial-arena/commit/083724321f86175f8bad764c4a787ac975e5274f) | 各自发行过独立源码增量和试玩包。G4 补丁生成树 79c29e2e368e97ece149887bb06ec84b25e03188；G5 为 80255fb68ca8b9af679e6ca21af71b49528da760。G5 不覆盖 G4。 |
| G6 | v0.32.1 [72e9550](https://github.com/NFElvis/aerial-arena/commit/72e9550fc371fb0924af9d795461627fc3aa8d50) | 对外仅发同局对照片；整包未交付，不据影片反造整包。 |
| G7 | v0.32.1 [b694f80](https://github.com/NFElvis/aerial-arena/commit/b694f80759966e766b6d8f5aa609600f6ce0b26d) | 发行过源码、离线试玩和三场对照剪辑。版本名和 G6 相同，但基线不同。 |
| 手动终局回看音效 | v0.32.5 [7e7b3d6](https://github.com/NFElvis/aerial-arena/commit/7e7b3d693472ca23c32e7fa8118d66c40c794463) | 仅源码、说明、验证记录，不含录音或新的整游戏；不把 G7 当作其前置补丁。 |

原始交付件的 SHA-256 可用于比对。若公开版影片标注无声转存，则原始校验值不可用于验证该转存文件；以公开文件自身哈希为准。离线浏览器测试和无输出声效调度记录不能代替真人试听或真实设备帧率证明。
