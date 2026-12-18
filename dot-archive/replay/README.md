# 终局回放与声效归档

各版本是独立的历史交付，不是需要在当前 `main` 上依次叠加的补丁。先保留原工作区；只有在对应的干净基线上核对或应用源码补丁。在这里查看或解压文件不会把改动引入主线。

| 交付 | 精确源码或基线 | 归档用途 |
| --- | --- | --- |
| [G4](g4/) | [5ff2326](https://github.com/NFElvis/aerial-arena/commit/5ff2326674d195429df639c670255d54c6474bc9) | v0.31.1 三个终局场景、源码与公开净化试玩 |
| [G5](g5/) | [5ff2326](https://github.com/NFElvis/aerial-arena/commit/5ff2326674d195429df639c670255d54c6474bc9) | 同一基线的另一份独立补丁、公开净化试玩、G4/G5 同局无声对照 |
| [G6](g6/) | [be7b26f](https://github.com/NFElvis/aerial-arena/commit/be7b26fd7826d2e694ff4d7f7193a2e7943ddcb9) | 仅交付过同局无声对照；没有可据称已交付的 G6 试玩包或源码补丁 |
| [G7](g7/) | [3f62d6b](https://github.com/NFElvis/aerial-arena/commit/3f62d6b9f61323412f02a506d58d9f45f0bc125a) | v0.32.1 的单独终局补丁、无声对照与公开净化桌面试玩 |
| [v0.32.5 回看音效](v0.32.5-audio/) | [7e7b3d69](https://github.com/NFElvis/aerial-arena/commit/0376e861fb72d3e80d64ba190548ddd2e80154c5) | 手动回看关闭 BGM 时的音效生命周期，仅单项补丁，不是 G7 运镜移植 |

`source.patch` 与相邻源码 ZIP 中的补丁字节一致。G4、G5、G7 的 `offline-public.zip` 由各目录的 `.parts/` 重组；[重组方法](../README.md#下载与打开)。公开试玩仅替换一张来源未核实的内嵌机库背景，其他原有成员（含选片页与署名）逐字节保留，另附 `PUBLIC-CLEAN.md`；不含来源待核的私存人声。请保留包内署名、第三方库授权和[补充署名](../HISTORICAL-MEDIA-CREDITS.md)。[公开版与早前交付版的校验值](../docs/public-offline-checksums.tsv)不能混用。精简的网络预览为同内容重编码，不冒充原交付母版；原件的完整校验见归档根目录。
