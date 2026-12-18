# 维港自然山形：数据来源、权利与可再现性

## 实际使用
- 香港特别行政区政府地政总署测绘处，经 [DATA.GOV.HK：数码地形模型](https://data.gov.hk/sc-data/dataset/hk-landsd-openmap-5m-grid-dtm) 发布的 [下载资源](https://data.gov.hk/en-data/dataset/hk-landsd-openmap-5m-grid-dtm/resource/620c4f4f-eac4-472f-9074-dffa2ad596fd)。查阅及公开 ZIP 下载验证：2026-12-16 UTC。原 ZIP SHA-256：`785718f462ae6de3c9e1fed2bf9fe5affe1c1d739c0a969fd62cf3680b4b33ab`。最终构件只含粗化后的地形数据，不含原档、图片、地图瓦片、建筑、设施或道路图层。
- [发布者的技术说明](https://www.landsd.gov.hk/en/spatial-data/open-data/kf_dtm.html)：HK1980 方格网（EPSG:2326）、香港主水平基准（HKPD），5 m 单元，2019 年 3 月修订，2014–2015 年航摄。原模型可包含桥路、树冠等，并非严格裸地；粗化显著削弱而不能保证移除一切非地形痕迹。
- [DATA.GOV.HK 使用条款](https://data.gov.hk/en/terms-and-conditions)允许商用及非商用再利用与分发，但须识别来源并确认权属，同时受条款的赔偿等义务约束。不是 CC0。保留以下署名于分发副本及集成成品的 Credits：**地形资料来源：香港特别行政区政府地政总署测绘处，经 DATA.GOV.HK 发布；原资料知识产权归香港特别行政区政府及地政总署所有。此为观光原型的粗化派生。** (Terrain derived from the open Digital Terrain Model of the Survey and Mapping Office, Lands Department, Government of the Hong Kong Special Administrative Region, via DATA.GOV.HK; original data IP remains with the Government and Lands Department.)
- [地政总署香港地理资料](https://www.landsd.gov.hk/en/resources/mapping-information/hk-geographic-data.html)：官方山峰高度仅用于参照，平均海平面一般约高于 HKPD 1.3 m。[渔农自然护理署狮子山郊野公园说明](https://www.afcd.gov.hk/english/country/cou_vis/cou_vis_cou_lr/cou_vis_cou_lr.html)确认狮子山及西侧陡崖的自然轮廓。没有复制任何官方地图图像。

## 方法与限制
源 ASC 按 EPSG:2326 读入，以 GDAL average 变换到 EPSG:4326，裁取本地坐标 ±17.5 km，按当地固定经纬换算采样为 25 m 格。先扣 1.3 m、钳制非负，再以 Gaussian 核（sigma=60 m、4 sigma 截断）滤波；NoData 用有效权重归一、低覆盖平滑衰减。其后采样到 ±17 km、125 m 步进的 273×273 网格，米级整数，按行编码。这是观景丘陵，不兼作海岸、海底、设施模型、等高测绘或导航产品。函数在外部 1.25 km 渐隐；香港源边界之外缺值未用其他来源填补。

QA 锚点是粗化格网的局部峰，不是测量坐标或官方标高。以官方 HKPD 标高对照：扯旗山 552→518 m、西高山 493→442 m、柏架山 532→466 m、狮子山 495→448 m、大老山 577→547 m、飞鹅山 602→561 m、大帽山 957→930 m、马鞍山 702→637 m。差值来自分辨率、平滑、选取的粗网格局部峰及垂直基准，不能沿用 5 m 源精度。没有手填虚构峰高。

## 查证但未采用
NASA [SRTMGL1.003](https://data.nasa.gov/dataset/nasa-shuttle-radar-topography-mission-global-1-arc-second-v003-e47e1) 与 Copernicus [GLO-30 Public](https://registry.opendata.aws/copernicus-dem/) 核对过公开目录；后者香港覆盖瓦片 HEAD 返回 HTTP 200，但为带地物的 DSM、另有专用许可。没有下载或混合任何全球高程数据。
