import {contestView} from '../contestView.ts'
import {PilotError,decodeAction} from '../programAction.ts'
import {since} from './rules.ts'
import type {Order,RadioFocus,RadioIntent,RadioMessage,RaidConfig,RaidInput,RaidSense} from './types.ts'

export const ORDERS:readonly Order[]=['attack','cover','split']
export const RADIO_INTENTS:readonly RadioIntent[]=[
  'engage','bait','flank','cover','evade','vent','module','regroup','clear'
]
export const RADIO_FOCUSES:readonly RadioFocus[]=[
  'boss','radar','vector','control','engine','escort','turret','bay','hull'
]
export const INTENT_LABELS:Record<RadioIntent,string>={
  engage:'自由进攻',
  bait:'引开火力',
  flank:'侧翼包夹',
  cover:'掩护救援',
  evade:'规避求援',
  vent:'抢打散热',
  module:'集火拆件',
  regroup:'重整编队',
  clear:'航线清空'
}
export const FOCUS_LABELS:Record<RadioFocus,string>={
  boss:'目标',
  radar:'测距雷达',
  vector:'矢量喷口',
  control:'尾舵',
  engine:'发动机',
  escort:'护航机',
  turret:'炮塔',
  bay:'机库',
  hull:'主壳体'
}

const RADIO_KEYS=new Set(['intent','focus','data','tag'])
function badRadio(message:string):never{throw new PilotError('action',message)}

export function sanitizeRadio(raw:unknown,utf8=false):RadioMessage{
  if(!raw||typeof raw!=='object'||Array.isArray(raw))badRadio('radio 必须是一个对象')
  const obj=raw as Record<string,unknown>
  for(const k of Object.keys(obj))if(!RADIO_KEYS.has(k))badRadio('未知的 radio 字段 '+k.slice(0,32))
  if(typeof obj.intent!=='string'||!RADIO_INTENTS.includes(obj.intent as RadioIntent))
    badRadio('radio.intent 必须是有效的战术意图枚举')
  const clean:RadioMessage={intent:obj.intent as RadioIntent}
  if(obj.focus!==undefined&&obj.focus!==null){
    if(typeof obj.focus!=='string'||!RADIO_FOCUSES.includes(obj.focus as RadioFocus))
      badRadio('radio.focus 必须是有效的部位或目标标识')
    clean.focus=obj.focus as RadioFocus
  }
  if(obj.data!==undefined&&obj.data!==null){
    if(!Array.isArray(obj.data)||obj.data.length>4)badRadio('radio.data 最多包含 4 个数值')
    const arr:number[]=[]
    for(const v of obj.data){
      if(typeof v!=='number'||!Number.isFinite(v)||Math.abs(v)>1e6)badRadio('radio.data 中的数值无效或越界')
      arr.push(v)
    }
    if(arr.length)clean.data=arr
  }
  if(obj.tag!==undefined&&obj.tag!==null){
    if(typeof obj.tag!=='string')badRadio('radio.tag 必须是字符串')
    const stripped=obj.tag.replace(/[\x00-\x1f\x7f<>\/\\]/g,'').trim()
    if(!stripped||stripped.length>12)badRadio('radio.tag 长度须为 1 至 12 个字符')
    clean.tag=stripped
  }
  const serial=JSON.stringify(clean)
  if((utf8&&serial.length>52?new TextEncoder().encode(serial).length:serial.length)>160)badRadio('radio 序列化后不能超过 160 字节')
  return clean
}

export function formatRadioLine(msg:RadioMessage){
  if(msg.tag)return msg.tag
  const base=INTENT_LABELS[msg.intent]
  return msg.focus&&msg.focus!=='boss'?base+' · '+FOCUS_LABELS[msg.focus]:base
}

