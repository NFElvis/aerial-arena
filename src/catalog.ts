import {jetIds,type Airframe} from './fleet.ts'
import {defaultPack,describePack,packed,parsePack,primaryIds,specials,totalStores} from './payload.ts'

// All balance values below are game counters, measured in simulation ticks.
// No loadout is tied to a player, camera, difficulty, or pilot implementation.
export const arenas={
  coast:{name:'云岬群岛',tag:'海峡 · 积云',note:'海风推着成团的白云越过群岛。穿过双塔大桥，沿灯塔贴海飞行。',alt:820},
  canyon:{name:'赤砂峡谷',tag:'斜阳 · 高云',note:'高空只有几绺薄云，河谷开阔明亮。低飞时留意前方的独立岩柱。',alt:710},
  fjord:{name:'霜脊峡湾',tag:'极光 · 雪岭',note:'沿峡湾低飞，穿过两侧雪峰间的山口。爬上外侧山脊，可以钻进成片的云团。',alt:890},
  city:{name:'暮湾新城',tag:'蓝调 · 云带',note:'狭长云带斜穿港湾。大楼有碰撞，留意楼顶的红灯。',alt:590},
  caldera:{name:'熔火环礁',tag:'火山 · 厚云',note:'高耸云团沿环形山聚集。下方是喷烟的火山口与黑沙海岸。',alt:890},
  pillars:{name:'天柱峰林',tag:'双谷 · 碎云',note:'碎云绕过石峰，西谷沿溪蜿蜒，东谷较宽。小地图上橙色区域是接近或高于当前高度的山体。',alt:695}
}
export const guns={
  // The four public cards follow #7. Other entries remain available for
  // the paired pod and for isolated trials of the earlier rule set.
  classic:{name:'猎隼',tag:'标准机炮',note:'稳定连射，无额外操作，不积热。',clip:90,reload:126,beat:4,damage:2,range:1160,tint:0xffdf89,tone:158},
  laser:{name:'星弦',tag:'脉冲激光',note:'青绿色短光束，单次仅扣 1 点机况。用连续的光迹观察自己的微调。',clip:160,reload:108,beat:3,damage:1,range:1400,tint:0x6bffea,tone:340},
  stream:{name:'流光',tag:'高速转膛',note:'连续开火会积热，松开即降温，过热时强制冷却。',clip:144,reload:117,beat:2,damage:1,range:940,tint:0x70ebff,tone:276},
  burst:{name:'棱镜',tag:'三连回能',note:'点按一组三发，连续命中三次可回充 12 点加力。',clip:54,reload:108,beat:14,damage:3,range:1250,tint:0xbfa0ff,tone:222},
  heavy:{name:'雷鸣',tag:'蓄能重炮',note:'停火自动蓄能，蓄满单发 8 点，连续射击时单发 4 点。',clip:24,reload:144,beat:16,damage:8,range:1390,tint:0xff9267,tone:94},
  pod:{name:'双岚',tag:'机炮吊舱',note:'两翼各一条弹道，双点预瞄。占两个挂点，滚转更慢。',clip:112,reload:166,beat:5,damage:2,range:1100,tint:0xffd6ab,tone:126}
}
export const missiles={
  standard:{name:'青隼',tag:'红外',note:'离架后自主追逐，拟真局有一段追冲。诱饵能打断追冲。',damage:28,lock:48,range:3050,flight:138,cycle:278,cost:1,tint:0xff9d46},
  relay:{name:'天衡',tag:'雷达续引',note:'目标离开蓝框满半秒后直飞。忽略诱饵。',damage:34,lock:66,range:3640,flight:185,cycle:338,cost:1,tint:0x68c7ff},
  swift:{name:'雨燕',tag:'格斗',note:'捕获框更宽，短时强跟随。航程短、单次损伤低。',damage:17,lock:27,range:2180,flight:116,cycle:182,cost:1,tint:0x69edbf},
  horizon:{name:'长空',tag:'远距',note:'仅在 1.5 至 4.8 公里内锁定。近身后需换用机炮。',damage:29,lock:80,range:4800,flight:228,cycle:379,cost:1,tint:0xb2bcff},
  nova:{name:'震星',tag:'近炸',note:'擦身触发范围伤害 26 点，直接接触 44 点。冷却较长。',damage:44,lock:64,range:2560,flight:129,cycle:392,cost:1,tint:0xffbf76},
  twin:{name:'双星',tag:'双联',note:'两枚独立判定。同组两枚都命中，冷却缩短 1.5 秒。',damage:38,lock:42,range:2690,flight:137,cycle:313,cost:2,tint:0xff85a1},
  comet:{name:'彗星',tag:'重型',note:'单次直接命中最强。携带时增加阻力，逐枚减轻。',damage:51,lock:85,range:3400,flight:184,cycle:408,cost:1,tint:0xff7951},
  pulse:{name:'极电',tag:'脉冲',note:'命中削减 40 点加力，短暂阻止加力启动。',damage:21,lock:51,range:2850,flight:143,cycle:256,cost:1,tint:0xca9bff}
}
export const LINK_TICKS=30
export const minimumRange=(id:Missile)=>id==='horizon'?1500:0
// Avoid losing a boundary frame to numerical noise after both avatars move.
export function rangeStatus(id:Missile,d:number){
  if(id==='horizon'){
    if(d<minimumRange(id)-1e-6)return -1
    return d>missiles[id].range+1e-6?1:0
  }
  return d>=missiles[id].range?1:0
}
export const channelWidth=(id:Missile)=>id==='swift'?.57:.358
export const capacity=(gun:Gun)=>gun==='pod'?6:8
export const NOVA_SPLASH=26
export const TWIN_BONUS=90
export const CHARGE_TICKS=45
export const HEAT_PAUSE=69
export type Arena=keyof typeof arenas
export type Gun=keyof typeof guns
export type Missile=keyof typeof missiles
export type Kit={jet:Airframe,gun:Gun,missile:Missile,pack?:string}
export const kitCapacity=(kit:Pick<Kit,'gun'|'pack'>)=>kit.pack?totalStores(kit.pack):capacity(kit.gun)
// Absence retains the flight rules of the original clips and program fixtures.
export type Setup={map:Arena,blue:Kit,red:Kit,physics?:'realistic'}
export type Selection={map?:Arena,blue?:Partial<Kit>,red?:Partial<Kit>,physics?:'realistic'}
export const arenaIds=Object.keys(arenas) as Arena[]
export const gunIds=Object.keys(guns) as Gun[]
export const missileIds=Object.keys(missiles) as Missile[]
function member<T extends string>(ids:T[],value:unknown,fallback=ids[0]):T{
  return ids.includes(value as T)?value as T:fallback
}
export function configure(raw?:Selection|null):Setup{
  const map=member(arenaIds,raw?.map)
  const kit=(input?:Partial<Kit>,base?:Kit):Kit=>{
    const result={jet:member(jetIds,input?.jet,base?.jet),
      gun:member(gunIds,input?.gun,base?.gun),missile:member(missileIds,input?.missile,base?.missile)}
    const pack=parsePack(input?.pack)??(input?.missile==null?base?.pack:undefined)
    return pack?packed(result,pack):result
  }
  const blue=kit(raw?.blue)
  const setup:Setup={map,blue,red:kit(raw?.red,blue)}
  if(raw?.physics==='realistic')setup.physics='realistic'
  return setup
}
export function fromLink(q:URLSearchParams):Setup{
  const kit=(prefix:string):Kit=>({jet:q.get(prefix+'jet') as Airframe,gun:q.get(prefix+'gun') as Gun,missile:q.get(prefix+'missile') as Missile,pack:parsePack(q.get(prefix+'pack'))})
  return configure({map:q.get('map') as Arena,blue:kit(''),red:kit('red_'),
    physics:q.get('physics')==='realistic'?'realistic':undefined})
}
// Shared by game links and the console. Scripted tours and archived
// single-type fixtures use fromLink() directly.
export function matchSetup(input=new URLSearchParams()):Setup{
  const q=new URLSearchParams(input)
  for(const side of ['','red_']){
    if(!primaryIds.some(id=>id===q.get(side+'gun')))q.delete(side+'gun')
    if(!specials.some(id=>id===q.get(side+'missile')))q.delete(side+'missile')
    const id=q.get(side+'missile')
    if(parsePack(q.get(side+'pack')))continue
    const single=id==='standard'?'M':id==='swift'?'S':id==='horizon'?'L':undefined
    if(single)q.set(side+'pack',single.repeat(8))
    else if(!side)q.set('pack',defaultPack)
  }
  if(!q.has('physics'))q.set('physics','realistic')
  return fromLink(q)
}
export const kitName=(kit:Kit)=>guns[kit.gun].name+' · '+(kit.pack?describePack(kit.pack):missiles[kit.missile].name)
