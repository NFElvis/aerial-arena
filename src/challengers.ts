import type {Arena,Kit,Setup} from './catalog.ts'
import {edition,rulesId} from './contestRules.ts'
import {format,type PilotMeta} from './pilotFile.ts'
import {packed} from './payload.ts'

type Dossier=Pick<PilotMeta,'jet'|'gun'|'pack'|'callsign'|'first'>&{
  title:string,signature:string,move:string,counter:string,paint:[string,string,string],
  showcase:{map:Arena,seed:number,rival:string,at:number,hint:string,drill:string}
}

// One source of truth for the hangar, match, exported file and review tools.
// Paint is cosmetic. No pilot id or opponent identity enters the simulation.
const regulars={
  gull:{callsign:'界鸥',jet:'falcon',gun:'classic',pack:'MMSSSLFB',
    title:'航线校准员',signature:'折尺',paint:['#b8c9cd','#344958','#ff773e'],
    move:'先偏开再反向切回来。隔着三五百米，等你横穿时用猎隼扫过你的航线。',
    counter:'留意他收平机翼的那一刻。把机头带出他的炮线，再切回去追。',
    showcase:{map:'canyon',seed:35718,rival:'wick',at:18,drill:'向右上偏转，保持速度掠过，别让他稳住炮线。',hint:'界鸥反向压坡，雨燕配合猎隼中距扫射逆转烛尾'}},
  wick:{callsign:'烛尾',jet:'wisp',gun:'stream',pack:'SSSSNNFB',
    title:'灯会领飞员',signature:'灯芯',paint:['#233853','#142032','#ffb84f'],
    move:'交会前就准备抢弯。她会收油放襟翼，把你留在流光最擅长的近距离。',
    counter:'交会后继续加速穿出去。她一旦收油，就很难跟上你爬升。',
    showcase:{map:'pillars',seed:72238,rival:'forge',at:20,drill:'向左下切过交点，提防雨燕，穿出石峰后立即拉开。',hint:'两机隔峰失去目视，烛尾放襟翼抢内圈，用流光贴身击败逆翎'}},
  post:{callsign:'驰笺',jet:'volt',gun:'laser',pack:'RRSSSLFB',
    title:'环礁信使',signature:'投递',paint:['#abbac1','#414e5e','#ec4933'],
    move:'穿过交点后斜向爬升，看你能不能跟上。再压下机头折返，用岩鹰和星弦打第二轮。',
    counter:'别追着逐电爬。向他折返的内侧切进去，逼他低速转弯。',
    showcase:{map:'city',seed:56808,rival:'bell',at:9,drill:'向左上切开，别追着逐电爬，提前占住他回转的内侧。',hint:'驰笺从楼后现身，掠过后爬升折返，星弦接岩鹰'}},
  bell:{callsign:'礁钟',jet:'orca',gun:'laser',pack:'RRRRSLNF',
    title:'雾港报时员',signature:'潮轮',paint:['#465458','#1a292e','#51ceae'],
    move:'苍鲸转身慢，他会稳住机头，先打长空，再等你飞近才把岩鹰送过来。',
    counter:'第一轮尽量用转弯避开。把诱饵留给岩鹰，贴近后抢他的另一侧。',
    showcase:{map:'caldera',seed:45159,rival:'forge',at:10,drill:'左转躲长空，注意第二轮岩鹰。',hint:'等并锋交出诱饵，礁钟才在 965 米打出岩鹰'}},
  shear:{callsign:'剪霞',jet:'raven',gun:'stream',pack:'DDSSSLFF',
    title:'山口摄影师',signature:'双折',paint:['#302c46','#191927','#f55d81'],
    move:'压低切入，叠羽分两拍追上你。交会前突然反扣，贴到身后用流光扫射。',
    counter:'别跟着左右摇摆。留出速度，等她反向压坡后再换一层高度。',
    showcase:{map:'city',seed:42974,rival:'wick',at:7,drill:'先右转爬升，出楼群后别急着改平，留意叠羽的第二拍。',hint:'剪霞贴港区切过楼后，重新发现飞萤，长空接两枚叠羽'}},
  needle:{callsign:'孤针',jet:'falcon',gun:'heavy',pack:'RRMMSLFB',
    title:'高塔守望者',signature:'穿线',paint:['#475972','#162b43','#83deff'],
    move:'从高处斜切，提前摆好炮口。即使你在加速拉开，他也敢赌一公里外的重炮。',
    counter:'拉开距离后别急着改平。小幅改变航向和高度，骗他把重炮打空。',
    showcase:{map:'canyon',seed:312175,rival:'shear',at:68,drill:'向左下切，来弹逼近再放诱饵。避过三炮还要防岩鹰。',hint:'孤针剩 13%，在一公里外连中三炮逆转剪霞'}},
  echo:{callsign:'回声',jet:'wisp',gun:'laser',pack:'DDSSLNNF',
    title:'峡谷测绘员',signature:'复响',paint:['#435057','#252f3c','#bcdb69'],
    move:'叠羽先后追来，转弯时用星弦黏住你。还剩一口气时，擦身而过的碎云也会近炸。',
    counter:'躲过第一拍别立刻改平。再换一次方向，穿出去，别让她在身后稳住机头。',
    showcase:{map:'coast',seed:167469,rival:'needle',at:31,drill:'带速度向右上飞，避开短距照射。',hint:'回声仅剩 10%，借碎云近炸和星弦连续命中翻盘'}},
  forge:{callsign:'并锋',jet:'raven',gun:'classic',pack:'PPMSSSLF',
    title:'船坞试飞员',signature:'合刃',paint:['#713d32','#292931','#ffd49a'],
    move:'从外侧切进来，跟到两翼炮线交汇的距离，把双岚和机头的猎隼一起打出去。',
    counter:'别让他稳定跟在身后四百米。突然收油换层，让他从侧面冲过去。',
    showcase:{map:'fjord',seed:76195,rival:'shear',at:28,drill:'先向左上切出炮线，再压低机头换层。',hint:'并锋仅剩 2%，双岚配合猎隼击中剪霞，逆转取胜'}}
} as const satisfies Record<string,Dossier>
// Competitive pilots bring their own programs. Keep the regular flight
// school, its eight-pilot benchmark and its completion target independent.
const competitors={
  voyager:{callsign:'旅者',jet:'volt',gun:'stream',pack:'PPDDLNFB',first:'horizon',
    title:'维亚切斯拉娃·巴兰尼科娃',signature:'VOYAGER',paint:['#f2f5f7','#18202c','#f0b93d'],
    bio:'这位试飞员梦想着进入太空。她已经比绝大多数人更接近那里。',
    move:'先抢高度，再倒扣俯冲。等你横穿炮线，流光和双岚会一起开火。',
    counter:'别追着逐电爬升。留住速度，等她压下机头再反向切进内圈。',
    showcase:{map:'canyon',seed:1977,rival:'shear',at:14,drill:'向左上拉起，避开她俯冲时的炮线。等来弹接近再放诱饵。',hint:'旅者爬升至 3,382 米，近乎倒飞切入，用流光和双岚击坠剪霞'}}
} as const satisfies Record<string,Dossier&{bio:string}>
export const crew={...regulars,...competitors}
export type Competitive=keyof typeof competitors
export type Challenger=keyof typeof regulars
export type Opponent=keyof typeof crew
export const roster=Object.keys(regulars) as Challenger[]
export const competitiveRoster=Object.keys(competitors) as Competitive[]
export const opponents:Opponent[]=[...roster,...competitiveRoster]
export const isChallenger=(value:unknown):value is Challenger=>typeof value==='string'&&Object.hasOwn(regulars,value)
export const isOpponent=(value:unknown):value is Opponent=>typeof value==='string'&&Object.hasOwn(crew,value)
export const isCompetitive=(value:unknown):value is Competitive=>typeof value==='string'&&Object.hasOwn(competitors,value)
// Use the same identity resolver for rosters, official tapes and awards.
// A user program named "gull" is not the built-in arena.gull.
export function cardOwner(card:{identity:string,callsign:string,kit:Kit}){
  const regular=card.identity.startsWith('id:arena.')
  const id=card.identity.slice(regular?'id:arena.'.length:'id:'.length)
  if(!card.identity.startsWith('id:')||!isOpponent(id)||regular!==isChallenger(id))return
  if(crew[id].callsign===card.callsign&&crew[id].jet===card.kit.jet)return id
}
export const legacyCrew={gull:'falcon',wick:'wisp',post:'volt',bell:'orca',shear:'raven'} as const
export function assigned(id:Opponent):Kit{
  const d:Dossier=crew[id]
  return packed({jet:d.jet,gun:d.gun,missile:d.first??'standard'},d.pack)
}
export function challengeSetup(home:Setup,id:Opponent,map:Arena):Setup{
  return {map,physics:'realistic',blue:{...home.blue},red:assigned(id)}
}
export function assemble(id:Challenger,body:string){
  const {callsign,jet,gun,pack}=crew[id]
  return format({id:'arena.'+id,callsign,author:'Aerial Arena',jet,gun,pack,engine:edition,rules:rulesId},
    "const role = '"+id+"'\n"+body.replaceAll('\r\n','\n'))
}
