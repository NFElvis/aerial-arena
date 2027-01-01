import {fleet} from '../fleet.ts'
import {guns,missiles} from '../e8/weapons.ts'
import {arenas} from '../venues.ts'
import type {Line} from '../commentary.ts'
import type {Raid,RaidCamera,RaidEvent,RaidRound} from './types.ts'

export type Lens13=RaidCamera&{partner?:number,projectile?:number}
export type Angle13='director'|'pair'|'victim'|'pilot'|'wide'|'round'
export type Beat13={
  tick:number,first:number,last:number,name:string,actor:number,target:number,
  kind:RaidEvent['type']|'decision',score:number,terminal?:true,projectile?:number,orphan?:boolean
}
export type Cue13=Line&{priority:number}
export const stamp13=(ticks:number)=>{
  const seconds=Math.floor(Math.max(0,ticks)/60)
  return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')
}
const distance=(p:{x:number,y:number,z:number},q:{x:number,y:number,z:number})=>
  Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)
export const blue13=(s:Raid,i:number)=>s.sides?s.sides[i]===1:i>0&&i<=s.config.team.length
export const alive13=(s:Raid,i:number)=>i>=0&&s.p[i]?.life>0
const seats=(s:Raid)=>s.p.map((_,i)=>i)
export const rowOrder13=(s:Raid)=>seats(s).sort((i,j)=>Number(blue13(s,j))-Number(blue13(s,i)))
export function seat13(s:Raid,i:number){
  if(!s.p[i])return '未知机位'
  if(!s.config.rivals)return !i?s.config.boss==='spar'?'陪练':'余烬':i===1?'长机':i===2?'僚机':'三号机'
  return blue13(s,i)?'蓝'+i:'红'+(!i?1:i+1-s.config.team.length)
}
export function aircraft13(s:Raid,i:number){
  if(!s.p[i])return ''
  if(!s.config.rivals&&i===0&&s.p[i].relic)return 'XF-01'
  return fleet[s.p[i].jet].name
}
export function pilot13(s:Raid,i:number){
  const blue=blue13(s,i)
  return (blue?s.config.roster?.[i-1]:s.config.redRoster?.[i?i-s.config.team.length:0])?.name??''
}
export const map13=(s:Raid)=>arenas[s.p[0].map]?.name??'空域'
const weaponNames:Record<string,string>={talon:'鹞击',frost:'霜刃',lance:'贯星',salvo:'赤潮',fence:'断层',sun:'日冕'}
for(const [key,weap] of Object.entries({...guns,...missiles}))weaponNames[key]=weap.name
export const weapon13=(key?:string)=>key&&Object.hasOwn(weaponNames,key)?weaponNames[key]:''
const loss=(e:RaidEvent)=>e.type==='kill'||e.type==='crash'
export function hasEnding(s:Raid){
  return s.tick>0&&(s.winner==='team'||s.winner==='boss'||s.winner==='draw')
}
export function verdict13(s:Raid){
  if(!hasEnding(s))return ''
  if(s.winner==='draw')return '平局'
  if(s.config.rivals)return s.winner==='team'?'蓝队获胜':'红队获胜'
  return s.winner==='team'?'编队获胜':s.config.boss==='spar'?'陪练获胜':'余烬获胜'
}
function eventName(s:Raid,e:RaidEvent){
  const pilot=seat13(s,e.actor),enemy=seat13(s,e.target),tool=weapon13(e.weapon)
  switch(e.type){
    case 'kill':return pilot+(blue13(s,e.actor)===blue13(s,e.target)?' 误击 ':' 击落 ')+enemy
    case 'crash':return pilot+' · '+(e.detail??'坠毁')
    case 'launch':return pilot+' · '+(e.detail??(tool||'导弹'))+'发射'
    case 'maneuver':return pilot+' · '+(e.detail??'机动')
    case 'hit':return pilot+' · '+(tool||'火力')+'命中'
    case 'flank':return '侧翼交叉火力'
    case 'module':return e.detail??'部件损毁'
    case 'burst':return e.detail??'近距短扫'
    case 'phase':return e.detail??'阶段转换'
    default:return ''
  }
}
const score=(e:RaidEvent)=>{
  switch(e.type){
    case 'kill':return 100
    case 'crash':return 92
    case 'module':return 77
    case 'phase':return 71
    case 'burst':return e.weapon==='interrupt'?86:e.weapon==='talon'?56:0
    case 'maneuver':return 59
    case 'flank':return 47
    case 'launch':return e.weapon?58:34
    case 'hit':return (e.value??0)>=5?Math.min(81,42+(e.value??0)):0
    default:return 0
  }
}
// Events come from an indexed Projection, never from an unverified external
// list. Figure out the last *actual* loss, not merely the last marker.
// A timeout, an early export or simultaneous eliminations has no fake killer.
export function ending13(s:Raid,events:readonly RaidEvent[]):Beat13|undefined{
  if(!hasEnding(s))return
  const losses=events.filter(e=>e.tick===s.tick&&loss(e)&&s.p[e.target]?.life<=0)
  const clock=s.tick>=s.config.limit&&s.p.some((p,i)=>p.life>0&&blue13(s,i))&&
    s.p.some((p,i)=>p.life>0&&!blue13(s,i))
  const e=!clock&&losses.length===1?losses[0]:undefined
  const survivor=seats(s).find(i=>alive13(s,i)&&blue13(s,i)===(s.winner==='team'))
  const target=e?.target??survivor??seats(s).find(i=>alive13(s,i))??0
  const actor=e&&s.p[e.actor]?e.actor:target
  const kind=e?.type??'decision'
  const matches=e?.type==='kill'?s.contacts.filter(c=>c.target===target&&c.owner===actor&&c.kind==='chaser'&&
      (c.power??0)>0&&!!c.part&&(c.special??c.card??c.gun)===e.weapon):[]
  // Two simultaneous hits from the same rail do not establish which one
  // delivered the finishing damage. Keep the pair in shot in that case.
  const mark=matches.length===1?matches[0]:undefined
  return {tick:s.tick,last:s.tick,first:Math.max(0,s.tick-(mark?242:e?183:142)),kind,actor,target,
    name:e?eventName(s,e):losses.length>1?'多机同时出局':'终场',score:120,terminal:true,
    orphan:kind==='kill'&&!alive13(s,actor),
    ...(mark?{projectile:mark.id}:{})}
}

