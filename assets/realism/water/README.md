# 群岛与环礁：离线地表遮罩

`island-facies.webp` 是一张 640 × 640 的线性数据图（222,756 B，单个纹理槽），不是可直接用作材质的彩色照片。三个通道分别来自以下 [Poly Haven 的 CC0-1.0 资源](https://polyhaven.com/license)：

| 通道 | 原页与作者 | 原始下载 | 游戏中的处理 |
| :-- | :-- | :-- | :-- |
| R | [Rocky Terrain 03](https://polyhaven.com/a/rocky_terrain_03)，Amal Kumar | [1K Diffuse JPG](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rocky_terrain_03/rocky_terrain_03_diff_1k.jpg) | 岩板破碎与火山岩冷壳 |
| G | [Aerial Rocks 02](https://polyhaven.com/a/aerial_rocks_02)，Rob Tuytel | [1K Diffuse JPG](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/aerial_rocks_02/aerial_rocks_02_diff_1k.jpg) | 风化岩表、裸岩和坡面冲沟 |
| B | [Coast Sand Rocks 02](https://polyhaven.com/a/coast_sand_rocks_02)，Rob Tuytel | [1K Diffuse JPG](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/coast_sand_rocks_02/coast_sand_rocks_02_diff_1k.jpg) | 砂砾、植被缺口、浅水礁斑 |

原图经 Sharp 0.35.6 / libvips 8.18.8 Lanczos3 缩放，各取红色通道，按 0.8% 和 99.2% 分位数分别映射至 12 和 243，再裁到 8 位并组合成 RGB，输出 WebP Q86、effort 5、smartSubsample。材质按世界坐标重新投影、混合、着色，火山为美术设计，不是扫描实地熔岩，也不修改游戏地形。运行时由构建脚本内嵌，浏览器不下载原图。

[来源、分位数与完整校验值](./sources.json) 记录 3 张源图的作者、官方下载、MD5、SHA-256 和输出 SHA-256。重新打包不是游戏构建的必要步骤。需要复现时，用原文件名把三张 JPG 放到同一目录，在项目根目录运行 `node tools/pack-water.mjs <源图目录>`。输入或输出校验不符时不会覆盖已签入文件。
