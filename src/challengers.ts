import type {Arena,Kit,Setup} from './catalog.ts'
import {edition,rulesId} from './contestRules.ts'
import {format,type PilotMeta} from './pilotFile.ts'
import {packed} from './payload.ts'

type Dossier=Pick<PilotMeta,'jet'|'gun'|'pack'|'callsign'>&{
  title:string,signature:string,move:string,counter:string,paint:[string,string,string],
  showcase:{map:Arena,seed:number,rival:string,at:number,hint:string}
}

// One source of truth for the hangar, match, exported file and review tools.
// Paint is cosmetic. No pilot id or opponent identity enters the simulation.
const regulars={
  gull:{callsign:'界鸥',jet:'falcon',gun:'classic',pack:'MMSSSLFB',
    title:'航线校准员',signature:'折尺',paint:['#b8c9cd','#344958','#ff773e'],
    move:'先向右错开，再反切航线。你刚从弯里改平，猎隼的弹道就铺在前面。',
    counter:'看到他向右切，先守住高度。别急着反追第二个弯。',
    showcase:{map:'canyon',seed:60572,rival:'bell',at:10,hint:'留意两段相反的压坡，第二段接上机炮'}},
  wick:{callsign:'烛尾',jet:'wisp',gun:'stream',pack:'SSSSSLFB',
    title:'灯会领飞员',signature:'灯芯',paint:['#233853','#142032','#ffb84f'],
    move:'以较低速度接近，交会前收油放襟翼，抢先扣回小圈。流光在近处一轮就能撕开机翼。',
    counter:'把速度留到交会之后。直穿出去，拉开距离再掉头。',
    showcase:{map:'caldera',seed:3303,rival:'needle',at:12,hint:'看烛尾贴近时怎样用襟翼抢弯，接上一轮流光'}},
  post:{callsign:'驰笺',jet:'volt',gun:'laser',pack:'MMSSSLBB',
    title:'环礁信使',signature:'投递',paint:['#abbac1','#414e5e','#ec4933'],
    move:'斜穿交点，借加力爬升，再从高处折返。先用长空逼你转向，近身才点亮星弦。',
    counter:'别尾追逐电。向他折返的内侧切进去，逼他在低速下转弯。',
    showcase:{map:'coast',seed:51043,rival:'shear',at:13,hint:'看逐电穿过交点，爬高拉开再回头'}},
  bell:{callsign:'礁钟',jet:'orca',gun:'laser',pack:'RRSSSLFF',
    title:'雾港报时员',signature:'潮轮',paint:['#465458','#1a292e','#51ceae'],
    move:'宽翼提前压向一侧，用一段长弧封住出口。先用长空试探，再用岩鹰打直飞的对手。',
    counter:'留一枚诱饵防重弹。趁苍鲸已经压坡，贴近反打另一边。',
    showcase:{map:'coast',seed:3303,rival:'forge',at:63,hint:'看受伤的苍鲸怎样守住窗口，让岩鹰反击并锋'}},
  shear:{callsign:'剪霞',jet:'raven',gun:'stream',pack:'DDSSSLFF',
    title:'山口摄影师',signature:'双折',paint:['#302c46','#191927','#f55d81'],
    move:'急压一侧，再反扣抬头换层。等追兵冲到前面，用流光扫过翼根。',
    counter:'别跟着左右摇摆。先拉开一点，等她反打完再压机头。',
    showcase:{map:'coast',seed:3338,rival:'gull',at:33,hint:'看逆翎怎样反扣，叠羽先后两次追上隼影'}},
  needle:{callsign:'孤针',jet:'falcon',gun:'heavy',pack:'MMMSSLFB',
    title:'高塔守望者',signature:'穿线',paint:['#475972','#162b43','#83deff'],
    move:'从高侧斜切，提前摆好炮口。雷鸣蓄满才扣扳机，一发就能改变接下来的转弯。',
    counter:'别把平飞留给他。听到重炮后立即变向，利用两发之间的空档。',
    showcase:{map:'caldera',seed:3353,rival:'post',at:52,hint:'双方机况同为 42%，看孤针在一公里外连中三发重炮'}},
  echo:{callsign:'回声',jet:'wisp',gun:'laser',pack:'DDMSSNNF',
    title:'峡谷测绘员',signature:'复响',paint:['#435057','#252f3c','#bcdb69'],
    move:'先让你交出诱饵，再从偏侧追入。叠羽分两拍，碎云专收擦肩而过的残血。',
    counter:'用横向机动躲第一拍。第二拍过后再改平，别挤进近炸区。',
    showcase:{map:'city',seed:3339,rival:'bell',at:24,hint:'看叠羽先打出缺口，最后一轮星弦和碎云同时命中'}},
  forge:{callsign:'并锋',jet:'raven',gun:'classic',pack:'PPMSSSLF',
    title:'船坞试飞员',signature:'合刃',paint:['#713d32','#292931','#ffd49a'],
    move:'从弯外切入，跟到两翼炮线交汇的距离，再将双岚和主炮一起打出去。',
    counter:'别让他稳定跟在身后四百米。突然收油换层，让他从侧面冲过去。',
    showcase:{map:'city',seed:3314,rival:'gull',at:42,hint:'看两侧吊舱怎样和机头的猎隼一起开火'}}
} as const satisfies Record<string,Dossier>
// Invitational opponents can be flown and scored without changing the
// eight benchmark pilots or teaching the template to imitate guest code.
export const crew={...regulars,
  yaozi:{callsign:'鹞子',jet:'wisp',gun:'stream',pack:'SSSSSLFB',
    title:'特邀挑战者',signature:'回钩',paint:['#517271','#10242c','#dcf384'],
    move:'交会后减速收紧转弯，咬住尾巴。先用雨燕逼你改线，再贴近用流光扫射。',
    counter:'别在同一高度陪它绕。保住速度，拉开距离再从上方切回。',
    showcase:{map:'fjord',seed:3338,rival:'echo',at:26,hint:'看鹞子贴上回声，雨燕与流光连续命中'}}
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
