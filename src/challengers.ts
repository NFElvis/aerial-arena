import type {Arena,Kit,Setup} from './catalog.ts'
import {edition,rulesId} from './contestRules.ts'
import {format,type PilotMeta} from './pilotFile.ts'
import {packed} from './payload.ts'

type Dossier=Pick<PilotMeta,'jet'|'gun'|'pack'|'callsign'>&{
  title:string,signature:string,move:string,counter:string,paint:[string,string,string],
  showcase:{map:Arena,seed:number,rival:string,at:number,hint:string,drill:string}
}

// One source of truth for the hangar, match, exported file and review tools.
// Paint is cosmetic. No pilot id or opponent identity enters the simulation.
const regulars={
  gull:{callsign:'界鸥',jet:'falcon',gun:'classic',pack:'MMSSSLFB',
    title:'航线校准员',signature:'折尺',paint:['#b8c9cd','#344958','#ff773e'],
    move:'偏开一条航线再切回来。交会前先晃开来弹，回正时用猎隼扫过你的航线。',
    counter:'留意他收平机翼的那一刻。把机头带出他的炮线，再切回去追。',
    showcase:{map:'fjord',seed:5877,rival:'bell',at:44,drill:'避开迎头炮线，等界鸥改平再切回。',hint:'看界鸥躲过来弹，反向压坡，迎头一轮猎隼翻盘'}},
  wick:{callsign:'烛尾',jet:'wisp',gun:'stream',pack:'SSSSNNFB',
    title:'灯会领飞员',signature:'灯芯',paint:['#233853','#142032','#ffb84f'],
    move:'交会前就准备抢弯。她会收油放襟翼，把你留在流光最擅长的近距离。',
    counter:'交会后继续加速穿出去。她一旦收油，就很难跟上你爬升。',
    showcase:{map:'pillars',seed:8076,rival:'echo',at:21,drill:'斜向下穿出去，别跟烛尾抢第一圈。',hint:'看烛尾在交会前放下襟翼，怎样把回声留在近处'}},
  post:{callsign:'驰笺',jet:'volt',gun:'laser',pack:'MSSSLNBB',
    title:'环礁信使',signature:'投递',paint:['#abbac1','#414e5e','#ec4933'],
    move:'迎头加速穿过交点，借加力爬升，拉开距离再回来。长空逼你改线，星弦接手近战。',
    counter:'别追着逐电爬。向他折返的内侧切进去，逼他低速转弯。',
    showcase:{map:'city',seed:6610,rival:'bell',at:39,drill:'先右转避开来弹，别追着驰笺爬升。',hint:'看驰笺掠过苍鲸，加速爬升，再从高处折返开火'}},
  bell:{callsign:'礁钟',jet:'orca',gun:'laser',pack:'RRRRSLNF',
    title:'雾港报时员',signature:'潮轮',paint:['#465458','#1a292e','#51ceae'],
    move:'苍鲸转身慢，他会稳住机头，先打长空，再等你飞近才把岩鹰送过来。',
    counter:'第一轮尽量用转弯避开。把诱饵留给岩鹰，贴近后抢他的另一侧。',
    showcase:{map:'coast',seed:4411,rival:'shear',at:9,drill:'先侧切躲长空，给岩鹰留一次诱饵。',hint:'剪霞交出诱饵后，留意礁钟等到多近才打出岩鹰'}},
  shear:{callsign:'剪霞',jet:'raven',gun:'stream',pack:'DDSSSLFF',
    title:'山口摄影师',signature:'双折',paint:['#302c46','#191927','#f55d81'],
    move:'压低切入，叠羽分两拍追上你。交会前突然反扣，贴到身后用流光扫射。',
    counter:'别跟着左右摇摆。留出速度，等她反向压坡后再换一层高度。',
    showcase:{map:'city',seed:6610,rival:'needle',at:12,drill:'侧转带一点爬升，小心叠羽的第二枚。',hint:'看剪霞从港口低空切入，叠羽连中两次，再反向压坡'}},
  needle:{callsign:'孤针',jet:'falcon',gun:'heavy',pack:'MMMSSLFB',
    title:'高塔守望者',signature:'穿线',paint:['#475972','#162b43','#83deff'],
    move:'从高处斜切，提前摆好炮口。即使你在加速拉开，他也敢赌一公里外的重炮。',
    counter:'拉开距离后别急着改平。小幅改变航向和高度，骗他把重炮打空。',
    showcase:{map:'canyon',seed:5144,rival:'post',at:87,drill:'改变高度，别让孤针对准直线。',hint:'逐电正在拉开，留意孤针在一公里外命中的最后两炮'}},
  echo:{callsign:'回声',jet:'wisp',gun:'laser',pack:'DDMSSNNF',
    title:'峡谷测绘员',signature:'复响',paint:['#435057','#252f3c','#bcdb69'],
    move:'叠羽先后追来，转弯时用星弦黏住你。还剩一口气时，擦身而过的碎云也会近炸。',
    counter:'躲过第一拍别立刻改平。再换一次方向，穿出去，别让她在身后稳住机头。',
    showcase:{map:'caldera',seed:7343,rival:'gull',at:33,drill:'抢在回声贴近前变向，防碎云近炸。',hint:'落后的回声咬住界鸥，最后一轮碎云近炸与星弦同时命中'}},
  forge:{callsign:'并锋',jet:'raven',gun:'classic',pack:'PPMSSSLF',
    title:'船坞试飞员',signature:'合刃',paint:['#713d32','#292931','#ffd49a'],
    move:'从外侧切进来，跟到两翼炮线交汇的距离，把双岚和机头的猎隼一起打出去。',
    counter:'别让他稳定跟在身后四百米。突然收油换层，让他从侧面冲过去。',
    showcase:{map:'caldera',seed:7343,rival:'needle',at:32,drill:'向左上方拉起，再压低机头继续转。',hint:'看并锋怎样靠双岚和机头的猎隼同时命中，逆转战局'}}
} as const satisfies Record<string,Dossier>
// Invitational opponents can be flown and scored without changing the
// eight benchmark pilots or teaching the template to imitate guest code.
export const crew={...regulars,
  yaozi:{callsign:'鹞子',jet:'wisp',gun:'stream',pack:'SSSSSLFB',
    title:'特邀挑战者',signature:'回钩',paint:['#517271','#10242c','#dcf384'],
    move:'交会后减速收紧转弯，咬住尾巴。先用雨燕逼你改线，再贴近用流光扫射。',
    counter:'别在同一高度陪它绕。保住速度，拉开距离再从上方切回。',
    showcase:{map:'pillars',seed:50966,rival:'echo',at:30,drill:'向右下方俯冲，再带着速度拉起转弯。',hint:'鹞子收紧转弯，雨燕在五百米离架，流光贴近收尾'}}
} as const satisfies Record<string,Dossier>
export type Challenger=keyof typeof regulars
export type Opponent=keyof typeof crew
export const roster=Object.keys(regulars) as Challenger[]
export const opponents=Object.keys(crew) as Opponent[]
export const isChallenger=(value:unknown):value is Challenger=>typeof value==='string'&&Object.hasOwn(regulars,value)
export const isOpponent=(value:unknown):value is Opponent=>typeof value==='string'&&Object.hasOwn(crew,value)
export const legacyCrew={gull:'falcon',wick:'wisp',post:'volt',bell:'orca',shear:'raven'} as const
export function assigned(id:Opponent):Kit{
  const {jet,gun,pack}=crew[id]
  return packed({jet,gun,missile:'standard'},pack)
}
export function challengeSetup(home:Setup,id:Opponent,map:Arena):Setup{
  return {map,physics:'realistic',blue:{...home.blue},red:assigned(id)}
}
export function assemble(id:Challenger,body:string){
  const {callsign,jet,gun,pack}=crew[id]
  return format({id:'arena.'+id,callsign,author:'Aerial Arena',jet,gun,pack,engine:edition,rules:rulesId},
    "const role = '"+id+"'\n"+body.replaceAll('\r\n','\n'))
}
