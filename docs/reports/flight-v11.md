# 苍穹竞技场 0.11.0 · 掠海与穿谷

## 两条超低空试飞

点击 [沿浮标进海峡](http://127.0.0.1:4179/?tour=coast&route=skim&at=8) 或 [夕阳下绕岩柱](http://127.0.0.1:4179/?tour=canyon&route=skim&at=9) 直接播放。也可以从 [地图与挂载](http://127.0.0.1:4179/?hangar=arms) 的云岬群岛、赤砂峡谷进入。默认按 T 接管，空格暂停或继续，K 拍照。两条试飞各 30 秒，超低空演示飞行员关闭低空辅助，接管后采用玩家自己的设置。

下列照片在本轮调试中通过游戏内拍照功能直接导出，尺寸为 1280 × 720，精细画质，仪表隐藏。定格时不绘制近景拖影。后续又平滑了远山精度切换，个别远处轮廓可能略有不同。

### [海峡航标 · 第 681 帧](http://127.0.0.1:4179/?tour=coast&route=skim&frame=681&quality=2)

![海上航标与群岛倒影](../media/strait-v11.jpg)

近处的海面网格随四组波浪上下起伏。浪尖、浪花、折碎的岛屿倒影、红绿航标和岸边湿沙提供测距线索。航标摇摆直接读取同一时刻的波形，拖动进度条可重复。山体和楼群倒影使用简化模型，桥体倒影按桥塔、桥面与主缆近似绘制。保留平均海平面作为碰撞基准。

### [加力穿桥前 · 第 1310 帧](http://127.0.0.1:4179/?tour=coast&route=skim&frame=1310&quality=2)

![海峡低空接近大桥](../../assets/coast-v11.jpg)

### [岩壁旁加速 · 第 1161 帧](http://127.0.0.1:4179/?tour=canyon&route=skim&frame=1161&quality=2)

![低飞沿岩壁经过河床](../../assets/canyon-v11.jpg)

近看 [第一座石柱](http://127.0.0.1:4179/?tour=canyon&route=skim&frame=705&quality=2)。岩壁按朝向混合两个垂直投影，坡度、地层、凹处遮光和日照决定表面明暗。干河床单独绘制。碎石有接地阴影，灌丛沿干涸的水道分布。航标、碎石和灌丛不增加碰撞体积。飞行模型、各类操控、对战规则和程序接口保持原状。

## 性能对照

测试用同一内置浏览器的 1280 × 720 窗口、均衡画质、默认隼影、追尾视角，使用两版均具备的普通低空试飞。下表是打开对应链接停在同一帧时，渲染器统计的总三角面和绘制调用次数，包含当帧额外的渲染步骤。数字反映绘制工作量的一部分，不能按比例推算帧率。

| 地图与帧号 | 旧版三角面 | 新版三角面 | 减少 | 绘制调用次数，旧版 → 新版 |
| --- | ---: | ---: | ---: | ---: |
| [海岛 600](http://127.0.0.1:4179/?tour=coast&frame=600&clean=1&quality=1&bench=1&view=chase) | 460,215 | 288,248 | 37.4% | 123 → 119 |
| [海岛 1310](http://127.0.0.1:4179/?tour=coast&frame=1310&clean=1&quality=1&bench=1&view=chase) | 255,133 | 227,747 | 10.7% | 117 → 117 |
| [峡谷 740](http://127.0.0.1:4179/?tour=canyon&frame=740&clean=1&quality=1&bench=1&view=chase) | 270,162 | 233,697 | 13.5% | 133 → 134 |
| [峡谷 895](http://127.0.0.1:4179/?tour=canyon&frame=895&clean=1&quality=1&bench=1&view=chase) | 288,123 | 249,252 | 13.5% | 130 → 132 |

### 动态播放

在同一窗口依次运行存档 0.10.0 和最终版 0.11.0。取 [群岛](http://127.0.0.1:4179/?tour=coast&at=8&view=chase&quality=1&bench=1&clean=1&fixed=1) 与 [峡谷](http://127.0.0.1:4179/?tour=canyon&at=8&view=chase&quality=1&bench=1&clean=1&fixed=1) 的第 8 秒起播，约第 9.4 至 14.2 秒间，各读取八次游戏帧率计数，间隔约 0.65 秒。`bench=1&fixed=1` 显示统计并关闭本次自适应调节，原有偏好不受影响。

| 场景 | 版本 | 八次每秒绘制帧数 | 样本均值 |
| --- | --- | --- | ---: |
| 群岛 | 0.10.0 | 133、130、132、130、130、127、130、129 | 130.1 |
| 群岛 | 0.11.0 | 129、129、129、129、129、129、129、129 | 129.0 |
| 峡谷 | 0.10.0 | 132、128、132、130、129、129、132、129 | 130.1 |
| 峡谷 | 0.11.0 | 132、129、129、129、129、129、127、129 | 129.1 |

两段短测的平均差异约为每秒一帧。浏览器刷新调度会明显影响结果。本轮较早的一次测试中，后台窗口的刷新回调一度只有每秒约一次，游戏使用定时更新，加载后的采样多在每秒 48 到 57 帧。该轮数据未与高刷新状态的结果合并。上述结果无法代表整局最低帧率，也未覆盖不同显卡。另用 2560 × 1440 视口测试了精细画质的两条新航线，采样期间没有触发降档。持续低帧时的降档与恢复逻辑通过合成的帧率序列测试。

### 画质与资源

- 「自适应画质」默认开启。连续两个有效窗口低于每秒 45 帧会尝试下降一档，连续六个窗口达到每秒 57 帧才上调。一次切换后跳过两个统计窗口，避免频繁切换。三维场景的缩放档位为 100%、87.5%、75% 和 65%，叠加在所选画质的像素预算上。云层同步调整，仪表保持独立，拍照恢复当前档位原本的清晰度。
- 近海水面按距离分配网格。低空均衡和精细画质分别用约 7.4 万和 17.6 万像素的缓冲区绘制倒影，升高后逐渐淡出。流畅画质、俯视、峡谷和高度达到 730 米时省去这步绘制。
- 三档地形共用顶点和法线，精度切换前逐渐对齐下一档的高度。林木、礁石、浮冰和碎石按可见区域筛选，场景不变时不反复上传整组数据。植被、碎石与浮标仍可能在可见距离边缘出现或消失。
- 「近地动感」默认开启，根据相机空间里的速度方向及各处景物距离计算轻微拖影。跳过远景、画面中心、近处深度突变、仪表以及流畅画质、环视、放大瞄准、暂停、拍照和减少镜头晃动模式。

## 检查记录

- `npm.cmd run check` 通过，`npm.cmd test` 共 142 项全部通过。新增 [八项近地飞行测试](../../tests/lowpass.test.mjs)。覆盖五种机型各两种配置、两条超低空航线、手动接管与原回放、波形、标记位置、倒影状态恢复、地形过渡、可见区域切换和画质升降。
- 20 组飞行组合均能连续飞完，云岬群岛最低离平均海面约 10.8 米，赤砂峡谷最低离地约 20.9 米。使用正常模拟步进检查相邻帧位移、碰撞和穿桥情况。
- 浏览器中检查了五张地图、三档画质、俯视和机首视角、两个新入口、手动接管和照片导出。内置浏览器接管后显示未锁定鼠标，已确认接管及仪表显示，未验证独立浏览器的持续鼠标锁定。
- `npm.cmd run build` 输出约 3.46 MiB（约 363 万字节）的独立网页。`node tools/launch.mjs` 核对 4179 端口的响应和 `dist/index.html` 内容一致。

## 新增材质与原始提示词

用内置 imagegen（图像生成）工具生成 [原始四格地形图集](../../assets/terrain-v11.png)。构建时分离四种材质，去除边缘并压缩为内嵌纹理。飞行照片来自游戏本身。

```text
Use case: photorealistic-natural
Asset type: A single square production albedo texture atlas for an original flight simulator. One 2 by 2 atlas, 4 equal square quadrants for a terrain shader. EXACTLY equal areas meeting at the very center of the image with NO frames, no whitespace, no borders, no lines, no margins, no letters or text.
Top LEFT tile: straight-on orthographic photogrammetry material of an enormous rust-red stratified sandstone cliff face, many irregular horizontal sedimentary shelves in sienna, dry terracotta and pale ochre, intersected by vertical erosion joints and fractured weathered angular ledges, a 75-metre-wide section of a real cliff.
Top RIGHT tile: straight down orthophoto ground texture of a rugged desert wash of fine buff dry ochre sand streaked with thin diagonal branching ribbons of different sized gravel, silt, alluvial flatstones and small tumbled rocks of worn brown sandstone in natural patches. 48-metre-wide section.
Bottom LEFT tile: straight-on orthographic photogrammetry material of a rugged grey coastal mountain cliff, dark slate joints, weathered warm grey fractured granite slabs, diagonal fissures, little talus in cracks, realistically varied natural relief, 70-metre-wide section.
Bottom RIGHT tile: satellite-like straight down aerial texture of a thick wild temperate forest on a hill, thousands of distinct tiny sunlit irregular pine and broadleaf treetops in subtly different olive, deep spruce green, sage and yellow green, small scattered gaps of mossy earthy ground, no bare rocks or roads. 230-metre-wide section.
All quadrants strictly orthogonal flat PBR game surface textures from edge to edge, uniform neutral overcast daylight and subtle local occlusion, high microcontrast fine details throughout, suitable to repeat as seamless terrain textures. No sky, no background, no horizon, no light gradients, no directional shadows, no artificial structures. Real photographs, no painting, no illustration.
```
