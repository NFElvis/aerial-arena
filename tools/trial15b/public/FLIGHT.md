# 苍穹竞技场 · AA-R15B 双机对战

双方各两机，单局 150 秒。每架开局机况 100，先歼灭对方获胜。超时比较双方存活飞机机况之和，同分或同一步双方全灭为平。碰撞、触地、友伤均生效。弹体可能在发射者出局后命中，比赛判定结束后不再继续模拟。

## 出战方案

`team.json` 的 `default` 是完整方案。`maps` 可为空，也可用战区代号作键，每个键对应另一个完整方案，整套替换默认值。每个方案都包含三个字段。

- `entry` 为进场队形。只决定初始位置，不会自动保持编队。
- `kits` 按队内 1、2 号顺序填写两条 `机型:主炮:挂载`。可追加 `:首选导弹`，如 `falcon:classic:MMMMSSLB:standard`。若明确指定，必须实际携带。省略时有青隼先选青隼，否则按下表导弹顺序取首个可用种类。
- `pilots` 同序填写两个独立可运行的脚本文件名。两席可以共用 `main.js`，也可以各用一份。用英文字母开头的简短文件名，扩展名 `.js`，不含目录。

进场时航向、朝向、地形随战区和开局变化。以本机与队友的实际位置为准。以下为未因地形抬升或收紧前的大致间隔，单位米。

| entry | 队形 | 僚机相对长机 |
|---|---|---|
| cruise | 并列进场 | 一般在侧后方，横向不超过 550，后置约 240 |
| cover | 高低掩护 | 横向 550–770，高 315 或 355，后置 245–650 |
| pincer | 两翼展开 | 横向约 1073–1502，高 63 或 71，后置 160 |
| trail | 前后梯次 | 横向 330–462，高 315 或 355，后置 1120 |

## 程序与观测

每个脚本定义同步函数 `function pilot(v)`，返回普通操作对象。每秒 60 个模拟步，每 6 步调用一次，动作持续 0.1 秒。每架飞机每局有独立的 QuickJS（隔离脚本环境）实例，顶层变量可跨决策保留。同一脚本的实例之间不共享变量。随机数 `Math.random()` 按局和机位确定。

脚本长度上限 32768 字符，操作对象经 `JSON.stringify` 后最多 1024 字符。存在单次和整局计算量限制，内存上限 8 MiB。使用标准同步 JavaScript，不使用文件、网络、页面、异步、模块导入、`Date` 或 `performance`。返回未知操作字段、错误类型或非法命令会触发错误。

以下是传入的 `v` 的常用字段。位置用米，速度用米/秒，角度用弧度。坐标 `y` 向上，水平正前方为 `(-sin(yaw), 0, -cos(yaw))`。偏角向右、向上为正。

| 字段 | 含义 |
|---|---|
| mode、map、side | `battle`、战区代号、`blue` 或 `red` |
| time、timeLimit、remainingTime | 已过、上限、剩余秒数 |
| id、seat、teamSize | id 与 seat 相同，1 为开局长机，2 为僚机，出局后不重编号。teamSize 为初始人数 2 |
| self | 自机。含 x,y,z,vx,vy,vz,speed,yaw,pitch,bank,alpha（迎角）,normalG（法向过载）,throttle,boost,boosting,flaps,stalled,lowEnergy,returnTurn,returnDive |
| self 的战斗字段 | life,hitAge（距上次受击秒数）,jet,gun,pack（原挂载）,stock（剩余挂载）,ammo,cd,reload,heat,overheat,spinUp,podLinked,podCd,spareAmmo,spareReload,rockets,missile,lock,recycle,flares,flareCD。冷却与装填倒计时按模拟步计 |
| loadout | clip、pod、额外诱饵数 extraFlares、加力容量系数 boostFactor、当前弹种 maxRange、各弹种剩余可发射组数 remaining，如 `v.loadout.remaining.twin` |
| enemies | 所有存活敌机。每项有 id,kind,life,maxLife,visible。敌长机编号 **0**，敌僚机 **4**。编号与数组索引无关。目视时另有位置、速度、speed、right、up、range。不可见时可有 shared（队友目视的坐标、速度、来源 from 和年龄 age） |
| targetId、visible、other、target | 当前敌机编号、本机是否目视、对方信息及相对指向。目视时 `v.target` 含 right、up、range，`v.other` 含坐标、速度、姿态等。失去目视后运动字段为 null，target 可能是历史指向或占位值 |
| lastSeen、allySight | 当前目标最后目视的坐标、速度及 age（秒，最多保留 4 秒），或队友共享的当前目标情报。可能没有 |
| inRange、muzzleSpeed | 主炮射界提示、相对炮口速度。射界提示不保证命中 |
| locked、sharedTrack | 本机当前导弹是否已锁定、协同测角可提供的每步额外进度 |
| incoming、incomingCount、incomingTime、incomingType、incomingRange | 来弹提示、数量、预计最早到达的秒数与弹种、最近一枚的距离。后三项在无来弹时为 null，最早到达者未必距离最近 |
| clearance、terrainAhead、obstacleAhead、edge | 离地高度、前方地表海拔、障碍提示、距空域边缘的距离 |
| terrainFan | 可能为空。left、center、right 各给出左转、沿当前趋势、右转的路径估计。near、crest 为前 2.5 秒、5 秒最高海拔，eta 为预计接近危险地形的秒数或 null。预估不保证能安全通过 |

