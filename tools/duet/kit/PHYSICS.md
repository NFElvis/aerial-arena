# 06.3 开放工具赛 · 物理手册

比赛内核为 0.35.3，文件赛模式为 file-cup-6。角度用弧度，距离米，时间秒，角速度弧度/秒。计时器和接口的 tick 是 1/60 秒，一次决策持续 6 步，气动力每步积分两次。所有数值都为本游戏设定。

## 一分钟上手

在参赛文件的 `pilot(view)` 中直接使用全局 `AA`，不用导入。工具实现不计入交卷字数，自己写的调用语句照常计数。以下为独立的本地实验，**不要把 require 写进交卷**。在 Work 新建 try.js，用 `./node.exe try.js` 运行。受限席的 calc 已经提供 lab，直接计算 `lab.tools(lab.observe(lab.start({seed:57}),0)).predictFlight({manual:true,up:0.1},6)`。

```js
const lab = require('./physics.cjs')
const view = lab.observe(lab.start({seed: 57}), 0)
console.log(lab.tools(view).predictFlight({manual: true, up: 0.1}, 6))
```

实战对象只知道当前本机公开观测和地图。每次决策独立，调用不会改变操作、库存、随机数或对手。相同状态下不同调用从同一起点出发。完整实验用 FLIGHT.md 的 branch、advance、retest。局内不能导入任何模块，不能查看未观测的敌机或未来动作。普通网页和往届裁判不注入 AA，06.3 实战请使用本届文件赛裁判，录像可正常播放。

## 可用函数

**向量运算**　在选手解释器内执行，消耗原有计算额度。点或向量均为 `{x,y,z}`。速度另用 vx、vy、vz。先用 `AA.valid(p)` 检查三坐标有限，失去目视时不要拿 null 作数值。

- `dot(a,b)`、`norm(v)`、`unit(v)`、`plus(a,b)`、`sub(a,b)`、`mul(v,k)`、`distance(a,b)`、`angleBetween(a,b)` 分别为点积、长度、单位向量、加、减、数乘、距离、夹角。零向量单位化得零，夹角无定义时返回 null。
- `axes(a)` 和 `forward(a)` 接收姿态 yaw、pitch、bank，可选 spin。前者返回 forward、right、up 三个世界单位向量。后者只返回机头。`worldToBody(a,v)`、`bodyToWorld(a,v)` 只旋转向量，机身坐标为右 +x、上 +y、前 −z。世界 y 向上，姿态旋转顺序 YXZ。
- `velocity(a)` 将速度转为向量。`relativeMotion(a,b)` 返回 delta、dv（b 减 a）、distance 和 closing（接近为正）。`closest(a,b,seconds)` 返回给定非负时间窗内两点匀速的最近 time、distance，不含机体外形、控制或遮挡。

**实战推演**　所有方法使用 `AA.` 前缀。以下方法共享每次决策 8 次、36 点、每机每局 10800 点的专用额度。决策开始时重新分配本步额度，永不超过余下整局额度。超额返回 null，不中断对局。非法输入可抛出异常，发往工具的每个请求含方法名、默认参数和 JSON 标点最多 4096 字符。普通程序计算预算依然独立生效。开发期每次新建 lab.tools(view) 为新额度。

| 方法 | 点数 | 含义 |
| --- | ---: | --- |
| `budget()` | 0 | 消耗一次调用，返回余下 turn、calls、remaining |
| `terrain(x,z)` | 1 | ground 为地面高度，surface 在城市额外取建筑顶面的较大值。其他障碍物详见 terrain.ts |
| `lineOfSight(a,b)` | 3 | 两个给定坐标的地形视线检查，沿用 openView。单独不计云、传感器距离和目视记忆，无法查询未知目标 |
| `envelope()` | 1 | 本机结构与持续过载限制 limit、negative，最大滚转速率 maxRoll，静态失速参考速度 stallSpeed，当前速度下襟翼行程上限 flapLimit。实际可达值还取决于姿态、动压和舵面响应 |
| `predictFlight(action,ticks=6,pose=null)` | 1 + 步数 | 单机经指定动作后的位置、速度、姿态、角速度、过载等。1～30 个物理步 |
| `predictTrajectory(plan,pose=null)` | 1 + 总步数 | 另含逐步 track。plan 为 1～5 段 `[{ticks:6,action:{…}}]`，合计不超过 30，末段以外每段必须是 6 的倍数 |
| `projectile(weapon,target,ticks=30,options={})` | 1 + 步数除以 3 向上取整 | 单枚弹丸或导弹从本机当前姿态离架后的假设推演，1～90 步 |

