// The old duel director works on a pair of slots, a timeline of real
// contacts and a final damage receipt. Project the two participants into
// that space without changing any recorder-owned frame or numbering.
import {type Match,type Plane,type Slot,skyDist} from '../core.ts'
import {type FlightPath,aftermath,screenMatch,screenPlane} from '../aftermath.ts'
import {type Ending,endingPlan,endingShot} from '../duelEnd.ts'
import {type Film,director} from '../finishStory.ts'
import {recordStrike} from '../hitFeedback.ts'
import {replayBetween} from '../interpolate.ts'
import {contactPoint} from '../contactArt.ts'
import type {Raid,RaidCamera} from './types.ts'

type Pair=[number,number]
type Shot=ReturnType<typeof endingShot>
export type Ending141={
  plan:Ending,pair:Pair,actor:number,target:number,orphan:boolean,
  frames:Match[],source:Raid[],others:(FlightPath|undefined)[]
}
export type Lens141={
  ending:Ending141,shot:Shot,film:Film,id:Slot,age:number,screen:Match
}
export type Camera141=RaidCamera&{classic141:Lens141}
export type Sample141={
  state:Raid,camera:Camera141,renderTick:number,cut:Film['cut'],effect:number,reveal:boolean
}

function duel(s:Raid,pair:Pair):Match{
  const slot=(i:number):Slot=>i===pair[0]?0:1
  const between=(r:{owner:number,target:number})=>pair.includes(r.owner)&&r.target===pair[1-slot(r.owner)]
  return {p:[s.p[pair[0]],s.p[pair[1]]],free:false,tick:s.tick,seed:s.config.seed,
    clarity:1,sight:null,winner:null,reason:'',
    projectiles:s.projectiles.filter(between).map(q=>({...q,owner:slot(q.owner)})),
    contacts:s.contacts.filter(between).map(h=>({...h,owner:slot(h.owner)}))}
}

function participants(last:Raid){
  if(!last.network||!last.sides||!last.winner)return
  const losses=last.events.filter(e=>(e.type==='kill'||e.type==='crash')&&e.tick===last.tick&&last.p[e.target]?.life===0)
  if(!losses.length||losses.length>2)return
  const side=last.sides
  const live=last.p.map((_,i)=>i).filter(i=>last.p[i].life>0)
  // A decision with both sides still alive has no terminal victim.
  if(live.some(i=>side[i])&&live.some(i=>!side[i]))return
  const loss=losses[0],target=loss.target,crash=loss.type==='crash'
  const other=losses[1]?.target
  if(other!==undefined&&(last.winner!=='draw'||side[other]===side[target]||
    losses[1].type!==loss.type||!crash&&(loss.actor!==other||losses[1].actor!==target)))return
  const actor=crash?other??live.filter(i=>side[i]!==side[target]).sort((i,j)=>
    skyDist(last.p[i],last.p[target])-skyDist(last.p[j],last.p[target]))[0]:loss.actor
  if(!last.p[actor]||side[actor]===side[target])return
  const collision=crash&&loss.detail==='相撞'
  // Do not point a collision volume at a distant survivor.
  if(collision&&skyDist(last.p[target],last.p[actor])>55)return
  const orphan=other===undefined&&!last.p[actor].life
  if(last.winner==='draw'&&other===undefined)return
  // Duel ties follow local seat zero. Keep the selected casualty and
  // the caption on that same aircraft even when red crashed first.
  const pair:Pair=orphan||other!==undefined||side[target]?[target,actor]:[actor,target]
  return {actor,target,pair,orphan,crash,collision,losses}
}

