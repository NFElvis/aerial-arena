import {jetIds,type Airframe} from './fleet.ts'

// All balance values below are game counters, measured in simulation ticks.
// No loadout is tied to a player, camera, difficulty, or pilot implementation.
export const arenas={
  coast:{name:'云岬群岛',tag:'海峡 · 积云',note:'海风推着成团的白云越过群岛。穿过双塔大桥，沿灯塔贴海飞行。',alt:820},
  canyon:{name:'赤砂峡谷',tag:'斜阳 · 高云',note:'高空只有几绺薄云，河谷开阔明亮。低飞时留意前方的独立岩柱。',alt:710},
  fjord:{name:'霜脊峡湾',tag:'极光 · 低云',note:'低云沿海湾铺开，遮住大片雪坡。穿出云顶，能看到两侧的山脊。',alt:890},
  city:{name:'暮湾新城',tag:'蓝调 · 云带',note:'狭长云带斜穿港湾。大楼有碰撞，留意楼顶的红灯。',alt:590},
  caldera:{name:'熔火环礁',tag:'火山 · 厚云',note:'高耸云团沿环形山聚集。下方是喷烟的火山口与黑沙海岸。',alt:890},
  pillars:{name:'天柱峰林',tag:'双谷 · 碎云',note:'碎云绕过石峰，西谷沿溪蜿蜒，东谷较宽。小地图上橙色区域是接近或高于当前高度的山体。',alt:695}
}
// Set true to restore archived guns (burst, pod).
export const INCLUDE_ARCHIVED_GUNS=false
export const activeGunIds=['classic','stream','heavy','laser'] as const
export const archivedGunIds=['burst','pod'] as const
export const guns={
  classic:{name:'猎隼',tag:'标准机炮',note:'射速、弹速与伤害均衡，无额外热量或散射限制。',clip:120,reload:108,beat:3,damage:2,range:1320,tint:0xffdf89,tone:158},
  stream:{name:'流光',tag:'转轮机枪',note:'高射速高弹速，近距压制强；连射积热会过热，远距离存在确定性散射。',clip:180,reload:114,beat:2,damage:2,range:1180,tint:0x70ebff,tone:276},
  burst:{name:'棱镜',tag:'三连回能',note:'点按一组三发，连续命中三次可回充 12 点加力。',clip:54,reload:108,beat:14,damage:3,range:1250,tint:0xbfa0ff,tone:222},
  heavy:{name:'雷鸣',tag:'大口径机炮',note:'备弹少、单发伤害高、射程远，但射速慢、弹速低，需留足提前量。',clip:24,reload:138,beat:16,damage:14,range:1600,tint:0xff9267,tone:94},
  laser:{name:'激光',tag:'高能光束',note:'高速光束持续 0.05 秒，扫过目标最多造成 1 点伤害。',clip:160,reload:108,beat:3,damage:1,range:1400,tint:0x6bffea,tone:340},
  pod:{name:'双岚',tag:'机炮吊舱',note:'两翼各一条弹道，双点预瞄。占两个挂点，滚转更慢。',clip:112,reload:166,beat:5,damage:2,range:1100,tint:0xffd6ab,tone:126}
}
// Set true to restore archived missiles (comet, nova, twin, pulse).
export const INCLUDE_ARCHIVED_MISSILES=false
export const activeMissileIds=['standard','swift','horizon'] as const
export const archivedMissileIds=['comet','nova','twin','pulse'] as const
export const missiles={
  standard:{name:'青隼',tag:'通用红外',note:'中距均衡，2 发重创、3 发击落；尾后稳中，侧向急转或机动配合诱饵可躲。',damage:42,lock:48,range:3050,flight:138,cycle:265,cost:1,tint:0xff9d46},
  swift:{name:'雨燕',tag:'近距格斗',note:'捕获框更宽、锁定快、短时强跟随，2 发重创、3 发击落。射程短，缠斗压制强。',damage:35,lock:28,range:1850,flight:90,cycle:215,cost:1,tint:0x69edbf},
  horizon:{name:'长空',tag:'远距截击',note:'锁定距离 1.0 至 4.8 公里。超过 3.05 公里发射算远射，伤害从 44 降到 40。远射来袭时，放诱饵可打断追踪。',damage:44,lock:62,range:4800,flight:196,cycle:332,cost:1,tint:0xb2bcff},
  comet:{name:'彗星',tag:'重型破甲',note:'单次直接命中最强，锁定较慢。携带时增加阻力，逐枚减轻。',damage:51,lock:85,range:3400,flight:184,cycle:408,cost:1,tint:0xff7951},
  nova:{name:'震星',tag:'近炸',note:'擦身触发范围伤害 26 点，直接接触 44 点。冷却较长。',damage:44,lock:64,range:2560,flight:129,cycle:392,cost:1,tint:0xffbf76},
  twin:{name:'双星',tag:'双联',note:'两枚独立判定。同组两枚都命中，冷却缩短 1.5 秒。',damage:38,lock:42,range:2690,flight:137,cycle:313,cost:2,tint:0xff85a1},
  pulse:{name:'极电',tag:'脉冲',note:'命中削减 40 点加力，短暂阻止加力启动。',damage:21,lock:51,range:2850,flight:143,cycle:256,cost:1,tint:0xca9bff}
}
export const minimumRange=(id:Missile)=>id==='horizon'?1000:0
// Avoid losing a boundary frame to numerical noise after both avatars move.
export function rangeStatus(id:Missile,d:number){
  if(id==='horizon'){
    if(d<minimumRange(id)-1e-6)return -1
    return d>missiles[id].range+1e-6?1:0
  }
  return d>=missiles[id].range?1:0
}
export const seekerCone=(id:Missile)=>id==='swift'?.57:.358
export const capacity=(gun:Gun)=>gun==='pod'?6:8
export const HORIZON_FAR=3050, HORIZON_FAR_DAMAGE=40
export const NOVA_SPLASH=26
export const TWIN_BONUS=90
export const CHARGE_TICKS=45
export const HEAT_PAUSE=69
export type Arena=keyof typeof arenas
export type Gun=keyof typeof guns
export type Missile=keyof typeof missiles
export type Kit={jet:Airframe,gun:Gun,missile:Missile}
// Absence retains the flight rules of the original clips and program fixtures.
export type Setup={map:Arena,blue:Kit,red:Kit,physics?:'realistic'}
export type Selection={map?:Arena,blue?:Partial<Kit>,red?:Partial<Kit>,physics?:'realistic'}
export const arenaIds=Object.keys(arenas) as Arena[]
export const gunIds:Gun[]=INCLUDE_ARCHIVED_GUNS
  ?[...activeGunIds,...archivedGunIds]
  :[...activeGunIds]