export function buildPilotView(v:RaidSense,rules?:RaidConfig['rules']){
  const r10=since(rules,10)
  const stateMap=r10&&v.allyStates?new Map(v.allyStates.map(s=>[s.id,s])):undefined
  const allies=v.allies.map(({id,jet,life,x,y,z,vx,vy,vz,speed,gun,rockets})=>{
    const extra=stateMap?.get(id)
    if(!extra)return {id,jet,life,x,y,z,vx,vy,vz,speed,gun,rockets}
    return {
      id,jet,life,x,y,z,vx,vy,vz,speed,gun,rockets,
      flares:extra.flares,boost:extra.boost,locked:extra.locked,visible:extra.visible,
      underThreat:extra.underThreat,incomingTime:extra.incomingTime,
      ...(since(rules,11)?{targetId:extra.targetId??0}:{}),
      ...(extra.radio?{radio:extra.radio}:{})
    }
  })
  const base={
    ...contestView(v),
    id:v.id,targetId:v.targetId,order:v.order,allies,
    ...(v.visible&&v.ventTicks?{ventTicks:v.ventTicks}:{}),
    ...(v.bursts?.length?{bursts:v.bursts.map(({x,y,z,radius,ticks})=>({x,y,z,radius,ticks}))}:{}),
    ...(v.warning?{warning:{kind:v.warning.kind,ticks:v.warning.ticks}}:{})
  }
  if(!r10)return base
  return {
    ...base,
    ...(since(rules,11)?{mode:v.mode??'raid',side:v.side??'blue',teamSize:v.teamSize??1,seat:v.id,
      muzzleSpeed:({heavy:since(rules,15)&&v.mode==='battle'?1290:1140,classic:1410,stream:1410,laser:0} as Record<string,number>)[v.self.gun],inheritsVelocity:true}:{}),
    ...((rules==='R15B'||rules==='R15C')&&v.mode==='battle'?{sharedTrack:v.sharedTrack??0}:{}),
    ...(since(rules,14)?{leaderId:v.leaderId,requests:v.requests??[],ownRadio:v.ownRadio}:{}),
    ...(since(rules,13)?{timeLimit:v.timeLimit,remainingTime:v.remainingTime}:{}),
    ...(v.allySight?{allySight:v.allySight}:{}),
    ...(v.enemies?{enemies:since(rules,11)&&v.allySight&&v.mode==='raid'?
      v.enemies.map(e=>({...e,shared:v.allySight})):v.enemies}:{}),
    ...(v.boss?{boss:v.boss}:{}),
    ...(v.subsystems?{subsystems:v.subsystems}:{})
  }
}

export function parsePilotAction(text:string,view:RaidSense,rules?:RaidConfig['rules']):RaidInput{
  if(typeof text!=='string'||text.length>1024||!text.startsWith('{'))
    throw new PilotError('action','pilot 必须同步返回最多 1024 个字符的操作对象')
  let parsed:Record<string,unknown>
  try{parsed=JSON.parse(text)}catch{throw new PilotError('action','操作对象无法解析')}
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))
    throw new PilotError('action','pilot 应返回一个操作对象')
  const {order,radio,targetId,request,...rest}=parsed
  const action:RaidInput=decodeAction(JSON.stringify(rest),view,true)
  if(targetId!==undefined&&targetId!==null){
    if(!since(rules,11)||![0,4,5].includes(targetId as number))throw new PilotError('action','目标编号不合法')
    if(view.mode==='battle'&&view.enemies?.some(e=>e.id===targetId))action.targetId=targetId as number
  }
  if(request!==undefined){
    if(!since(rules,14)||(request!=='focus'&&request!=='help'))throw new PilotError('action','R14 及以上 request 只支持 help 或 focus')
    action.request=request
  }
  if(order!==undefined){
    if(view.id!==(since(rules,14)?view.leaderId??1:1)||!ORDERS.includes(order as Order))
      throw new PilotError('action','只有长机可以下达 attack、cover 或 split 指令')
    action.order=order as Order
  }
  if(radio!==undefined&&radio!==null){
    if(!since(rules,10))throw new PilotError('action','当前规则版本不支持 radio 双向通信')
    action.radio=sanitizeRadio(radio,since(rules,11))
  }
  return action
}

