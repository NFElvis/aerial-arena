import {create,sense,step,type Match,type Slot,type Action,type Observation} from './core.ts'
import {type Kit,type Arena,arenas} from './catalog.ts'
import {trimStart} from './aero.ts'
import {recordSight} from './sight.ts'
import {compile,PilotTimeout,type BudgetEvent} from './brain.ts'
import {PilotError} from './programAction.ts'
import {budget,rulesId,edition,forfeit,newCourt,sides,verdictPoints,BRAIN,HZ,type Pair} from './contestRules.ts'
import {parse} from './pilotFile.ts'
import {packed} from './payload.ts'

export type Card={callsign:string,author:string,identity:string,sha256:string,engine:string,rules:string,kit:Kit}
export type Entry={card:Card,source:string}
export type Fixture={map:Arena,draw:string,players:Pair<Card>}
export type Failure={seat:Slot,tick:number,phase:'load'|'tick',code:'program'|'action'|'load_limit'|'pilot_limit',detail:string,event?:BudgetEvent}
export type Usage={load:number,total:number,peak:number,calls:number}
export type Score=ReturnType<typeof result>
export type Control=Pair<Action>
export type Seat={tick:(v:Observation)=>Action,dispose:()=>void,usage?:()=>{load:number,total:number,tick:number}}
type SeatFactory=(id:Slot)=>Promise<Seat>
export type Observer={frame?:(s:Match)=>void,action?:(tick:number,input:Control)=>void,progress?:(tick:number)=>void}

export async function register(text:string):Promise<Entry>{
  const file=await parse(text)
  if(file.errors.length)throw Error(file.errors.join('，'))
  const {meta,identity,sha256,source}=file
  if(!meta||!identity)throw Error('试赛需要完整的 .pilot.js 飞行员文件，含呼号和整备')
  if(meta.rules!==rulesId)throw Error('参赛规则不符，请确认并声明 rules: '+rulesId)
  if(meta.engine!==edition)throw Error('参赛版本不符，需要 engine: '+edition)
  const {callsign,author,engine,jet,gun,pack,first}=meta
  if([...callsign].length>20||[...author].length>48)throw Error('呼号最多 20 字，作者最多 48 字')
  const kit=packed({jet,gun,missile:first??'standard'},pack)
  return {card:{callsign,author,engine,rules:rulesId,identity,sha256,kit},source}
}

// Independent 32-bit words for blue and red positions and two private pilot
// streams. Keep the draw private until both seats of a fixture have flown.
export function randomDraw(){
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')
}
export async function digest(text:string){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('')
}
export const validDraw=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{32}$/.test(v)
export const word=(draw:string,index:number)=>Number.parseInt(draw.slice(8*index,8*index+8),16)

export function opening({map,players,draw}:Fixture){
  if(!validDraw(draw)||!Object.hasOwn(arenas,map))throw Error('开局编号或地图无效')
  const s=create(false,0,{map,blue:players[0].kit,red:players[1].kit,physics:'realistic'})
  for(const id of sides){
    const plane=s.p[id],n=word(draw,id)
    const unit=(k:number)=>((n>>>(8*k))&255)/255
    plane.x=640*unit(0)-320
    plane.y=arenas[map].alt+10+120*unit(1)
    plane.z=(id?-1:1)*(3390+160*unit(2))
    plane.yaw=(id?Math.PI:0)+.12*(unit(3)-.5)
    plane.style=.5
    trimStart(plane)
  }
  // Never inherit a contact or a remembered position from the default spawn.
  s.sight=null
  recordSight(s)
  s.court=newCourt()
  return s
}

export function result(s:Match){
  if(s.winner===null||!s.court)throw Error('没有有效裁决')
  return {tick:s.tick,winner:s.winner,verdict:s.court.verdict,reason:s.reason,points:verdictPoints(s),
    life:[s.p[0].life,s.p[1].life] as Pair<number>,end:s.court.end,last:s.court.last}
}

function failure(e:unknown,seat:Slot,tick:number,phase:Failure['phase']):Failure{
  if(e instanceof PilotTimeout&&e.event.type!=='host_abort'){
    const event=e.event
    const label=event.type==='load_limit'?'启动':event.scope==='match'?'整场':'单步'
    return {seat,tick,phase,code:event.type,event,detail:label+'计算达到限额 '+event.limit}
  }
  if(e instanceof PilotError)return {seat,tick,phase,code:e.kind,detail:e.message.slice(0,150)}
  // Fail closed: an infrastructure or simulator error cannot cost a seat points.
  throw e
}
export function failureText(f:Failure){
  return (f.seat?'红':'蓝')+'方 · '+(f.phase==='load'?'启动':(f.tick/HZ).toFixed(1)+' 秒')+' · '+f.detail
}

const meter=():Usage=>({load:0,total:0,peak:0,calls:0})
export async function officiate(fixture:Fixture,seat:SeatFactory,obs:Observer={}){
  const s=opening(fixture)
  const pilots:Seat[]=[],failures:Failure[]=[],usage:Pair<Usage>=[meter(),meter()]
  let contact=false,lastDamage=0
  const charge=(err:unknown,id:Slot,phase:Failure['phase'])=>{
    const f=failure(err,id,s.tick,phase)
    failures.push(f)
    if(f.event){
      if(phase==='load')usage[id].load=f.event.interrupts
      else {
        usage[id].peak=Math.max(usage[id].peak,f.event.interrupts)
        usage[id].total=f.event.totalInterrupts
      }
    }
  }
  try{
    for(const id of sides){
      try{
        pilots[id]=await seat(id)
        usage[id].load=pilots[id].usage?.().load??0
      }catch(e){charge(e,id,'load')}
    }
    obs.frame?.(s)
    let actions:Control=[{},{}]
    while(s.winner===null){
      if(s.tick%(HZ*5)===0)obs.progress?.(s.tick)
      if(s.tick%BRAIN===0&&!failures.length){
        // Neither input is applied until both decisions at the same tick
        // have been checked, including a simultaneous failure.
        actions=[{},{}]
        for(const id of sides){
          const pilot=pilots[id],v=sense(s,id)
          usage[id].calls++
          try{actions[id]=pilot.tick(v)}
          catch(e){charge(e,id,'tick')}
          const used=pilot.usage?.()
          if(used){
            usage[id].peak=Math.max(usage[id].peak,used.tick)
            usage[id].total=used.total
          }
        }
        if(!failures.length)obs.action?.(s.tick,actions)
      }
      if(failures.length){
        forfeit(s,failures.some(f=>f.seat===0),failures.some(f=>f.seat===1))
        obs.frame?.(s)
        break
      }
      const hp=s.p[0].life+s.p[1].life
      step(s,actions)
      if(s.collision)contact=true
      if(s.p[0].life+s.p[1].life<hp)lastDamage=s.tick
      obs.frame?.(s)
    }
    return {score:result(s),failures,usage,contact,lastDamage}
  }finally{for(const pilot of pilots)pilot?.dispose()}
}
export type Decision=Awaited<ReturnType<typeof officiate>>
export function programSeat(source:string,draw:string,i:Slot){
  return compile(source,{competition:budget,randomSeed:word(draw,i+2)})
}
export function runContest(entries:Pair<Entry>,map:Arena,draw:string,obs?:Observer){
  const fixture={map,draw,players:[entries[0].card,entries[1].card] as Pair<Card>}
  return officiate(fixture,i=>programSeat(entries[i].source,draw,i),obs)
}