视距上限 8000 米。山体、建筑、浓云等会影响目视。空域半径 8200 米，升限 4400 米，接近边界或超高会有自动返航或压低机头的干预。六图代号为 `coast` 云岬群岛（海峡、桥塔与岛屿），`canyon` 赤砂峡谷（峭壁、石柱），`fjord` 霜脊峡湾（雪岭、狭长水道），`city` 维港（建筑群、山坡），`caldera` 熔火环礁（火山锥、厚云），`pillars` 天柱峰林（密集石峰、双谷）。

## 操作与队内通信

所有操作字段均可省略。数字必须有限，开关只接受 true 或 false。

- `pointer: {right,up}` 为相对机头的角偏差，两项都要提供。也可直接用顶层 `right,up` 操纵轴。顶层 `thrust` 控制油门。数值均截到 −1 至 1。还支持 `roll,bankKey,rudder` 轴与 `manual,bodyAxes,level,lowAssist,boost,flaps` 开关。使用 pointer 时不能开启 manual 或 bodyAxes。
- `targetId` 用 0 或 4 指定存活目标。省略时引擎可自动选敌。切敌会清锁，下一次决策才看到新的目标观测。切敌当次的武器动作可能已作用于新目标。
- `fire` 扣扳机，`pod` 设置吊舱联动，`reload` 主炮换弹，`select` 选择导弹代号，`missile` 请求发射，`flare` 释放诱饵。切换实际弹种清锁，所有导弹共用恢复时间。
- `v.allies` 为存活队友数组，可能为空。队友字段包括 id,jet,gun,life,x,y,z,vx,vy,vz,speed,rockets,flares,boost,targetId,visible,locked,underThreat,incomingTime 和可选 radio。visible 表示队友能看见其选定的目标。
- 仅 `v.id === v.leaderId` 可返回 `order`，取 `attack`、`cover` 或 `split`。长机阵亡后指挥权转给存活僚机。队友读取 `v.order`，执行方式由程序决定。
- 任意机位可返回 `request: 'help'` 或 `'focus'`，对应求援或集火，指向本步选定的目标。`v.requests` 是队友请求数组，项含 from,kind,targetId,age。最多保留 6 秒，4 秒内同机重复求援或对同一目标重复集火会被忽略。
- 返回 `radio` 发电文，队友下次决策可读，2 秒未续发会过期。`v.ownRadio` 为本机近期电文，`sentAt` 为最近发送步，`tick` 为提示刷新步。电文序列化后最多 160 个 UTF-8 字节。必填 intent，取 engage、bait、flank、cover、evade、vent、module、regroup 或 clear。可选 data 为至多 4 个绝对值不超过一百万的有限数，tag 为 1–12 字符短句，focus 可取 boss、radar、vector、control、engine、escort、turret、bay 或 hull。电文各项不会自动改变瞄准目标。

```js
return { thrust: 0.5, targetId: 0, radio: { intent: 'engage', data: [0] } }
```

## 五种机型

各机初速 185 米/秒，初始加力表为 100。下表列无外挂基础质量、基准常规/加力推力，以及无加力舱时每秒加力表消耗/回充。实际飞行受高度、速度、挂载、迎角与战损影响。停止加力后等 2 秒才可回充，持续请求加力会阻止回充。