export function buildAiPromptTemplate(seatLabel='僚机',bossName='余烬（XF-01）'){
  return `请你为网页空战游戏《苍穹竞技场 · R10》编写一份**${seatLabel}**自动驾驶脚本（单文件 JavaScript，不超过 32768 字符）。

## 一、运行环境与硬性约束
1. 运行在独立 QuickJS 沙盒，**不要使用** \`import\`、\`export\`、\`require\`、异步 \`async/await\`、网络或 \`Date/performance\`（\`Math.random\` 已按开局确定性化）。
2. 必须定义同步函数 \`function pilot(view)\`，每秒调用 10 次（模拟步长 60Hz，每次返回持续 6 步）。
3. 返回值必须是一个普通对象（序列化后 ≤ 1024 字节）。不能同时使用 \`pointer\` 与 \`manual/bodyAxes\`。

## 二、核心输入字段（\`view\`）
- **自机 \`view.self\`**：\`x, y, z, vx, vy, vz, speed, yaw, pitch, bank, life, ammo, heat, overheat, rockets, lock, flares, flareCD, boost, gun, missile, stalled, hitAge\`
- **敌机与目标 \`view.visible / view.other / view.target / view.lastSeen\`**：
  - 当 \`view.visible === true\` 时：\`other\` 含目标坐标/速度/血量；\`target\` 含相对机头偏角 \`{ right, up, range }\`（弧度与米）。
  - 当 \`view.visible === false\`（被云或山遮挡）且队友能看见时：\`view.allySight\` 提供队友数据链共享的 \`{ x, y, z, vx, vy, vz, age, from }\`（仅可用于绕山包抄导航，不可强行导弹锁定）。
- **Boss 公开态势 \`view.boss\`**：\`{ stage, aimingAt, ventTicks, charging, chargeTicks, crossfireAngle, crossfireActive, modules: { radar, vector, control } }\`
  - \`aimingAt\` 为 Boss 当前机头/大招正在瞄准的友机 \`id\`（或 \`null\`）；\`ventTicks > 0\` 时表示「贯星」炮口刚刚开火或被打断后进入**散热暴露窗口**（直击引擎暴击无装甲减免）；
  - \`charging\` 为 Boss 当前正在蓄力的大招（\`'lance' | 'salvo' | 'fence' | null\`），\`chargeTicks\` 为剩余蓄力 ticks；
  - \`crossfireAngle\` 与 \`crossfireActive\` 表示自机与牵制队友对 Boss 形成的空间夹角（度）及是否已处于 \`60°–155°\` 有效交叉火力位置。
- **可拆子系统 \`view.subsystems\`**：\`[{ id, part, intact, exposed, x, y, z, range, right, up }]\`（\`id\` 包含 \`radar\` 测距雷达 / \`vector\` 矢量喷口 / \`control\` 尾舵 / \`engine\` 发动机）。
- **地形与威胁预警**：\`clearance\`（离地高度）, \`terrainAhead\`, \`obstacleAhead\`, \`edge\`（距边界距离）；\`incomingTime\`（最近来弹预估撞击秒数）；\`warning\`（\`{ kind: 'lance'|'salvo'|'fence'|'frost', ticks }\`，60 ticks = 1 秒）；\`bursts\`（断层空爆固定爆点 \`[{ x, y, z, radius, ticks }]\`）。
- **编队与双向通信**：\`view.id\`（1 为长机，2/3 为僚机）；\`view.order\`（人类/长机下达的 \`'attack' | 'cover' | 'split'\`）；\`view.allies\`（存活队友数组，含 \`x, y, z, vx, vy, vz, life, flares, boost, locked, visible, underThreat, incomingTime, radio\`）。

## 三、输出字段（\`pilot(view)\` 返回值）
- **操控**：推荐用机头导引 \`pointer: { right, up }\`（弧度）或手动轴 \`right, up, thrust\`（-1 ~ 1），以及 \`boost\`（加力）、\`flaps\`（襟翼）。
- **武器**：\`fire\`（主炮）、\`missile\`（导弹，需 \`view.locked\`）、\`select\`（切换弹种 \`'standard'|'swift'|'horizon'|'nova'|'twin'|'comet'\`）、\`flare\`（诱饵，\`incomingTime < 0.65\` 时释放）、\`reload\`（脱战装填）。
- **指令与双向电台（R10 核心）**：
  - 只有 \`view.id === 1\` 可返回 \`order: 'attack' | 'cover' | 'split'\`；
  - 任意友机均可返回 \`radio: { intent, focus, data, tag }\`（≤ 160 字节）：
    - \`intent\`：\`'engage' | 'bait' | 'flank' | 'cover' | 'evade' | 'vent' | 'module' | 'regroup' | 'clear'\`
    - \`focus\`（可选）：\`'boss' | 'radar' | 'vector' | 'control' | 'engine' | 'hull'\`
    - \`data\`（可选）：最多 4 个数字的数组
    - \`tag\`（可选）：≤ 12 字中文短句（会实时显示在人类屏幕与观战画面下方，例如 \`"遭锁规避，帮拉仇恨"\`）。

## 四、对手「${bossName}」关键机制与配合要点
1. **以物理机制交叉破招（切忌单线排成一串）**：同线尾追不仅同吃空爆，还会被余烬短冷却「眼镜蛇反咬」与快速翻滚撤离散热窗口教训；双机与余烬保持 **60°–155° 交叉夹角**可从物理上锁死其眼镜蛇反咬、延迟侧翼盲区雷达告警，并令不同方向射来的交叉导弹免疫余烬的定向热诱饵！
2. **子系统拆件与蓄力协同打断**：优先集火拆毁余烬的 \`radar\`（削弱导弹预警并终止赤潮/越肩）、\`vector\`（彻底瘫痪眼镜蛇矢量机动）与 \`control\`（触发 0.6 秒气动失稳并削弱扫射）；当 \`boss.charging === 'lance' | 'salvo'\` 瞄准队友时，从侧翼集火要害（引擎或机鼻）达到阈值即可强行**协同打断**蓄力并强开散热口！
3. **余烬招式应对**：
   - **断层空爆（\`view.bursts\`）**：预警瞬间爆点已固定，用惯性位置 \`self + v * ticks/60\` 判定若在 \`radius + 25\` 内就立刻侧切脱圈；
   - **贯星电磁炮（\`warning.kind === 'lance'\`）**：\`ticks <= 42\` 时坚决横切离开原航线；**发射后进入散热（\`boss.ventTicks > 0\`）**时立刻通知并集火 \`engine\`；
   - **眼镜蛇反咬 & 越肩霜刃（\`frost\`）**：别在 400 米内顶着满加力死咬尾部；听到 \`frost\` 预警立刻大角度横切并留诱饵。
4. **绝对防呆**：优先防撞地（\`clearance < 220 || terrainAhead\`）与停火防误伤队友（计算己方弹道线是否穿过 \`ally\`）。

## 五、最小可运行骨架（请在此基础上写出高水平协同策略）
\`\`\`js
function pilot(v) {
  const a = v.self, b = v.other, r = v.target;
  const low = Math.min(v.clearance, a.y - v.terrainAhead) < 230 || v.obstacleAhead;
  const flare = v.incomingTime !== null && v.incomingTime < 0.65;
  let radio = { intent: 'engage', focus: 'boss', tag: '编队接敌' };
  if (low) return { up: 1, thrust: 1, flare, radio: { intent: 'evade', tag: '低空拉起' } };
  if (v.incomingTime !== null && v.incomingTime < 1.35) {
    return { right: a.bank > 0 ? -1 : 1, up: 0.4 - a.pitch, thrust: 1, flare, radio: { intent: 'evade', tag: '躲避来弹中' } };
  }
  if (!v.visible) {
    if (v.allySight) {
      const s = v.allySight, dx = s.x - a.x, dy = s.y - a.y, dz = s.z - a.z;
      const yaw = Math.atan2(Math.sin(a.yaw - Math.atan2(-dx, -dz)), Math.cos(a.yaw - Math.atan2(-dx, -dz)));
      const up = Math.atan2(dy, Math.hypot(dx, dz)) - a.pitch;
      return { pointer: { right: yaw * 1.4, up: up * 1.4 }, thrust: 0.85, radio: { intent: 'flank', tag: '收链绕山包抄' } };
    }
    return { right: v.lastSeen ? r.right : 0.35, up: 0.1 - a.pitch, thrust: 0.7, radio };
  }
  if (v.boss && v.boss.ventTicks > 0) radio = { intent: 'vent', focus: 'engine', tag: '散热窗口，集火引擎！' };
  const lead = a.gun === 'laser' ? 0 : r.range / 1500;
  const dx = b.x - a.x + b.vx * lead, dy = b.y - a.y + b.vy * lead, dz = b.z - a.z + b.vz * lead;
  const yaw = Math.atan2(Math.sin(a.yaw - Math.atan2(-dx, -dz)), Math.cos(a.yaw - Math.atan2(-dx, -dz)));
  const up = Math.atan2(dy, Math.hypot(dx, dz)) - a.pitch;
  return {
    pointer: { right: yaw * 1.5, up: up * 1.5 },
    thrust: 0.8,
    boost: r.range > 1200 && a.boost > 25,
    fire: r.range < 1050 && Math.hypot(yaw, up) < 0.08,
    missile: v.locked && r.range < 1900 && r.range > 180,
    flare,
    radio
  };
}
\`\`\`

请直接输出完整可用的 \`pilot(view)\` 代码，不需要分段省略。`
}
