# 《苍穹竞技场》成果归档 · 2026-12-18

这是留档分支，不是一次游戏更新。归档新增文件只在 `dot-archive/` 下，不改游戏文件、不合并 `main`，也不替换此前工作分支或玩家存档。

## 内容

| 区域 | 放了什么 |
| --- | --- |
| [终局回放和音效](replay/) | G4、G5、G7 的原源码包及便于阅读的原补丁、对应的公开净化试玩及对照片；G6 未交试映或补丁，只归档原无声对照；v0.32.5 是单独的手动回看音效补丁。 |
| [飞越维港](sightseeing/) | Z3、Z4 两套独立观光的原源码包、原离线包、视频、Z3→Z4 美术差分及地形署名。不是战斗地图。 |
| [早期试映](legacy/) | R1/R2/R3 旧放映室和旧独立「潮岸」的公开净化试玩、对照图与 R4b 审片。这些都是历史版本，不替换现有城区。 |
| [基线和版本](VERSIONS.md) | 发布包、已核源码提交、未交付的整包或未查证的准确源码区分开。 |

首轮[美术、模型和音频](https://github.com/NFElvis/aerial-arena/tree/61828bf1444c9a9a85035f4e583a85c3cea0f19f)、[四首配乐和署名](https://github.com/NFElvis/aerial-arena/tree/842827edb932bcf8be00be94e99c476cd410541e)已有各自分支，不另拷一棵。旧 R1–R3 源码仍在[原终局分支](https://github.com/NFElvis/aerial-arena/tree/c4efd11a04b26304a055eeaf763387561f6411b8)。本次不重新分发来源未确认的玩家提供语音、含未核可音轨的视频母版、玩家桌面截图、私有测试记录或未交付的实验打包。R1、R4b 的 `picture-only.mp4` 保留原 H.264 画面、移除原音轨和元数据。七份历史试玩仅把一张来源未核实的内嵌机库停机坪照片替换为自制中性背景；没有加入或重新打包私存人声。同包原有的其它文件逐字节不变，另附一份改动说明；Z3/Z4 原版未改。旧版浏览器技术验证不代表真人试听或真实设备帧率。

## 下载与打开

- 整包下载后请解压到新目录。历史试玩的公开包叫 `offline-public.zip`：终局放映室开 `先看终局.html`，旧「潮岸」开 `潮阶试飞入口.html`。只有 Z3/Z4 使用原 `offline.zip`，解压后开 `飞越维港.html`。
- 已分段的归档文件在对应的 `.parts/`。先下载该目录的全部 `.bin` 以及归档根的 [reassemble.py](reassemble.py) 和 [split-originals.json](split-originals.json)，保留相对目录；也可下载整个归档分支。在 `dot-archive/` 运行 `python3 reassemble.py --list` 或 Windows 的 `py reassemble.py --list`，然后把所列路径传给同一脚本，例如 `py reassemble.py replay/g7/offline-public.zip`。脚本会逐段和整体验 SHA-256，只在全部通过后输出与归档校验值逐字节相同的完整文件，不联网、不覆盖已有文件。
- `*-web.mp4` 是同长度、同镜头的无声网络预览。较大的视频原件仍可由分段重组。无需重组即可观看精简预览。
- 源码补丁钉在 [各自基线](VERSIONS.md)，不是请在当前主线上运行的更新脚本。独立维港源码另有各版 ZIP 和构建说明。

已发布字节的哈希：[SHA256SUMS](SHA256SUMS)。大文件的完整哈希和每段校验值：[split-originals.json](split-originals.json)。各版上次交付的原件名称及校验值保留在 `legacy/` 和 `replay/`，[公开试玩与原交付的校验对应表](docs/public-offline-checksums.tsv)说明哪些字节改变了。请勿混用公开版和历史原件的校验值。[源码补丁目标树](docs/source-tree-identity.tsv)也有单独记录。[历史素材补充署名](HISTORICAL-MEDIA-CREDITS.md)及[维港地形署名](sightseeing/TERRAIN-ATTRIBUTION.md)应随相应作品保留。
