import {jetIds,type Airframe} from './fleet.ts'
import {defaultPack,describePack,packed,parsePack,primaryIds,specials,totalStores,singlePack,rows,glyph,type Special} from './payload.ts'

// All balance values below are game counters, measured in simulation ticks.
// No loadout is tied to a player, camera, difficulty, or pilot implementation.
export const arenas={
  coast:{name:'云岬群岛',tag:'海峡 · 积云',note:'海峡适合加速穿插。看见桥塔时可沿海面拉开，绕到岛背后再折返。',alt:820},
  canyon:{name:'赤砂峡谷',tag:'斜阳 · 高云',note:'贴着河谷切进弯心，用独立岩柱挡住追兵。出弯前先看对岸的台地。',alt:710},
  fjord:{name:'霜脊峡湾',tag:'极光 · 雪岭',note:'峡湾沿雪脊弯曲。沿水面反打，或越过矮鞍部换边。重机转身要早留余量。',alt:890},
  city:{name:'维港',tag:'蓝调 · 双岸',note:'沿港湾贴水接近，借两岸高楼断开锁定。楼后很快就到半山，转弯时别只盯目标。',alt:590},
  caldera:{name:'熔火环礁',tag:'火山 · 厚云',note:'火山锥挡在航线之间。爬高可以抢先发现敌机，绕过火山侧翼则能把交会拖到近距。',alt:890},
  pillars:{name:'天柱峰林',tag:'双谷 · 碎云',note:'石峰会挡住视线和导弹。西谷窄，东谷宽。小地图的橙色区域接近或高于当前高度。',alt:695}
}
export const guns={
  // The four public cards follow #7. Other entries remain available for
  // the paired pod and for isolated trials of the earlier rule set.
  classic:{name:'猎隼',tag:'标准机炮',note:'弹道集中，随按随停。错过一轮也能快速装填，适合中距离持续跟瞄。',clip:90,reload:72,beat:4,damage:2,range:1160,tint:0xffdf89,tone:158},
  laser:{name:'星弦',tag:'近距脉冲',note:'850 米内连续照准，每三次命中升一档。外圈每次仅 1 点，打空或停顿会失焦。松开回充，过热停火。',clip:48,reload:108,beat:3,damage:1,range:1050,focusRange:850,tint:0x6bffea,tone:340},
  stream:{name:'流光',tag:'高速转膛',note:'近身提前扣下扳机，满转速每秒 30 发。热量越高弹道越散，过热会长时间停转。',clip:108,reload:117,beat:2,damage:3,range:860,tint:0x70ebff,tone:276},
  burst:{name:'棱镜',tag:'三连回能',note:'点按一组三发，连续命中三次可回充 12 点加力。',clip:54,reload:108,beat:14,damage:3,range:1250,tint:0xbfa0ff,tone:222},
  heavy:{name:'雷鸣',tag:'蓄能重炮',note:'慢弹道，远距离需多给提前量。等蓄满再点射可打出重击，抢射会消耗蓄能。',clip:16,reload:162,beat:24,base:6,damage:14,range:1390,tint:0xff9267,tone:94},
  pod:{name:'双岚',tag:'机炮吊舱',note:'两翼独立弹道，默认随主炮齐射。占两个挂点，滚转更慢。',clip:72,reload:166,beat:5,damage:3,range:900,tint:0xffd6ab,tone:126}
}
// Source card copy and roles from the hangar. The 'damage' field here belongs
// to old single-type clips. Mixed matches snapshot pointsByCard at departure.
function cardLabel(id:Special){
  const {name,tag,note}=rows.find(row=>row.key===glyph[id])!
  return {name,tag,note}
}
export const missiles={
  standard:{...cardLabel('standard'),damage:28,lock:48,range:3050,flight:138,cycle:278,cost:1,tint:0xff9d46},
  relay:{name:'天衡',tag:'雷达续引',note:'目标离开蓝框满半秒后直飞。忽略诱饵。',damage:34,lock:66,range:3640,flight:185,cycle:338,cost:1,tint:0x68c7ff},
  swift:{...cardLabel('swift'),damage:17,lock:30,range:2180,flight:116,cycle:204,cost:1,tint:0x69edbf},
  horizon:{...cardLabel('horizon'),damage:29,lock:80,range:4800,flight:228,cycle:379,cost:1,tint:0xb2bcff},
  nova:{...cardLabel('nova'),damage:44,lock:45,range:2560,flight:129,cycle:290,cost:1,tint:0xffbf76},
  twin:{...cardLabel('twin'),damage:38,lock:42,range:2690,flight:137,cycle:300,cost:2,tint:0xff85a1},
  comet:{...cardLabel('comet'),damage:51,lock:62,range:3400,flight:184,cycle:342,cost:1,tint:0xff7951},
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
export const HEAT_PAUSE=138
export const LASER_PAUSE=96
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
    const id=specials.find(m=>m===q.get(side+'missile'))
    if(parsePack(q.get(side+'pack')))continue
    if(id)q.set(side+'pack',singlePack(id))
    else if(!side)q.set('pack',defaultPack)
  }
  if(!q.has('physics'))q.set('physics','realistic')
  return fromLink(q)
}
export const kitName=(kit:Kit)=>guns[kit.gun].name+' · '+(kit.pack?describePack(kit.pack):missiles[kit.missile].name)
