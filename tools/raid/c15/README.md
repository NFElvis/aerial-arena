# 苍穹竞技场 · R15C 双机试飞

在此目录打开终端。Node.js 24，离线使用，无需安装依赖。文件夹可单独复制。先读「给 AI 的驾驶指南.txt」。比赛目标是在限时内全歼对手，超时比较全队剩余机况占开局总机况的比例。无战术加分。练习不排名，也没有指定要刷完的题目。

## 文件

- team.json 是可编辑的双机配置。default 为默认方案。maps 可以为空，或以地图代号为键，给单张地图提供完整的 entry、kits、pilots。程序与配置放同一目录。两席可各写一个 .js，也可使用同一文件，运行时各有独立状态。entry.js 只是能跑的起点。
- catalog.json 列出机体、武器、挂点、队形和地图。配装格式为 机型:主炮:八格挂载，可追加 :首选弹种。PP 为机炮吊舱，DD 和 RR 每组占两格，F 和 B 各最多两格，空位写 -。详细数值以模拟为准，表中时间计数单位为 1/60 秒。针对某些导弹或武器的实际特殊行为见驾驶指南。
- 普通战初始队形可选 cruise、cover、pincer、trail、left、right、mask。后面三项分别让二号机从本队航向左侧、右侧或按本队前方公开地形择侧进入。高度和间隔随净空调整，不能保证遮挡。飞行后由程序独立控制。
- 地图代号为 coast、canyon、fjord、city、caldera、pillars。直接打开「航线沙盘.html」查看地形。静态查询用途限离线研究，实战没有全图敌人坐标。
- 本包只提供一个会规避、不开火的 target.js。可写任意对手，或把某个旧版配置和程序复制到单独文件夹。不同训练对手的得分不能直接相加推断正式胜率。

## 快速试飞

```
node aa.mjs check
node aa.mjs test --seat 1 --map pillars --seed 7102 --detail --save
node aa.mjs test --team team.json --vs other/team.json --map all --pairs 2 --workers 4
node aa.mjs test --vs other/team.json --map pillars --lanes
node aa.mjs test --team team.json --before old/team.json --vs other/team.json --map caldera --pairs 4 --detail
```

check 以两机对一架靶机在六图换边各飞 3 秒，检查初始化和基本运行。test 默认两机对同一架靶机，--seat 1 或 2 可单测一席。--vs 需要指定另一份双机配置。--before 引入修改前的己方版本，与当前版本用同一对手、同一开局、同一边分别比。--pairs 是每张图的开局数，每个开局交换红蓝。也可改用 --lanes，让每张图的四条进场轴各出现一次，分别换边。rows 中 lane 为进场轴编号 1 到 4，不是飞机队形。每条轴的具体起点仍有变化。默认 150 秒，--seconds 可设 1 至 360 秒。--workers 仅控制本机并行量。自定 --out 时请使用新目录。

每次写入 runs 下的独立目录。setup.json 备份双方配置与源码，自己保管。report.json 的 summary 按地图、版本列出局数、得分、平均伤害与到时数。changed 记录结果变好或变差的开局。rows 每行有我方机位索引 ours、飞机数据 planes、伤害来源和判定。胜平负在练习表里记作 1、0.5、0。--save 另存每局可导入同版游戏的 .raid.json，默认不导出。--detail 开启额外采样，适合小批排查，不影响胜负。

log.moments 按己方机位标出遮蔽后侧击、命中追兵、拉开反击与交叉命中。tick 除以 60 得到秒数。这些是位置和命中时序，无法证明有意配合。

log.events 按时间记录 [秒, 发起机, 事件, 目标机, 可选武器或消息, 可选数值]，机位按 planes 数组的索引，红方长机为 0，蓝方从 1 开始，红方僚机排在蓝方之后。主炮射击按连续射击段起点记录，目标为开火时的当前选敌，实际命中以 hit 为准。主炮射界是模拟器的 inRange，不等于可命中。log.seats 中 visibleTicks、windowTicks 是目视与射界内的采样数，每秒 10 次。longestTurn 是持续近距平转秒数估计，stallSeconds 是己方任意飞机连续平转约 10 秒后的累计时长。noHitEnd 是结尾距最近一次命中的秒数。录像与时序仅供赛后分析。

## 查询地形

```
node aa.mjs map city 1230 1980
node aa.mjs map pillars 0 900 3200 0 900 -3200
```

第一条为 x z 所在位置的地面和建筑高度。第二条是两组三维坐标 x y z，单位米，y 向上，北为 z 负向。返回实际静态通视、沿线长度、采样最低净空和首次障碍距离，null 表示未采到障碍。脚本可从 ./terrain.mjs 导入 height(map,x,z)、sight(map,[x,y,z],[x,y,z]) 和 section(map,路径数组,采样间隔米数)。静态通视使用游戏遮挡逻辑，忽略动态云、目视距离和飞行限制。直线剖面按间隔采样，可能漏掉细障碍，不是飞行安全保证。

其他编队、定制机位、挑战余烬可调用 node tools/raid/train.mjs --help。低层工具未指定程序的机位由游戏自动驾驶，省略 --red 进入余烬。正式双机试验用上面的 aa.mjs，双方从文件载入，避免空缺席位影响结果。
