import type {Raid, RaidConfig, RaidInput, Tape, RaidEvent} from './types.ts'
import {createRaid,stepRaid} from './sim.ts'
import {jetIds} from '../fleet.ts'
import {isPrimary,isSpecial,parsePack} from '../payload.ts'

// Store the actual controls, including the AI's decisions. A film contains no executable program.
function stamp(s:Raid,prev=17){
  let n=prev
  for(const p of s.p)for(const v of [p.x,p.y,p.z,p.life,p.shots,p.rockets,p.hits]){
    n=Math.imul(31,n)+Math.round(v*100)|0
  }
  if(s.config.rules==='R2'||s.config.rules==='R3'||s.config.rules==='R4'||s.config.rules==='R5'||s.config.rules==='R6'){
    const a=s.p[0],m=a.modules
    if(a.duel){
      const b=a.powerUnit,r=a.arsenal
      for(const v of [a.tactics?.mode,a.tactics?.since,b?.ready,b?.lance,b?.salvo,b?.sun,r?.age,r?.target,r?.fired])
        n=Math.imul(n,31)+(v??0)|0
      if(a.relic){
        if((s.config.rules==='R5'||s.config.rules==='R6')&&a.run)n=Math.imul(n,31)+a.run.since+a.run.target*7+a.run.leg.charCodeAt(0)|0
        n=Math.imul(n,31)+Math.round((a.sweep??0)*10000)+(b?.fence??0)|0
        for(const q of s.projectiles)if(q.special==='fence')n=Math.imul(n,31)+(q.pop??0)+q.id|0
      }
      if(r)for(const v of r.end)n=Math.imul(n,31)+Math.round(v*100)|0
    }
    for(const value of [s.phase?.index,a.frostWindup,a.talonBurst,m?.control.damage,m?.radar.damage,m?.vector.damage]){
      n=Math.imul(n,31)+Math.round((value??0)*100)|0
    }
    if(s.radio?.cue&&s.radio.since===s.tick)for(const ch of s.radio.cue)n=Math.imul(n,31)+ch.charCodeAt(0)|0
    for(const e of s.events){
      n=Math.imul(n,31)+e.actor*7+e.target+(e.value??0)*4|0
      for(const ch of e.type+(e.weapon??''))n=Math.imul(n,31)+ch.charCodeAt(0)|0
    }
  }
  return (Math.imul(n,31)+s.tick)|0
}
export class Recorder{
  private last:string[]=[]
  private inputs:Tape['inputs']=[]
  private hash=17
  readonly config:RaidConfig
  constructor(c:RaidConfig){this.config=structuredClone(c)}
  append(s:Raid){
    for(let i=0;i<s.p.length;i++){
      const cmd=s.actions[i]??{}
      const text=JSON.stringify(cmd)
      if(this.last[i]===text)continue
      this.last[i]=text
      this.inputs.push([s.tick,i,JSON.parse(text)])
    }
    this.hash=stamp(s,this.hash)
  }
  finish(s:Raid):Tape{
    return {format:this.config.rules==='R6'?'AA-R6':this.config.rules==='R5'?'AA-R5':this.config.rules==='R4'?'AA-R4':this.config.rules==='R3'?'AA-R3':this.config.rules==='R2'?'AA-R2':'AA-R1',config:this.config,inputs:this.inputs,ticks:s.tick,signature:String(this.hash)}
  }
}
function requireValid(ok:unknown):asserts ok{
  if(!ok)throw Error('文件格式不符合 R1 / R2 / R3 / R4 / R5 / R6 录像规范')
}
const num=(v:number,min:number,max:number)=>Number.isInteger(v)&&v>=min&&v<=max
const numbers='right up thrust lever savedLever roll cursorX cursorY cursorLimit bankKey rudder legEnd legSide lastTurn swapUntil restUntil vector'.split(' ')
const flags='boost fire manual level missile flare reload lowAssist gunAssist skyTarget zoom bodyAxes flaps pod mouseAssist'.split(' ')
export function validate(t:Tape){
  requireValid(t?.format==='AA-R1'&&(!t.config?.rules||t.config.rules==='R1')||t?.format==='AA-R2'&&t.config?.rules==='R2'||t?.format==='AA-R3'&&t.config?.rules==='R3'||t?.format==='AA-R4'&&t.config?.rules==='R4'||t?.format==='AA-R5'&&t.config?.rules==='R5'||t?.format==='AA-R6'&&t.config?.rules==='R6')
  const c=t.config
  requireValid(c&&num(c.seed,1,2147483647)&&num(c.limit,60,10800)&&num(t.ticks,1,c.limit))
  requireValid(['spar','ace','elite'].includes(c.boss)&&Array.isArray(c.team)&&num(c.team.length,1,3))
  for(const k of c.team)requireValid(k&&jetIds.includes(k.jet)&&isPrimary(k.gun)&&isSpecial(k.missile)&&k.pack&&parsePack(k.pack))
  requireValid(Array.isArray(t.inputs)&&t.inputs.length<=(c.team.length+1)*t.ticks&&typeof t.signature==='string')
  let last=0
  for(const row of t.inputs){
    requireValid(Array.isArray(row)&&row.length===3)
    const [at,i,input]=row
    requireValid(num(at,Math.max(1,last),t.ticks)&&num(i,0,c.team.length)&&input&&typeof input==='object'&&!Array.isArray(input))
    last=at
    for(const [key,v] of Object.entries(input)){
      if(numbers.includes(key))requireValid(typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<1e6||v===null&&key==='savedLever')
      else if(flags.includes(key))requireValid(typeof v==='boolean')
      else if(key==='track')requireValid(v&&typeof v==='object'&&['time','vx','vy','vz','until'].every(k=>Number.isFinite((v as Record<string,number>)[k])))
      else if(key==='order')requireValid(['cover','attack','split'].includes(String(v))&&typeof v==='string')
      else if(key==='leg')requireValid(['open','reverse','settle','pass','search','split','space'].includes(String(v))&&typeof v==='string')
      else if(key==='select')requireValid(typeof v==='string'&&isSpecial(v as any))
      else requireValid(false)
    }
  }
}
type Key={state:Raid,at:number,held:RaidInput[]}
export class Projection{
  state:Raid
  private keys:Key[]=[]
  private at=0
  private held:RaidInput[]
  private hash=17
  events:RaidEvent[]=[]
  constructor(readonly tape:Tape){
    validate(tape)
    this.state=createRaid(tape.config)
    this.held=this.state.p.map(()=>({}))
    this.save()
  }
  private save(){this.keys.push({state:structuredClone(this.state),at:this.at,held:this.held.slice()})}
  next(){
    const s=this.state
    if(s.tick>=this.tape.ticks||s.winner)return false
    const list=this.tape.inputs
    while(this.at<list.length&&list[this.at][0]===s.tick+1){
      const [,i,cmd]=list[this.at++];this.held[i]=cmd
    }
    stepRaid(s,this.held)
    return true
  }
  index(n=10800){
    const s=this.state
    while(n-->0&&this.next()){
      this.hash=stamp(s,this.hash)
      for(const e of s.events)this.events.push({...e})
      if(s.tick%180===0)this.save()
    }
    if(s.tick<this.tape.ticks&&!s.winner)return false
    if(s.tick!==this.tape.ticks||String(this.hash)!==this.tape.signature)throw Error('模拟结果与原局不符，请使用录制时的版本')
    return true
  }
  seek(tick:number,emit?:(s:Raid)=>void){
    const dest=Math.max(0,Math.min(Math.round(tick),this.tape.ticks))
    const start=Math.max(0,dest-(emit?200:0))
    const k=this.keys[Math.floor(start/180)]
    this.state=structuredClone(k.state);this.held=k.held.slice();this.at=k.at
    while(this.state.tick<dest&&this.next())if(this.state.tick>start)emit?.(this.state)
    return this.state
  }
}
