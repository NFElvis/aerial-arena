# 飞行实验室

## 精确试验与局部估算

`physics.cjs` 是开发期离线工具，只依赖 Node.js。加载它的分析脚本不会出现在参赛程序里。默认使用内嵌的 Rust/Wasm 加速飞行与地形查询。用 `require("./physics.cjs").backend` 可查看实际内核。操纵输入、碰撞和判胜沿用原规则，正式录像由冻结的 JavaScript 裁判独立复核。包内没有任何内置飞行员的策略代码。

| 接口 | 用途 |
|---|---|
| start({map,seed,lane,blue,red}) | 生成公开练习的完整起点。blue 和 red 可填含 jet、gun、pack、first 的整备，缺省隼影均衡挂载 |
| place(startState,seat,{x,y,z,yaw,speed}) | 在第零步自定初始位置、速度和航向，返回新状态，自动配平。seat 为 0 蓝、1 红 |
| observe(state,seat) | 与比赛中相同的单席可见观察。可用不同遮挡和距离检查失联 |
| fork(state) | 复制当前实验，不改变原状态 |
| advance(state,[blueAction,redAction]) | 原地推进一次 0.1 秒决策，若中途结束则停在判罚步 |
| branch(state,[{steps,blue,red}]) | 从完整开局或已发布的比赛状态分叉。steps 以 0.1 秒为单位。返回每次决策后的 track、最低离地高度 clearance、最终 state。输入省略则该席空操作 |
| restore(录像文件内容,决策编号) | 从匹配的完整比赛记录恢复状态。编号从 0 开始，例如 175 对应 17.5 秒。先使用 verify.cjs 核对整个发布包 |
| retest(录像文件内容,决策编号,[{steps,blue,red}]) | 没写出的席位沿用原录像已经解算的操纵。显式传 {} 才是空操作。最多飞到原录像结束，atTapeEnd 为真表示已到该步，winner 为 null 表示推演时还没决出胜负。不会替你猜测原程序的违规或新反应 |
| predict(view,[{steps,action}]) | 只读本机公开数据的近似试飞。忽略武器、对手和未知飞控记忆。撞地时给 impactAt，单位秒。适合比较短期方向，不保证命中或规避 |
| ground(x,z,map)、obstacle(x,y,z,map) | 查询地面高度和当前位置的障碍 |

两条路线的示例见 examples/plan.cjs 和 examples/plan.json。只有你自己在本地构造的完整训练局面和已公开录像允许使用全知信息。改动作后对手怎么应对需要自己假设，想观察真实反应请向裁判申请对练。不得把历史录像中的敌机位置当作本局可见状态。

## 批量推演

少量路线直接用 `branch`。本地 Node.js 脚本可以复用 `createPool()` 并行试飞。下面的示例保存为与 `physics.cjs` 同目录的 `trials.cjs`，用 Node.js 24 运行。仅用于本地脚本，受限工具、实战 AA 和裁判的单席练习队列均不开放线程接口。

```js
const lab = require('./physics.cjs')
async function main() {
  const pool = lab.createPool()
  try {
    const tasks = Array.from({length: 200}, (_, i) => ({
      options: {map: 'coast', seed: i + 1},
      plan: [{steps: 60, blue: {level: true}, red: {thrust: 0.3}}],
      summary: true
    }))
    const results = await pool.run(tasks)
    console.log(results[0].elapsed, results[0].clearance)
  } finally {
    await pool.close()
  }
}
main().catch(e => { console.error(e.message); process.exitCode = 1 })
```

- 每项用 `options` 指定 `start` 的开局参数，或用 `initial` 传入已有的完整状态。动作计划与 `branch` 相同，批次完成前不要改动输入。顺序与任务一一对应，任何一项出错会拒绝整批。
- 默认返回完整的 `branch` 结果。只要末态和统计可加 `summary: true`，得到 `elapsed、clearance、peakG、end、winner、reason、atTapeEnd`。峰值过载取每次决策后的样本，最低离地高度检查每个物理步。
- 等前一批返回后再向同一个池提交下一批，首批包含线程启动和地图初始化开销。默认按可用处理器和内存分配，最多 24 个线程。可用 `createPool(4)` 指定数量。大批完整轨迹占内存，建议分批处理。
- 重复试飞同一段录像时，可以把只读的录像原文传给 `retest`，避免反复解析和校验。传入可变对象会重新校验。命令行 `predict` 比较多条路线时自动复用同一个开局或录像起点。

## 数据口径

data/ 下有五机统一条件实测、武器表、挂载限制、地形与开局航线、可用字段和可见及失联样例。所有角度用弧度，速度米每秒，垂直轴为 y。损伤数据是已损坏比例，机况 life 是剩余点数。天花板和边界会接管控制。data/weapons.json 里的时间以 60 步一秒计，主武器 beat 是最短射击间隔，激光 powerByPriorHits 按此前短距连续命中 0 到 6 次排列，超出 focusRange 时按基础伤害。导弹的 impact 是单枚直接命中，graze 是外圈擦伤，secondBeat 是第二枚延迟。地形遮挡可能让追击目标暂时消失。