**状态和误差**　单机从公开 self 重建。使用冻结的飞控和物理推进，忽略武器、其他飞机和机间碰撞，非公开的飞控历史、方向舵内部记忆等从中性值开始。每 6 步重新解释同一指向请求。出现撞地时只返回 tick、impactAt（相对秒数）和可选的撞地前 track，不把重生点当结果。正常返回 impactAt 为 null。参见 reference/predict.mjs 的 sample。

可选 pose 与弹道 target 都须明确提供 jet、x/y/z、vx/vy/vz。水平位置绝对值不超过 16000，垂直不超过 9000，速度分量不超过 700。姿态 yaw/pitch/bank 可省，默认沿速度方向且无坡度滚转。角速度、alpha、beta、损伤、持续过载与襟翼行程可按 reference/predict.mjs 补入。pose 初速须在 40～600 米/秒，pack 默认空挂，控制器和油门从中性初始化。它只代表选手的假设。

**弹道**　weapon 为 weapons.json 中的编号。以当前离膛姿态独立发射一枚，不考察锁定、库存或开火资格。使用正式生成、制导、散布、场景和机体碰撞函数，目标保持所给世界速度和姿态，不会自行机动。options.slot 为零基导弹槽号（0～7，默认 0），side 为吊舱 left 或 right，flareAt 是假设目标释放诱饵的步号，1 起。返回 track（离架、每 6 步及结束）、active、diverted、passed、contact。接触含 surface、part、splash 和标称 power。结果不代表实际伤害或命中承诺。整段计划预扣额度。预算不足时，能支付的 1 点请求费仍会扣除。

## 数据与可读源码

- data/aircraft.json 是五机当前数据。data/flight-model.json 同时提供量纲、挂架、损伤、公式常量、参考点和源码校验值。airdata.ts 的 mass、area、inertia、moments 为质量、主翼面积和滚转/俯仰/偏航顺序的惯量、力矩。thrust 和 boostThrust 是基准牛顿值。fleet.ts 的 top 用于高速阻力，charge/drain 为加力恢复/消耗，response 与 yaw 参与控制。文件中旧运动学的同名 roll、drag、thrust 不作为 C1 物理表。
- reference/ 是冻结代码阅读副本。省略策略、机库文案和私有赛务，不能作为可导入模块。core.ts 的 step 给出 60 Hz 的调用顺序。aero.ts 的 instructor、integrate、advanceFlight 计算操纵、气动力和姿态。rigidBody.ts、airdata.ts 给出转动、舵效与密度。机翼受损会改变有效翼载荷，loadEnvelope 给出结构边界，实际升力另受攻角、速度和高度限制。damage.ts、flaps.ts 给出连续响应。
- data/weapons.json 以八格整备为准。导弹的 turn 为每步基础转角，wind 为启动加速尺度，hold 为诱饵残像时间尺度，详见 inbound.ts、projectiles.ts。旧单弹计数未用于八格命中。雷鸣使用主炮冷却 cd，首发就绪，持续开火间隔 45 步，每发标称 14，无蓄力字段。双岚的成组节奏以 armament.ts 的 playPod 为准。几何见 planform.ts、stage.ts、separation.ts。
- sight.ts、weather.ts、terrain.ts 和 victoria/ 处理地形、能见度与视线。contestView.ts、programAction.ts 列出观察和动作边界。文件中的地名保留冻结版本标识，city 显示名为霓湾新城。比赛只依据相同版本的本届裁判判定。
