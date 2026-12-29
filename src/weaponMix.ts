// Read only the frames that were actually presented. A cue is an audio
// instruction, never a new gameplay event or an extra hit.
import type {Match,Plane,Slot} from './core.ts'
import {impactEvents,type Effect} from './impactAudio.ts'
import {guns,type Gun} from './catalog.ts'
import {rampLength} from './armament.ts'
import {isSpecial} from './payload.ts'
import {runs} from './e6/weapons.ts'
import {beamOf,continuous} from './beam.ts'
import type {Round} from './e6/guidance.ts'

export type Cue={kind:Effect,take:number,pan:number,rate:number,level:number,delay:number}
function cue(kind:Effect,take:number,pan:number,rate:number,level:number,delay=0):Cue{
  return {kind,take,pan,rate,level,delay}
}

export function gunCues(kind:Gun,power:number,hit:ReturnType<typeof impactEvents>[number],inside:boolean){
  const {take,pan,rate,level,delay}=hit
  if(kind==='pod'){
    // The wings play together, with different takes and a small air-path
    // offset. Retain a strong centre if both channels collapse to mono.
    const side=pan>0?1:-1,width=inside?.42:.68
    return [cue(kind,take,width*side,rate*.91,level*.93,delay),
      cue(kind,(take+3)%6,-width*side,rate*1.045,level*.87,delay+.0064)]
  }
  if(kind==='heavy'){
    return [cue(kind,take,pan,rate*.92,level*1.16,delay),
      cue('bloom',take%4,0,rate*.97,inside?1.06:.99,delay+.018),
      cue('eject',(take+1)%4,.21,rate*.73,.56,delay+.118)]
  }
  if(kind==='laser'){
    const focus=Math.max(0,Math.min(2,power-1))
    return [cue(kind,take,pan,rate*(1-.066*focus),level*(1.17+.075*focus),delay)]
  }
  if(kind==='stream')return [cue(kind,take,pan,rate,.72*level,delay)]
  return [cue(kind,take,pan,rate,level*1.08,delay)]
}

export function departureCues(a:Pick<Plane,'departureLane'|'missile'>,take:number,inside:boolean){
  const side=a.departureLane===undefined?0:(a.departureLane%2?1:-1)*(inside?.32:.62)
  const pair=a.missile==='twin',weight=a.missile==='comet',quick=a.missile==='swift'
  const distant=a.missile==='horizon',proximity=a.missile==='nova'
  const rate=weight?.74:pair?1.09:quick?1.23:distant?.89:proximity?.94:1
  const cues=[
    cue('eject',take,side,rate,weight?1.22:1.04),
    cue('release',(take+2)%4,side*.71,rate,pair?.93:weight?1.12:1,.017),
    cue(distant?'rush':'plume',(take+1)%4,side*.39,rate*(quick?1.12:proximity?.87:1),
      pair?.79:weight?1.09:distant?1.17:.92,.061)
  ]
  if(weight||distant) cues.push(cue('bloom',take,0,weight?.86:1.13,weight?.79:.72,.076))
  return cues
}

// A departure makes a mechanical sound. The motor starts later, if the
// round is still present. The selected weapon can change between the two.
export function launchCues(s:Match,id:Slot,lastTick:number,inside:boolean,history?:Match[]){
  const cues:Cue[]=[]
  if(lastTick<0||s.tick<=lastTick||s.tick-lastTick>=25)return cues
  for(let tick=lastTick+1;tick<=s.tick;tick++){
    const frame=tick===s.tick?s:history?.[tick]
    if(!frame||frame.tick!==tick)continue
    for(const p of frame.projectiles as Round[]){
      if(p.kind!=='chaser'||p.owner!==id||!p.card||!isSpecial(p.card))continue
      const split=p.born===tick,lit=p.engineOn&&tick-p.born===runs[p.card].ignition
      if(!split&&!lit)continue
      const card={missile:p.card,departureLane:p.lane}
      const list=departureCues(card,(p.lane+p.born)%4,inside)
      for(const cue of list){
        const motor=cue.kind==='rush'||cue.kind==='plume'||cue.kind==='bloom'
        if(motor?!lit:!split)continue
        if(motor)cue.delay=cue.kind==='bloom'?.015:0
        if(p.card==='twin'){
          cue.level*=.68
          if(p.beat===2)cue.delay+=.005
        }
        cues.push(cue)
      }
    }
  }
  return cues
}