export function buildEnding141(last:Raid,frames:Raid[],player:number):Ending141|undefined{
  const match=participants(last)
  if(!match)return
  const {pair,actor,target,orphan,crash,collision,losses}=match
  const tick=last.tick,source:Raid[]=[],history:Match[]=[]
  const from=Math.max(0,tick-217,frames[0]?.tick??tick)
  // Match[] in the original camera code is indexed by absolute tick.
  // Only a short, contiguous terminal window owns backing entries.
  for(const s of frames)if(s.tick>=from&&s.tick<tick)source[s.tick]=s
  source[tick]=last
  for(let t=from;t<=tick;t++){
    const s=source[t]
    if(!s||s.p.length!==last.p.length)return
    history[t]=duel(s,pair)
  }
  const final=history[tick],before=history[tick-1]
  if(!before)return
  final.reason=crash?(collision?'空中相撞':'触地'):'战机被击毁'
  final.winner=last.winner==='draw'?2:pair[0]===actor?0:1
  if(!crash)for(const e of losses){
    const owner:Slot=e.actor===pair[0]?0:1
    const marks=last.contacts.filter(h=>h.owner===e.actor&&h.target===e.target&&h.part&&h.power&&
      (h.special??h.card??h.gun)===e.weapon)
    const hit=marks.at(-1)
    if(!hit||!hit.part||!hit.power||!before.p[1-owner].life)return
    // The actual lethal contact is the last damage-bearing hit in the
    // ordered resolver for this pilot. Ignore other hits for camera choice.
    final.contacts=final.contacts.filter(c=>c.owner!==owner||c.id===hit.id)
    const points={port:0,starboard:0,engine:0,hull:0,tail:0}
    points[hit.part]=hit.power
    // Simultaneous damage from another aircraft belongs to its own pilot.
    const wear={...before.p[1-owner],life:hit.power}
    recordStrike(final,owner,wear,points,hit.kind==='bolt',!!hit.splash)
  }
  const seat=pair.indexOf(player)
  const plan=endingPlan(final,from,seat<0?null:seat as Slot,history)
  // No two-pilot score can prove a comeback in a larger formation.
  if(last.p.length>2){
    plan.deficit=0
    plan.closing='' // The team report owns the result and surviving roster.
  }
  if(orphan&&Number.isFinite(plan.hero)){plan.duration=plan.hero;plan.hero=Infinity}
  const others:(FlightPath|undefined)[]=[]
  const rest=last.p.map((_,i)=>i).filter(i=>!pair.includes(i)&&last.p[i].life>0)
  for(let n=0;n<rest.length;n+=2){
    const first=rest[n],second=rest[n+1]
    const paths=aftermath({...final,p:[last.p[first],last.p[second??first]],contacts:[],strikes:undefined})
    others[first]=paths[0]
    if(second!==undefined)others[second]=paths[1]
  }
  return {pair,actor,target,orphan,source,frames:history,plan,others}
}

// Extra aircraft remain in the same world. Reuse E8 quaternion interpolation
// across the vertical and never show future damage, ammunition or decisions.
function between(a:Raid,b:Raid,frac:number,ending:Ending141,screen:Match):Raid{
  const {pair,frames}=ending
  const p:Plane[]=a.p.slice()
  const extra=a.p.map((_,i)=>i).filter(i=>!pair.includes(i))
  for(let i=0;i<extra.length;i+=2){
    const j=extra[i],k=extra[i+1]
    const local=(s:Raid):Match=>({...frames[s.tick],p:[s.p[j],s.p[k??j]],projectiles:[],contacts:[]})
    const image=replayBetween(local(a),{...local(b),winner:2},frac)
    p[j]=image.p[0]
    if(k!==undefined)p[k]=image.p[1]
  }
  const projectiles=a.projectiles.map(q=>{
    const next=b.projectiles.find(x=>x.id===q.id)
    const hit=next?undefined:b.contacts.find(x=>x.id===q.id)
    const end=next??(hit&&b.p[hit.target]?contactPoint({...hit,owner:0},b.p[hit.target]):hit)
    if(!end)return q
    return {...q,x:q.x+(end.x-q.x)*frac,y:q.y+(end.y-q.y)*frac,z:q.z+(end.z-q.z)*frac}
  })
  for(const slot of [0,1] as const){
    const i=pair[slot],old=a.p[i],image=screen.p[slot]
    // Fire from a third pilot is intentionally absent in the two-seat
    // projection. Do not reveal that damage one sub-frame too early.
    p[i]=old.life===image.life?image:{...image,life:old.life,crashed:old.crashed,
      hitAge:old.hitAge,hitPart:old.hitPart,port:old.port,starboard:old.starboard,
      tail:old.tail,engine:old.engine,hull:old.hull}
  }
  return {...a,p,projectiles}
}

export function sampleEnding141(ending:Ending141,elapsed:number):Sample141{
  const {plan,frames,source,pair,others}=ending
  const t=Math.min(plan.duration,Math.max(0,elapsed))
  const shot=endingShot(plan,frames,t),{renderTick,effect,reveal}=shot
  const screen=effect&&plan.paths?screenMatch(shot.image,plan.paths,effect):shot.image
  const tick=Math.floor(renderTick),base=source[tick]
  const state=tick<renderTick?between(base,source[tick+1],renderTick-tick,ending,screen):{...base,p:base.p.slice()}
  if(effect){
    state.p[pair[0]]=screen.p[0];state.p[pair[1]]=screen.p[1]
    for(const [i,path] of others.entries())if(path)state.p[i]=screenPlane(path,effect)
  }
  let {id,film}=director(plan,t,10)
  if(ending.orphan&&film.cut==='shoulder'&&!state.p[pair[id]].life){
    // The missile can survive its launcher. Do not revive that pilot or
    // attach its departure to a surviving teammate.
    id=plan.subject;film={...film,cut:'detail'}
  }
  const classic141={ending,shot,film,id,age:t-plan.pre,screen}
  const camera:Camera141={focus:pair[id],mode:'track',outro:effect,classic141}
  return {state,camera,renderTick,cut:film.cut,effect,reveal}
}