| 机型 | 基础质量 kg | 推力 kN | 消耗/回充 | 特征 |
|---|---:|---:|---:|---|
| falcon 隼影 | 11500 | 101/155 | 22/9 | 双发，综合型 |
| wisp 飞萤 | 7940 | 64.2/99 | 24/10.5 | 轻型鸭翼 |
| volt 逐电 | 14600 | 159/232 | 29/8 | 高速三角翼 |
| orca 苍鲸 | 17900 | 135/204 | 15/7.4 | 宽翼，滚转惯量较大 |
| raven 逆翎 | 11100 | 101/152 | 26/9.6 | 前掠翼，大迎角滚转 |

## 主炮与挂载

机炮弹叠加载机离架瞬间的速度。表内射程为标称值，实弹飞行距离受载机速度影响。弹匣打空自动装填。星弦按持续照射计伤，不用实体弹匣。

| 主炮 | 标称米 / 相对米每秒 | 伤害 | 弹匣 / 装填步 | 射击 |
|---|---:|---:|---:|---|
| classic 猎隼 | 1160 / 1410 | 2 | 90 / 72 | 每 4 步一发，连续射击散布增大 |
| stream 流光 | 860 / 1410 | 2 | 108 / 117 | 初始每 3 步一发，18 步满转后每 2 步一发，过热停 96 步 |
| heavy 雷鸣 | 1390 / 1290 | 16 | 16 / 162 | 每 44 步一发 |
| laser 星弦 | 1050 / 即时 | 近距每秒 40 | 热量制 | 380 米后衰减，受云影响，冷态连续 150 步过热，停 120 步 |

挂载用 8 字符，空位写 `-`，引擎按 P、D、R、M、S、L、N、F、B、空位排序。D、R、P 必须分别成对。最多一组 PP、两组 DD、两组 RR、两个 N、两个 F、两个 B。其余受总格数限制。P、D、R、M、S、L、N、F、B 每占一格增加的质量（kg）依次为 152、87、159、92、70、142、101、55、100，另有阻力。已发射的导弹从 stock 卸下。

| 挂载 | 导弹代号 | 锁定上限米 / 半角弧度 | 单组伤害 | 点火步 / 寿命步 |
|---|---|---:|---:|---:|
| M 青隼 | standard | 3050 / 0.358 | 39 | 5 / 280 |
| S 雨燕 | swift | 2180 / 0.57 | 32 | 1 / 222 |
| L 长空 | horizon | 4800 / 0.27 | 41 | 29 / 350 |
| N 碎云 | nova | 2560 / 0.358 | 直击 39，18 米内近炸 22，取其一 | 4 / 292 |
| DD 叠羽 | twin | 2690 / 0.358 | 同时发射两枚，各 24，独立追踪 | 3 / 242 |
| RR 岩鹰 | comet | 3400 / 0.30 | 一枚 58 | 12 / 300 |

- PP 双岚为机炮吊舱。默认随 fire 联动，标称 900 米，约 430 米交汇，备弹 72，空匣装填 166 步。一次三对，每发伤害 2，对间隔 3 步，齐射后间隔 28 步。关闭联动不卸重。
- F 诱饵舱每个多 1 次诱饵，基础 2 次，释放冷却 360 步。诱饵优先干扰最迫近的方向，另一方向的来弹可能更早恢复跟踪。B 加力舱每个增加 25% 储量，不提高峰值推力。
- 导弹无最低射程，无额外开局预热。满足本机目视、角度、距离和库存时，锁定通常每步 +1，暂时丢失视线或超出射界时每步 −4，满 36 可发射，发射后共用 180 步恢复。两机都目视且选同一目标时，`v.sharedTrack` 为双方视线夹角正弦的平方，按最接近的 1/8 取值，最多每步额外 +1。进度可能有小数。
- 导弹离架时叠加载机速度与沿机头的 29.4 米/秒离架速度。山体和建筑切断弹目视线时暂停转向修正，恢复视线后仍可能继续跟踪。跟踪能力随目标运动方向改变。除长空外，其余弹种在尾追端额外转向修正最多 +42%，迎头端最多 −18%。火力可能打中路径上其他飞机，包括队友。