// Use two counters even without history. A wing-only discharge must not
// start the rotor, nor change the sound of a simultaneous cannon shot.
export function shotGroup(s:Match,id:Slot,prevTick:number,prevShots:number,inside:boolean,history?:Match[],prevPod=history?.[prevTick]?.p[id].podShots??0){
  const a=s.p[id],elapsed=s.tick-prevTick
  if(prevTick<0||elapsed<=0||elapsed>=25||a.shots<=prevShots||a.respawned)return []
  const cues:Cue[]=[]
  const collect=(frame:Match,previous:number,oldPod:number,delta:number,offset:number)=>{
    const p=frame.p[id],kind=p.gun
    const pod=p.podShots??0
    if(!continuous(p)){
      const power=kind==='laser'?
        frame.projectiles.find(o=>o.owner===id&&o.kind==='bolt'&&o.gun!=='pod'&&o.born===frame.tick)?.power??guns[kind].damage:0
      for(const hit of impactEvents(kind,previous-oldPod,p.shots-pod,delta)){
        hit.delay+=offset
        cues.push(...gunCues(kind,power,hit,inside))
      }
    }
    for(const hit of impactEvents('pod',oldPod,pod,delta)){
      hit.delay+=offset
      hit.level*=.78
      cues.push(...gunCues('pod',0,hit,inside))
    }
  }
  if(!history||elapsed===1||!history[prevTick])collect(s,prevShots,prevPod,elapsed,0)
  else{
    // Don't replay a whole backlog after a slow frame.
    const fired:Match[]=[]
    for(let i=s.tick;i>prevTick&&fired.length<3;i--){
      const frame=i===s.tick?s:history[i],before=history[i-1]
      if(!frame||!before||frame.tick!==i||before.tick!==i-1)break
      const a=frame.p[id],b=before.p[id]
      if(continuous(a)?(a.podShots??0)>(b.podShots??0):a.shots>b.shots)fired.push(frame)
    }
    for(const [j,frame] of fired.reverse().entries()){
      const p=history[frame.tick-1].p[id]
      collect(frame,p.shots,p.podShots??0,1,j*.014)
    }
  }
  return cues
}

// A single uninterrupted noise bed follows the actual beam, never trigger
// input or a shot counter. Release the gain if rendering is interrupted.
export class BeamSound{
  private voice?:{source:AudioBufferSourceNode,level:GainNode}
  stop(t:number){
    const v=this.voice
    if(!v)return
    this.voice=undefined
    v.level.gain.cancelScheduledValues(t)
    v.level.gain.setTargetAtTime(0,t,.006)
    v.source.stop(t+.036)
  }
  update(c:AudioContext,bus:AudioNode,buffer:()=>AudioBuffer,s:Match,id:Slot,inside:boolean){
    const t=c.currentTime,a=s.p[id],outgoing=beamOf(a)
    const incoming=!s.free&&beamOf(s.p[1-id])?.hit
    if((!outgoing&&!incoming)||a.life<=0||a.respawned||s.winner!==null){this.stop(t);return}
    if(!this.voice){
      const source=c.createBufferSource(),level=c.createGain()
      source.buffer=buffer();source.loop=true
      level.gain.value=0;source.connect(level).connect(bus)
      source.onended=()=>{source.disconnect();level.disconnect()}
      source.start(t)
      this.voice={source,level}
    }
    const {source,level}=this.voice
    source.playbackRate.setTargetAtTime((outgoing?.hit?1.03:incoming?.79:.91)+.05*a.heat/100,t,.045)
    const gain=(outgoing?.hit ? .95 : outgoing ? .68 : .58)*(inside?1.12:1)
    level.gain.cancelScheduledValues(t)
    level.gain.setTargetAtTime(gain,t,.013)
    level.gain.setTargetAtTime(0,t+.19,.035)
  }
}

type Rotor={source:AudioBufferSourceNode,level:GainNode,last:number,spin:number}
// One continuous voice follows real, confirmed bursts. Do not restart it on
// each animation frame. A safety fade also covers a throttled background tab.
export class RotarySound{
  private voice?:Rotor
  private coasting?:Rotor
  stop(t:number,coast=false){
    // A mute or a camera cut can happen during a stop tail.
    const old=this.coasting
    if(old){
      this.coasting=undefined
      old.level.gain.cancelScheduledValues(t)
      old.level.gain.setTargetAtTime(0,t,.003)
      old.source.stop(t+.016)
    }
    const v=this.voice
    if(!v)return
    this.voice=undefined
    if(coast)this.coasting=v
    const f=v.level.gain
    f.cancelScheduledValues(t)
    f.setTargetAtTime(0,t,coast?.028:.003)
    if(coast)v.source.playbackRate.setTargetAtTime(.53,t,.074)
    v.source.stop(t+(coast?.174:.016))
  }
  update(c:AudioContext,bus:AudioNode,buffer:()=>AudioBuffer,a:Plane,tick:number,fired:boolean,inside:boolean){
    const t=c.currentTime
    const active=a.gun==='stream'&&!a.overheat&&!a.reload&&a.life>0&&!a.respawned
    const spin=Math.min(1,(a.spinUp??rampLength)/rampLength)
    const v=this.voice
    const released=v&&!fired&&(tick-v.last>5||spin<v.spin-.001)
    if(!active||released){
      if(!v)return 0
      this.stop(t,true)
      return v.spin
    }
    if(!fired)return 0
    if(!v){
      const source=c.createBufferSource(),level=c.createGain()
      source.buffer=buffer();source.loop=true;source.playbackRate.value=.74+.26*spin
      level.gain.value=0;source.connect(level).connect(bus)
      source.onended=()=>{
        if(this.coasting?.source===source)this.coasting=undefined
        source.disconnect();level.disconnect()
      }
      source.start(t)
      this.voice={source,level,last:tick,spin}
    }
    const r=this.voice!
    r.last=tick;r.spin=spin
    r.source.playbackRate.setTargetAtTime(.74+.26*spin,t,.035)
    const f=r.level.gain
    f.cancelScheduledValues(t)
    f.setTargetAtTime((.33+.43*spin)*(inside?1.09:1),t,.013)
    f.setTargetAtTime(0,t+.14,.036)
    return 0
  }
}