// Strong events first, then restore chronology. A single sustained burst or
// volley must not occupy every slot. Retain each distinct elimination.
export function picks13(s:Raid,events:readonly RaidEvent[]){
  const chosen:Beat13[]=[]
  const used=new Map<string,number[]>()
  const items=events.map(e=>({e,n:score(e)})).filter(x=>x.n&&x.e.tick<=s.tick&&x.e.tick>=1&&
    s.p[x.e.actor]&&s.p[x.e.target]).sort((a,b)=>b.n-a.n||a.e.tick-b.e.tick)
  for(const {e,n} of items){
    if(chosen.length===12)break
    const name=eventName(s,e),bucket=used.get(name)??[]
    if(!loss(e)&&bucket.some(t=>Math.abs(t-e.tick)<960))continue
    if(chosen.some(b=>loss(e)?b.tick===e.tick&&b.target===e.target:Math.abs(b.tick-e.tick)<200))continue
    bucket.push(e.tick);used.set(name,bucket)
    chosen.push({tick:e.tick,first:Math.max(0,e.tick-(loss(e)?150:e.type==='launch'?62:99)),
      last:Math.min(s.tick,e.tick+(e.type==='launch'||e.type==='maneuver'?164:92)),
      kind:e.type,name,actor:e.actor,target:e.target,score:n})
  }
  return chosen.sort((a,b)=>a.tick-b.tick)
}
export function playlist13(picks:readonly Beat13[],final?:Beat13){
  const list:Beat13[]=final?[final]:[]
  const ranked=picks.slice().sort((a,b)=>b.score-a.score||a.tick-b.tick)
  for(const b of ranked){
    if(list.length>=5)break
    if(!list.some(c=>c.first<=b.last&&c.last>=b.first))list.push(b)
  }
  return list.sort((a,b)=>a.tick-b.tick)
}
export function angles13(b:Beat13):Array<[Angle13,string]>{
  const list:Array<[Angle13,string]>=[['director','导播']]
  if(b.kind==='kill'){
    if(b.actor!==b.target&&!b.orphan)list.push(['pilot','攻击方'],['pair','交锋'])
    list.push(['victim','受击方'])
    if(b.projectile!==undefined)list.push(['round','弹道'])
  }else if(b.kind==='crash')list.push(['victim','近景'])
  else list.push(['pilot','追尾'])
  list.push(['wide','全景'])
  return list
}
export const clipSpeed13=(b:Beat13,tick:number)=>{
  const left=b.tick-tick
  if(b.kind==='decision')return 1
  if(b.kind==='kill'||b.kind==='crash')return left>77?1:left>24?.5:left>=-8?.25:.5
  return left>30||left< -55?1:.5
}
const liveIds=(s:Raid)=>seats(s).filter(i=>alive13(s,i))
const otherSide=(s:Raid,id:number)=>liveIds(s).filter(i=>blue13(s,i)!==blue13(s,id))
const nearFoe=(s:Raid,id:number)=>otherSide(s,id).sort((i,j)=>distance(s.p[id],s.p[i])-distance(s.p[id],s.p[j]))[0]
export function available13(s:Raid,...want:number[]){
  for(const i of want)if(alive13(s,i))return i
  return liveIds(s)[0]??0
}
export function nextLens13(s:Raid,focus:number,mode:RaidCamera['mode'],partner?:number):Lens13{
  const id=available13(s,focus)
  if(!s.p[id]||!alive13(s,id))return {focus:id,mode:'wide',cut:true}
  if(mode==='track'){
    const mate=partner!==undefined&&partner!==id&&alive13(s,partner)?partner:nearFoe(s,id)
    if(mate===undefined)return {mode:'chase',focus:id,cut:true}
    return {mode,focus:id,partner:mate,cut:true}
  }
  return {mode,focus:id,cut:true}
}
function roundLens(s:Raid,q:RaidRound):Lens13{
  return {focus:available13(s,q.owner,q.target),mode:'missile',projectile:q.id,cut:true}
}
export function clipLens13(s:Raid,b:Beat13,angle:Angle13):Lens13{
  const {actor,target}=b,delta=b.tick-s.tick
  const anchor=available13(s,actor,target)
  if(angle==='wide'||!alive13(s,anchor))return {focus:anchor,mode:'wide',cut:true}
  if(angle==='director'&&b.kind==='decision')return {focus:anchor,mode:'wide',cut:true}
  if(angle==='victim')return nextLens13(s,available13(s,target,actor),'portrait')
  if(angle==='pilot')return nextLens13(s,anchor,'chase')
  if(angle==='pair')return nextLens13(s,anchor,'track',target)
  if(b.projectile!==undefined&&(angle==='round'||delta>29&&delta<127)){
    const round=s.projectiles.find(q=>q.id===b.projectile&&q.owner===actor&&q.kind==='chaser')
    if(round)return roundLens(s,round)
  }
  if(b.kind==='launch'&&delta<=0){
    const round=s.projectiles.find(q=>!q.passed&&q.owner===actor&&q.target===target&&q.kind==='chaser'&&Math.abs(q.born-b.tick)<12)
    if(round)return roundLens(s,round)
  }
  if(b.kind==='maneuver'||b.orphan&&!alive13(s,actor))return nextLens13(s,anchor,'portrait')
  if(b.kind==='crash'||(b.kind==='kill'||b.kind==='hit')&&delta<=32&&delta>=0)
    return nextLens13(s,available13(s,target,actor),'portrait')
  return nextLens13(s,anchor,'track',target)
}
export function sameLens13(a:Lens13,b:Lens13){
  return a.focus===b.focus&&a.mode===b.mode&&a.cockpitView===b.cockpitView&&a.partner===b.partner&&a.projectile===b.projectile
}

