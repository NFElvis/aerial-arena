# 历次终局与旧港区：版本对照

这是一组不同基线的历史试映，不是可叠加安装的连续更新。源码补丁请只在所列提交的全新独立副本上使用。`main`、已有分支和玩家存档都不在归档范围。

| 项目 | 对应来源 | 本次保留的历史事实 |
|---|---|---|
| 旧版终局 R1 | 0.30.0 [a9fd9f1](https://github.com/NFElvis/aerial-arena/commit/a9fd9f132f2ae535d4d2f87cff850fd9d3727606) → [R1 46c377e](https://github.com/NFElvis/aerial-arena/commit/46c377ece364cd32954af11368d22bf1d6fa9437) | 发行过离线试玩版、四镜对照图和同局 7 秒影片。 |
| 旧版终局 R2 | [R1 → R2 8bbd3a9](https://github.com/NFElvis/aerial-arena/commit/8bbd3a97e74622adb49fcaebe066f40a70dd84de) | 发行过离线试玩版和双屏对照图。 |
| 旧版终局 R3 | [R2 → R3 48da7f2](https://github.com/NFElvis/aerial-arena/commit/48da7f28a4c2b0a7ec7f24694cfa953dd872c64e) | 发行过离线试玩版和暮湾／云岬对照图。 |
| 云岬 R4b | 历史云岬局部试映；没有独立核实的 R4b 源码提交号 | 只交了全屏短片和 R1/R4b 上下同帧短片；没有交付整包。勿与后来的 G4 混淆。 |
| 暮湾新港「潮岸」 | 旧独立观光试飞，游戏内标识 0.30.0-B1；精确生成提交未核实 | 发行过独立离线试玩，不是 Z3/Z4，不替换普通暮湾，不进入对战池。 |
| G4 / G5 | 同为 v0.31.1 [5ff2326](https://github.com/NFElvis/aerial-arena/commit/5ff2326674d195429df639c670255d54c6474bc9) | 各自发行过独立源码增量和试玩包。G4 补丁生成树 79c29e2e368e97ece149887bb06ec84b25e03188；G5 为 80255fb68ca8b9af679e6ca21af71b49528da760。G5 不覆盖 G4。 |
| G6 | v0.32.1 [be7b26f](https://github.com/NFElvis/aerial-arena/commit/be7b26fd7826d2e694ff4d7f7193a2e7943ddcb9) | 对外仅发同局对照片；整包未交付，不据影片反造整包。 |
| G7 | v0.32.1 [3f62d6b](https://github.com/NFElvis/aerial-arena/commit/3f62d6b9f61323412f02a506d58d9f45f0bc125a) | 发行过源码、离线试玩和三场对照剪辑。版本名和 G6 相同，但基线不同。 |
| 手动终局回看音效 | v0.32.5 [0376e86](https://github.com/NFElvis/aerial-arena/commit/0376e861fb72d3e80d64ba190548ddd2e80154c5) | 仅源码、说明、验证记录，不含录音或新的整游戏；不把 G7 当作其前置补丁。 |

原始交付件的 SHA-256 可用于比对。若公开版影片标注无声转存，则原始校验值不可用于验证该转存文件；以公开文件自身哈希为准。离线浏览器测试和无输出声效调度记录不能代替真人试听或真实设备帧率证明。
