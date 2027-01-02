import {arenaIds} from '../catalog.ts'
import {battleLimit,battleMap,since} from './rules.ts'
import type {Raid, RaidConfig, RaidInput, Tape, RaidEvent} from './types.ts'
import {createRaid,stepRaid} from './sim.ts'
import {jetIds} from '../fleet.ts'
import {isPrimary,isSpecial,parsePack} from '../payload.ts'
import {sanitizeRadio} from './coop.ts'

// Browser and offline math can differ by a fraction of a millimetre late
// in a long turn. Keep the original centimetre comparison, carrying just
// the rounding direction near half-centimetre boundaries. These bits are
// never applied to the aircraft, aiming, impacts, scores or event stream.
// 16 address slots per tick: 4 aircraft * XYZ and the weapon endpoint.
export function positionStamp(metres:number,key:number,write?:number[],read?:Map<number,number>){
  const cm=metres*100,base=Math.floor(cm),gap=Math.abs(cm-base-.5)
  const rounded=Math.round(cm)
  if(write&&gap<=.025)write.push(key*2+rounded-base)
  if(read&&gap<=.05){
    const side=read.get(key)
    if(side!==undefined)return base+side
  }
  return rounded
}
// Store the actual controls, including the AI's decisions. A film contains no executable program.
function stamp(s:Raid,prev=17,write?:number[],read?:Map<number,number>){
  let n=prev
  if(s.requests){
    if(s.tick===1)n=Math.imul(n,31)+14|0
    for(const e of s.events)if(e.type==='command'||e.type==='request')
      n=Math.imul(n,31)+e.tick*256+e.actor*32+e.target*4+(e.type==='command'?0:e.detail==='focus'?1:2)|0
  }
  if(s.tick===1&&since(s.config.rules,13)){
    n=Math.imul(31,n)+arenaIds.indexOf(s.p[0].map)
    n=Math.imul(31,n)+s.config.limit|0
  }
  let point=s.tick*(s.network?32:16)
  for(const p of s.p){
    for(const v of [p.x,p.y,p.z])n=Math.imul(31,n)+positionStamp(v,point++,write,read)|0
    for(const v of [p.life,p.shots,p.rockets,p.hits])n=Math.imul(31,n)+Math.round(v*100)|0
  }
  if(since(s.config.rules,2)){
    const a=s.p[0],m=a.modules
    if(a.duel){
      const b=a.powerUnit,r=a.arsenal
      for(const v of [a.tactics?.mode,a.tactics?.since,b?.ready,b?.lance,b?.salvo,b?.sun,r?.age,r?.target,r?.fired])
        n=Math.imul(n,31)+(v??0)|0
      if(a.relic){
        if(a.drive)for(const v of [a.drive.ready,a.drive.exit,a.drive.committed,a.talon?.id,a.talon?.since,a.nextTalon])
          n=Math.imul(n,31)+(v??0)|0
        if(since(s.config.rules,8))for(const v of [a.shoulder?.rounds,a.shoulder?.ready,a.shoulder?.locking?.target,a.shoulder?.locking?.release])n=Math.imul(n,31)+(v??0)|0
        if(since(s.config.rules,7))n=Math.imul(n,31)+(a.vent??0)|0
        if(since(s.config.rules,5)&&a.run)n=Math.imul(n,31)+a.run.since+a.run.target*7+a.run.leg.charCodeAt(0)|0
        n=Math.imul(n,31)+Math.round((a.sweep??0)*10000)+(b?.fence??0)|0
        for(const q of s.projectiles)if(q.special==='fence')n=Math.imul(n,31)+(q.pop??0)+q.id|0
      }
      if(r)for(let i=0;i<3;i++)n=Math.imul(n,31)+positionStamp(r.end[i],s.tick*16+12+i,write,read)|0
    }
    for(const value of [s.phase?.index,a.frostWindup,a.talonBurst,m?.control.damage,m?.radar.damage,m?.vector.damage]){
      n=Math.imul(n,31)+Math.round((value??0)*100)|0
    }
    if(since(s.config.rules,10)){
      n=Math.imul(n,31)+(a.moduleStun??0)|0
      n=Math.imul(n,31)+Math.round((a.arsenal?.suppress??0)*100)|0
      if(a.flareDir)for(const d of a.flareDir)n=Math.imul(n,31)+Math.round(d*1000)|0
      if(s.comms){
        for(let i=s.network?0:1;i<s.comms.length;i++){
          const c=s.comms[i]
          if(c&&c.tick===s.tick){
            for(const ch of c.intent+(c.focus??'')+(c.tag??''))n=Math.imul(n,31)+ch.charCodeAt(0)|0
          }
        }
      }
    }
    if(s.network){
      for(const i of s.target)n=Math.imul(n,31)+i|0
      for(const msg of s.comms??[])if(msg?.data)for(const v of msg.data)n=Math.imul(n,31)+Math.round(v*1000)|0
    }
    if(s.radio?.cue&&s.radio.since===s.tick)for(const ch of s.radio.cue)n=Math.imul(n,31)+ch.charCodeAt(0)|0
    for(const e of s.events){
      n=Math.imul(n,31)+e.actor*7+e.target+(e.value??0)*4|0
      for(const ch of e.type+(e.weapon??''))n=Math.imul(n,31)+ch.charCodeAt(0)|0
    }
  }
  return (Math.imul(n,31)+s.tick)|0
}
// Browser only. The most distant ending starts 242 ticks before the end,
// and seeking reconstructs 200 preceding ticks of visuals. Bound the dense
// window to 8 seconds. Retain one key per 3 seconds for the rest of the tape.
const tailSize=480,interval=180,preroll=200
class LocalFrames{
  readonly keys:Key[]=[]
  readonly tail:Key[]=[]
  readonly events:RaidEvent[]=[]
  final?:Tape
  private next=0
  constructor(private denseFrom:number){}
  append(s:Raid,at:number){
    if(s.tick!==this.next++)throw Error('回放时间不连续')
    for(const e of s.events)this.events.push({...e})
    if(s.tick%interval&&s.tick<this.denseFrom)return
    const state=structuredClone(s),k={state,at,held:state.actions}
    if(s.tick%interval===0)this.keys.push(k)
    this.tail[s.tick%tailSize]=k
  }
  frame(tick:number){
    const key=this.tail[tick%tailSize]
    return key?.state.tick===tick?key:undefined
  }
}
export class Recorder{
  // Preserve the event prefix on takeover and third-act practice as well.
  readonly highlights:RaidEvent[]=[]
  private last:string[]=[]
  private rounding:number[]=[]
  private inputs:Tape['inputs']=[]
  private hash=17
  readonly config:RaidConfig
  private frames?:LocalFrames
  constructor(c:RaidConfig,initial?:Raid,prefix=0){
    this.config=structuredClone(c)
    if(initial){
      this.frames=new LocalFrames(Math.max(0,prefix-tailSize+1))
      this.frames.append(initial,0)
    }
  }
  release(){this.frames=undefined}
  // Only this recorder's own completed in-memory tape is eligible.
  // Files and saved copies always follow the regular validation path.
  playback(t:Tape){
    const frames=this.frames
    if(frames?.final===t&&frames.frame(t.ticks)?.state.winner)return new Projection(t,frames)
  }
  append(s:Raid){
    for(const e of s.events)if(e.type==='flank'||e.type==='module'||e.type==='warning'||e.weapon==='interrupt'||e.type==='kill'||e.type==='crash')this.highlights.push({...e})
    for(let i=0;i<s.p.length;i++){
      const cmd=s.actions[i]??{}
      const text=JSON.stringify(cmd)
      if(this.last[i]===text)continue
      this.last[i]=text
      this.inputs.push([s.tick,i,JSON.parse(text)])
    }
    this.hash=stamp(s,this.hash,since(s.config.rules,7)?this.rounding:undefined)
    this.frames?.append(s,this.inputs.length)
  }
  finish(s:Raid):Tape{
    const tape:Tape={format:this.config.rules==='R15C'?'AA-R15C':this.config.rules==='R15B'?'AA-R15B':this.config.rules==='R15'?'AA-R15':this.config.rules==='R14'?'AA-R14':this.config.rules==='R13'?'AA-R13':this.config.rules==='R12'?'AA-R12':this.config.rules==='R11'?'AA-R11':this.config.rules==='R10'?'AA-R10':this.config.rules==='R9'?'AA-R9':this.config.rules==='R8'?'AA-R8':this.config.rules==='R7'?'AA-R7':this.config.rules==='R6'?'AA-R6':this.config.rules==='R5'?'AA-R5':this.config.rules==='R4'?'AA-R4':this.config.rules==='R3'?'AA-R3':this.config.rules==='R2'?'AA-R2':'AA-R1',config:this.config,inputs:this.inputs,ticks:s.tick,signature:String(this.hash),
      ...(since(this.config.rules,7)?{rounding:this.rounding.slice()}: {})}
    if(this.frames&&s.winner&&!this.frames.final)this.frames.final=tape
    return tape
  }
}
function requireValid(ok:unknown):asserts ok{
  if(!ok)throw Error('文件格式不符合 R1 至 R15C 录像规范')
}
const num=(v:number,min:number,max:number)=>Number.isInteger(v)&&v>=min&&v<=max
const numbers='right up thrust lever savedLever roll cursorX cursorY cursorLimit bankKey rudder legEnd legSide lastTurn swapUntil restUntil vector'.split(' ')
const flags='boost fire manual level missile flare reload lowAssist gunAssist skyTarget zoom bodyAxes flaps pod mouseAssist'.split(' ')
export function validate(t:Tape){
  requireValid(t?.format==='AA-R1'&&(!t.config?.rules||t.config.rules==='R1')||t?.format==='AA-R2'&&t.config?.rules==='R2'||t?.format==='AA-R3'&&t.config?.rules==='R3'||t?.format==='AA-R4'&&t.config?.rules==='R4'||t?.format==='AA-R5'&&t.config?.rules==='R5'||t?.format==='AA-R6'&&t.config?.rules==='R6'||t?.format==='AA-R7'&&t.config?.rules==='R7'||t?.format==='AA-R8'&&t.config?.rules==='R8'||t?.format==='AA-R9'&&t.config?.rules==='R9'||t?.format==='AA-R10'&&t.config?.rules==='R10'||t?.format==='AA-R11'&&t.config?.rules==='R11'||t?.format==='AA-R12'&&t.config?.rules==='R12'||t?.format==='AA-R13'&&t.config?.rules==='R13'||t?.format==='AA-R14'&&t.config?.rules==='R14'||t?.format==='AA-R15'&&t.config?.rules==='R15'||t?.format==='AA-R15B'&&t.config?.rules==='R15B'||t?.format==='AA-R15C'&&t.config?.rules==='R15C')
  const c=t.config
  requireValid(c&&num(c.seed,1,2147483647)&&num(c.limit,60,since(c.rules,13)&&c.rivals?battleLimit:since(c.rules,8)?14400:10800)&&num(t.ticks,1,c.limit))
  requireValid(['spar','ace','elite'].includes(c.boss)&&Array.isArray(c.team)&&num(c.team.length,1,3))
  if(c.rivals!==undefined)requireValid(since(c.rules,11)&&c.boss==='spar'&&Array.isArray(c.rivals)&&num(c.rivals.length,1,3))
  if(since(c.rules,13))battleMap(c)
  if(c.redRoster!==undefined)requireValid(c.rivals&&Array.isArray(c.redRoster)&&c.redRoster.length===c.rivals.length&&
    c.redRoster.every(a=>a&&typeof a.name==='string'&&num(a.name.trim().length,1,24)))
  const count=c.team.length+(c.rivals?.length??1),stride=c.rivals?32:16
  if(c.paints!==undefined)requireValid(since(c.rules,9)&&Array.isArray(c.paints)&&c.paints.length===c.team.length&&
    c.paints.every(id=>num(id,0,0xffffffff+256)))
  if(c.roster!==undefined)requireValid(since(c.rules,10)&&Array.isArray(c.roster)&&c.roster.length<=c.team.length&&
    c.roster.every(item=>item&&typeof item==='object'&&typeof item.name==='string'&&item.name.trim().length>=1&&item.name.trim().length<=24&&
      (item.role===undefined||typeof item.role==='string'&&item.role.length<=16)))
  for(const k of [...c.team,...(c.rivals??[])])requireValid(k&&jetIds.includes(k.jet)&&isPrimary(k.gun)&&isSpecial(k.missile)&&k.pack&&parsePack(k.pack))
  requireValid(Array.isArray(t.inputs)&&t.inputs.length<=count*t.ticks&&typeof t.signature==='string')
  if(t.rounding!==undefined){
    requireValid(since(c.rules,7)&&Array.isArray(t.rounding)&&t.rounding.length<=(stride-1)*t.ticks)
    let prior=stride-1
    for(const v of t.rounding){
      requireValid(num(v,stride*2,(t.ticks+1)*stride*2-1)&&(v>>1)>prior)
      prior=v>>1
      const slot=prior%stride
      requireValid(slot<count*3||!c.rivals&&slot>=12&&slot<=14)
    }
  }
  let last=0
  for(const row of t.inputs){
    requireValid(Array.isArray(row)&&row.length===3)
    const [at,i,input]=row
    requireValid(num(at,Math.max(1,last),t.ticks)&&num(i,0,count-1)&&input&&typeof input==='object'&&!Array.isArray(input))
    last=at
    for(const [key,v] of Object.entries(input)){
      if(numbers.includes(key))requireValid(typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<1e6||v===null&&key==='savedLever')
      else if(flags.includes(key))requireValid(typeof v==='boolean')
      else if(key==='track')requireValid(v&&typeof v==='object'&&['time','vx','vy','vz','until'].every(k=>Number.isFinite((v as Record<string,number>)[k])))
      else if(key==='targetId')requireValid(c.rivals&&[0,4,5].includes(v as number))
      else if(key==='request')requireValid(since(c.rules,14)&&(v==='help'||v==='focus'))
      else if(key==='order')requireValid(['cover','attack','split'].includes(String(v))&&typeof v==='string')
      else if(key==='radio'){
        requireValid(since(c.rules,10))
        try{sanitizeRadio(v,since(c.rules,11))}catch{requireValid(false)}
      }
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
  private rounding?:Map<number,number>
  events:RaidEvent[]=[]
  private window?:LocalFrames
  // Only the on-screen replay desk asks for this short, read-only strip.
  // Live recordings already retain it. Imports collect it as they validate.
  private finishStrip?:Raid[]
  prepareFinish(){
    if(this.window||!this.tape.config.rivals||this.state.tick)return
    this.finishStrip=[]
    if(this.tape.ticks<=217)this.finishStrip.push(structuredClone(this.state))
  }
  finishFrames(){
    const stop=this.tape.ticks,first=Math.max(0,stop-217)
    if(this.window){
      const frames:Raid[]=[]
      for(let tick=first;tick<=stop;tick++){
        const f=this.window.frame(tick)
        if(!f)return
        frames.push(f.state)
      }
      return frames
    }
    if(this.finishStrip?.length===stop-first+1)return this.finishStrip
  }
  constructor(readonly tape:Tape,live?:LocalFrames){
    if(live?.final===tape){
      const last=live.frame(tape.ticks)!
      this.window=live;this.keys=live.keys;this.events=live.events.map(e=>({...e}))
      this.state=structuredClone(last.state);this.held=this.state.actions.slice();this.at=last.at
      return
    }
    validate(tape)
    if(tape.rounding)this.rounding=new Map(tape.rounding.map(v=>[v>>1,v&1]))
    this.state=createRaid(tape.config)
    this.held=this.state.p.map(()=>({}))
    this.save()
  }
  private save(){this.keys.push({state:structuredClone(this.state),at:this.at,held:structuredClone(this.held)})}
  next(){
    const s=this.state
    if(s.tick>=this.tape.ticks||s.winner)return false
    const list=this.tape.inputs
    while(this.at<list.length&&list[this.at][0]===s.tick+1){
      const [,i,cmd]=list[this.at++];this.held[i]=cmd.radio||'track' in cmd?structuredClone(cmd):cmd
    }
    stepRaid(s,this.held)
    return true
  }
  index(n=this.tape.ticks){
    if(this.window)return true
    const s=this.state
    while(n-->0&&this.next()){
      this.hash=stamp(s,this.hash,undefined,this.rounding)
      if(this.finishStrip&&s.tick>=this.tape.ticks-217)this.finishStrip.push(structuredClone(s))
      for(const e of s.events)this.events.push({...e})
      if(s.tick%interval===0)this.save()
    }
    if(s.tick<this.tape.ticks&&!s.winner)return false
    if(s.tick!==this.tape.ticks||String(this.hash)!==this.tape.signature)throw Error('模拟结果与原局不符，请使用录制时的版本')
    return true
  }
  seek(tick:number,emit?:(s:Raid)=>void){
    const dest=Math.max(0,Math.min(Math.round(tick),this.tape.ticks))
    const start=Math.max(0,dest-(emit?preroll:0))
    const recent=this.window?.frame(dest)
    if(recent&&this.window&&(!emit||this.window.frame(start))){
      // Effect consumers only read their input. The live frame from which
      // playback resumes is always private, including its held commands.
      this.state=structuredClone(recent.state);this.at=recent.at;this.held=this.state.actions.slice()
      if(emit)for(let i=start+1;i<=dest;i++)emit(this.window.frame(i)!.state)
      return this.state
    }
    const k=this.keys[Math.floor(start/interval)]
    this.state=structuredClone(k.state);this.held=structuredClone(k.held);this.at=k.at
    while(this.state.tick<dest&&this.next())if(this.state.tick>start)emit?.(this.state)
    return this.state
  }
}