// Pick a pair based on current engagement, never on future tape events.
// A minimum hold protects a close pass from rapid target/launcher churn.
export class Director13{
  private since=-1
  private last=-1
  reset(){this.since=this.last=-1}
  cut(s:Raid,cam:Lens13):Lens13|undefined{
    if(s.tick<=this.last||s.tick-this.last>1)this.since=-1
    this.last=s.tick
    const age=this.since<0?Infinity:s.tick-this.since
    const dead=!alive13(s,cam.focus)||cam.partner!==undefined&&!alive13(s,cam.partner)
    const lost=cam.mode==='missile'&&!s.projectiles.some(q=>q.id===cam.projectile&&!q.passed)
    const elimination=s.events.find(e=>loss(e))
    const impact=s.events.find(e=>e.type==='hit'&&(e.value??0)>=10)
    const fresh=s.events.find(e=>e.type==='launch')
    if(!dead&&!lost&&age<92)return
    if(!dead&&!lost&&!elimination&&!impact&&!fresh&&age<224)return
    const living=liveIds(s)
    const pick=()=>{
      if(!living.length)return {focus:0,mode:'wide',cut:true} as Lens13
      if(s.winner)return nextLens13(s,available13(s,elimination?.actor??-1,cam.focus),'portrait')
      if(elimination&&elimination.actor!==elimination.target&&alive13(s,elimination.actor))
        return nextLens13(s,elimination.actor,'portrait')
      const shot=s.projectiles.filter(q=>q.kind==='chaser'&&!q.passed&&alive13(s,q.target))
        .sort((a,b)=>distance(a,s.p[a.target])-distance(b,s.p[b.target]))[0]
      if(shot&&cam.mode!=='missile'&&(fresh||distance(shot,s.p[shot.target])<850))return roundLens(s,shot)
      if(impact&&alive13(s,impact.actor)&&alive13(s,impact.target))
        return nextLens13(s,impact.actor,'track',impact.target)
      let rank=-Infinity,focus=living[0],partner=-1
      for(const i of living){
        const x=s.p[i]
        for(const j of living){
          if(blue13(s,i)===blue13(s,j))continue
          const y=s.p[j],gap=distance(x,y)
          const weight=3900/(gap+130)+(s.target[i]===j?1.6:0)+(s.target[j]===i?.45:0)+
            (x.flash?.8:0)+(y.hitAge<.7?1:0)+(i===cam.focus?.5:0)+(x.lock>0?.8:0)
          if(weight>rank){rank=weight;focus=i;partner=j}
        }
      }
      if(partner<0)return nextLens13(s,focus,'chase')
      const gap=distance(s.p[focus],s.p[partner])
      if(living.length>2&&gap>2600&&cam.mode!=='wide')return nextLens13(s,focus,'wide')
      if(cam.mode==='track'&&cam.focus===focus)return nextLens13(s,focus,'chase')
      return nextLens13(s,focus,'track',partner)
    }
    const candidate=pick()
    this.since=s.tick
    return sameLens13(cam,candidate)?undefined:candidate
  }
}