export const missileIds:Missile[]=INCLUDE_ARCHIVED_MISSILES
  ?[...activeMissileIds,...archivedMissileIds]
  :[...activeMissileIds]
export const legacyGunMap:Record<string,Gun>={
  burst:'classic',pod:'classic'
}
export const legacyMissileMap:Record<string,Missile>={
  relay:'standard',comet:'standard',nova:'standard',twin:'standard',pulse:'standard'
}
function member<T extends string>(ids:T[],value:unknown,fallback=ids[0]):T{
  return ids.includes(value as T)?value as T:fallback
}
function pickGun(value:unknown,fallback:Gun=gunIds[0]):Gun{
  if(gunIds.includes(value as Gun))return value as Gun
  if(typeof value==='string'&&Object.hasOwn(legacyGunMap,value))return legacyGunMap[value]
  return fallback
}
function pickMissile(value:unknown,fallback:Missile=missileIds[0]):Missile{
  if(missileIds.includes(value as Missile))return value as Missile
  if(typeof value==='string'&&Object.hasOwn(legacyMissileMap,value))return legacyMissileMap[value]
  return fallback
}
export function configure(raw?:Selection|null):Setup{
  const map=member(arenaIds,raw?.map)
  const kit=(input?:Partial<Kit>,base?:Kit):Kit=>({
    jet:member(jetIds,input?.jet,base?.jet),
    gun:pickGun(input?.gun,base?.gun),missile:pickMissile(input?.missile,base?.missile)
  })
  const blue=kit(raw?.blue)
  const setup:Setup={map,blue,red:kit(raw?.red,blue)}
  if(raw?.physics==='realistic')setup.physics='realistic'
  return setup
}
export function fromLink(q:URLSearchParams):Setup{
  const kit=(prefix:string):Kit=>({jet:q.get(prefix+'jet') as Airframe,gun:q.get(prefix+'gun') as Gun,missile:q.get(prefix+'missile') as Missile})
  return configure({map:q.get('map') as Arena,blue:kit(''),red:kit('red_'),
    physics:q.get('physics')==='realistic'?'realistic':undefined})
}
export const kitName=(kit:Kit)=>guns[kit.gun].name+' · '+missiles[kit.missile].name
