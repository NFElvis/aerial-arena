import type {Raid,RaidRound} from './types.ts'
import type {Emitter} from '../e6/laser.ts'
import {effectRate} from '../audioDsp.ts'
import {localPan,type EarFrame} from './passAudio.ts'
import {shoulderMotorDelay} from './duelistGuidance.ts'
import {effects,pressureBed,profile,type Texture,type Weapon} from './pressureBed.ts'

declare const R8_FX:Partial<Record<Weapon,string>>
const files=typeof R8_FX==='undefined'?{}:R8_FX
type Point={x:number,y:number,z:number}
type Cue={key:Texture,distance:number,pan:number,weight:number,delay:number,
  length?:number,rate?:number,source:number,target:number}
type Clip={buffer:AudioBuffer,start:number,gain:number}
type Voice={source:AudioBufferSourceNode,env:GainNode}
export type AudioEvent=Cue&{tick:number,seat:number,sample:boolean}

const power:Record<Texture,number>={
  rail:1.44,charge:1.24,crack:1.32,fence:1.10,salvo:.92,frost:.94,cobra:.94,
  cannon:.56,rapid:.42,railDoor:.47,salvoTube:.59,strike:.68,flyby:.58
}
const at=(a:Point,b:Point)=>Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)
const attenuate=(d:number)=>.29+.71/(1+(d/1080)**1.32)
const travel=(d:number)=>Math.min(.43,d/2570)

// Pick the loudest active emitter or point of contact. Sustained laser
// sound follows the beam's actual lifetime, never a pulse every frame.
export function beamLevel(s:Raid,id:number,ear?:EarFrame){
  const listener=s.p[id]
  let gain=0,pan=0
  for(const p of s.p){
    if(p.gun!=='laser'||!p.life||!p.flash)continue
    const end=(p as Emitter).laserBeam
    const hit=end?.hit&&at(listener,end)<at(listener,p)
    const spot=hit?end:p,d=at(listener,spot)
    const level=(hit?1.48:1.04)*attenuate(d)
    if(level>gain){
      gain=level
      pan=localPan(listener,spot.x-listener.x,spot.y-listener.y,spot.z-listener.z,ear)
    }
  }
  return {gain,pan}
}

// Use the completed segment, including early terrain contacts. Measure
// the pressure wave at the actual closest point and project this into
// the listener's camera. The gunner and observer can hear a distant
// strike even when looking away from the targeted seat.
export function crossing(listener:Point,end:Point,dx:number,dy:number,dz:number){
  const n=dx*dx+dy*dy+dz*dz
  if(n<1e-8)return
  const u=((end.x-listener.x)*dx+(end.y-listener.y)*dy+(end.z-listener.z)*dz)/n
  if(u<0||u>1)return
  const point={x:end.x-u*dx,y:end.y-u*dy,z:end.z-u*dz}
  return {point,range:at(point,listener)}
}

// One state object per sound session. It never writes to the simulation.
// All missile and cannon sounds use physical launches, not button state.
export class Salvos{
  private lastWave?:number
  private lastGun:number[]=[]
  private lastStrike=-99
  private lastRocket=-99
  private lastShot=-99
  private tick=-1
  private previousShots:number[]=[]
  private missileFly=-99
  private cobra=-99
  collect(s:Raid,id:number,ear?:EarFrame){
    const cues:Cue[]=[],a=s.p[id],ace=s.p[0],t=s.tick
    if(this.tick===t)return cues
    const fresh=this.tick<0
    this.tick=t
    const cue=(key:Texture,p:Point,source:number,target:number,mult=1,delay?:number,rate?:number,length?:number)=>{
      const d=at(a,p)
      const pan=localPan(a,p.x-a.x,p.y-a.y,p.z-a.z,ear)
      cues.push({key,source,target,distance:d,pan,weight:mult*attenuate(d),delay:delay??travel(d),length,rate})
    }
    const charge=ace.arsenal
    const warning=s.events.find(e=>e.type==='warning'&&e.weapon==='lance')
    if(warning||fresh&&charge?.kind==='lance'&&charge.age<charge.charge){
      const span=charge?.kind==='lance'?charge.charge-charge.age:warning?.value??70
      cue('charge',ace,0,charge?.target??warning!.target,1,0,1,Math.max(.03,span/60))
    }
    for(const e of s.events){
      const p=s.p[e.actor]
      if(e.type==='maneuver'&&e.actor===0&&(e.detail==='眼镜蛇反咬'||t-this.cobra>70)&&
          /眼镜蛇|过失速|翻身反咬|矢量回咬/.test(e.detail??'')){
        this.cobra=t
        cue('cobra',ace,0,e.target,1,Math.min(.18,travel(at(a,ace))))
      }
      if(e.type==='launch'){
        if(e.weapon==='lance'){
          this.lastShot=t
          cue('rail',p,e.actor,e.target,1,Math.min(.29,travel(at(a,p))))
        }else if(e.weapon==='salvo')cue('salvo',p,e.actor,e.target,1)
        else if(e.weapon==='frost'){
          const shoulder=s.projectiles.some(q=>q.born===t&&q.owner===e.actor&&q.overShoulder)
          cue('frost',p,e.actor,e.target,shoulder?.82:1,undefined,shoulder?.84:1)
        }else if(e.weapon==='fence')cue('railDoor',p,e.actor,e.target,.85)
        else cue('salvoTube',p,e.actor,e.target,.87)
      }
    }
    // Detect physical rounds, including multi-shot weapons and pods.
    for(const [i,p] of s.p.entries()){
      const fired=p.shots>(this.previousShots[i]??(t===1?0:p.shots))
      const rapid=p.gun==='stream'||p.gun==='pod'
      if(fired&&p.gun!=='laser'&&t-(this.lastGun[i]??-50)>=(rapid?2:1)){
        const gain=(p.gun==='heavy'?1.32:1)*(i===id?1:.87)
        cue(rapid?'rapid':'cannon',p,i,s.target[i],gain,Math.min(.24,travel(at(a,p))),p.gun==='heavy'?.78:1)
        this.lastGun[i]=t
      }
      this.previousShots[i]=p.shots
    }
    const launch=(q:RaidRound)=>s.events.some(e=>e.type==='launch'&&e.weapon===q.special&&e.actor===q.owner)
    const wave=(round:number,pos:Point,dx:number,dy:number,dz:number,target:number)=>{
      if(round===this.lastWave)return
      const b=s.p[target]
      // For a bystander close to the path, prefer their own near miss.
      const here=id?crossing(a,pos,dx,dy,dz):undefined
      const there=b?crossing(b,pos,dx,dy,dz):undefined
      const mark=here&&here.range<216?here:there
      if(!mark||mark.range>=216)return
      this.lastWave=round
      const factor=.39+.71*(1-mark.range/216)**1.35
      cue('crack',mark.point,0,target,factor,Math.min(.39,at(a,mark.point)/1670))
    }
    for(const q of s.projectiles){
      if(q.born===t){
        if(q.special==='lance'&&this.lastShot!==t){this.lastShot=t;cue('rail',q,0,q.target)}
        if(q.special==='salvo'){
          if(!launch(q)&&q.rail===0)cue('salvo',q,0,q.target)
          cue('salvoTube',q,0,q.target,.58)
        }else if(q.special==='frost'){
          if(!launch(q)&&t-this.lastRocket>28)cue('frost',q,0,q.target)
          cue(q.overShoulder?'railDoor':'salvoTube',q,0,q.target,q.beat===2?.92:.68)
          this.lastRocket=t
        }else if(q.special==='fence'){
          cue('salvoTube',q,0,q.target,.52,undefined,.78)
        }
      }else if(q.overShoulder&&t-q.born===shoulderMotorDelay){
        cue('flyby',q,q.owner,q.target,1.14,undefined,.89)
      }else if(q.special==='lance'){
        wave(q.id,q,q.dx*q.pace,q.dy*q.pace,q.dz*q.pace,q.target)
      }else if(q.kind==='chaser'&&q.owner!==id&&t-this.missileFly>15&&at(a,q)<145){
        this.missileFly=t
        cue('flyby',q,q.owner,q.target,.82,0)
      }
    }
    let nearest:Point|undefined
    for(const h of s.contacts){
      if(h.airburst){
        if(!nearest||at(a,h)<at(a,nearest))nearest=h
      }else if(h.special==='lance'){
        if(h.target<0)wave(h.id,h,h.x-h.fromX,h.y-h.fromY,h.z-h.fromZ,-1)
        if(h.id!==this.lastWave){
          this.lastWave=h.id
          cue('crack',h,h.owner,h.target,h.target<0?.68:1)
        }
      }
      if(!h.power||h.target<0||h.special==='fence'||t-this.lastStrike<5)continue
      this.lastStrike=t
      const heavy=h.kind==='chaser'||h.special==='lance'
      const weak=h.target===0&&ace.vent&&(h.part==='engine'||h.part==='hull')
      cue('strike',h,h.owner,h.target,heavy?1.22:weak?.97:h.target===id?.83:.54,undefined,heavy?.74:1)
    }
    // Five simultaneous shells give one main pressure front and separate
    // quiet echoes rather than five phase-coherent full-level explosions.
    if(nearest){
      cue('fence',nearest,0,-1)
      for(const h of s.contacts)if(h.airburst&&h!==nearest)
        cue('strike',h,0,-1,.32,travel(at(a,h))+.018+(Math.abs(h.id)%5)*.013,.76)
    }
    return cues
  }
}

export class WeaponField{
  readonly bus:GainNode
  readonly ready:Promise<void>
  readonly loaded=new Map<Weapon,Clip>()
  audit?:(e:AudioEvent)=>void
  private beds=new Map<string,Clip>()
  private voices=new Set<Voice>()
  private charging?:Voice
  private tracker=new Salvos()
  private until=-1
  private c:AudioContext
  private guns:GainNode
  private presence:BiquadFilterNode
  private gunPriority=0
  constructor(c:AudioContext,master:GainNode){
    this.c=c
    this.bus=c.createGain();this.bus.gain.value=.95
    this.guns=c.createGain()
    this.presence=c.createBiquadFilter()
    this.presence.type='peaking';this.presence.frequency.value=2120;this.presence.Q.value=.75
    this.guns.connect(this.presence).connect(this.bus)
    const filter=c.createBiquadFilter()
    filter.type='highpass';filter.frequency.value=34;filter.Q.value=.64
    const comp=c.createDynamicsCompressor()
    comp.threshold.value=-10;comp.knee.value=9;comp.ratio.value=3.4;comp.attack.value=.006;comp.release.value=.16
    this.bus.connect(filter).connect(comp).connect(master)
    this.ready=Promise.all(effects.map(async key=>{
      const bytes=files[key]
      if(!bytes)return
      try{
        const buffer=await c.decodeAudioData(Uint8Array.from(atob(bytes),v=>v.charCodeAt(0)).buffer)
        const {start,peak,rms}=profile(buffer)
        if(peak>.004&&rms>.001&&buffer.duration-start>.03)
          this.loaded.set(key,{buffer,start,gain:Math.min(7,1.32/peak,.32/rms)})
      }catch{ /* The matching dry sound remains available. */ }
    })).then(()=>{})
    // Warm the longest dry layers between frames. Rendering in an offline
    // context and browsers without idle scheduling keep the lazy path.
    if(typeof requestIdleCallback==='function'&&!('startRendering' in c)){
      const pending:Texture[]=[...effects,'railDoor','salvoTube','flyby']
      const warm=()=>{
        if(c.state==='closed')return
        const key=pending.shift()
        if(key)this.dry(key,0)
        if(pending.length)requestIdleCallback(warm)
      }
      requestIdleCallback(warm)
    }
  }
  private dry(key:Texture,take:number){
    const k=key+take
    let clip=this.beds.get(k)
    if(!clip){
      const raw=pressureBed(key,take)
      const buffer=this.c.createBuffer(1,raw.length,effectRate)
      buffer.getChannelData(0).set(raw)
      clip={buffer,start:0,gain:Math.min(1.65,.33/profile(buffer).rms)}
      this.beds.set(k,clip)
    }
    return clip
  }
  private silenceCharge(){
    const v=this.charging
    if(!v)return
    const t=this.c.currentTime
    v.env.gain.cancelScheduledValues(t)
    v.env.gain.setTargetAtTime(0,t,.012)
    v.source.stop(t+.055)
    this.charging=undefined
  }
  private render(q:Cue,clip:Clip,level:number,rate:number){
    const c=this.c,at=c.currentTime+q.delay
    const source=c.createBufferSource(),env=c.createGain(),pan=c.createStereoPanner()
    const filter=c.createBiquadFilter()
    source.buffer=clip.buffer
    const duration=clip.buffer.duration-clip.start
    const pitch=q.length?Math.max(.54,Math.min(1.65,duration/q.length)):rate
    const length=Math.min(duration/pitch,q.length??(q.key==='crack'?.95:2.55))
    source.playbackRate.setValueAtTime(pitch,at)
    filter.type='lowpass';filter.Q.value=.64
    filter.frequency.value=3100+13200/(1+(q.distance/910)**1.7)
    const side=q.pan*(q.key==='crack'?.99:.87)
    pan.pan.setValueAtTime(side,at)
    pan.pan.linearRampToValueAtTime(side*.52,at+Math.min(.62,length))
    env.gain.setValueAtTime(.0001,at)
    env.gain.linearRampToValueAtTime(level,at+Math.min(.002,length*.12))
    env.gain.setValueAtTime(level,at+length-Math.min(.085,length*.23))
    env.gain.linearRampToValueAtTime(0,at+length)
    const smallArms=q.key==='cannon'||q.key==='rapid'||q.key==='strike'
    source.connect(filter).connect(env).connect(pan).connect(smallArms?this.guns:this.bus)
    const voice={source,env}
    this.voices.add(voice)
    if(q.key==='charge')this.charging=voice
    source.onended=()=>{
      this.voices.delete(voice)
      if(this.charging===voice)this.charging=undefined
      source.disconnect();filter.disconnect();env.disconnect();pan.disconnect()
    }
    source.start(at,clip.start);source.stop(at+length+.005)
  }
  tick(s:Raid,id:number,ear?:EarFrame,speaking=false){
    // Separate the incoming shot from the player's sustained cannon fire.
    // The target needs to hear the coil rising before the shot is committed.
    const r=s.p[0].arsenal
    const priority=r?.kind==='lance'&&r.target===id?2:speaking?1:0
    if(priority!==this.gunPriority){
      this.gunPriority=priority
      const now=this.c.currentTime
      this.guns.gain.setTargetAtTime(priority===2?.44:priority?.68:1,now,priority?.022:.18)
      this.presence.gain.setTargetAtTime(priority?-5:0,now,priority?.022:.18)
    }
    if(!r||r.kind!=='lance'||r.fired)this.silenceCharge()
    for(const q of this.tracker.collect(s,id,ear)){
      const clip=this.loaded.get(q.key as Weapon)
      const variation=(s.tick*17+q.source*5+q.target*3)%5
      const level=q.weight*power[q.key]
      const rate=(q.rate??1)*(.967+.016*variation)
      if(clip)this.render(q,clip,level*clip.gain,rate)
      if(!clip||q.key!=='charge'){
        const bed=this.dry(q.key,q.key==='cannon'||q.key==='rapid'||q.key==='strike'?variation%3:0)
        this.render(q,bed,level*bed.gain*(clip?.27:1),rate)
      }
      if(clip||effects.includes(q.key as Weapon))
        this.until=Math.max(this.until,s.tick+Math.round(60*(q.delay+(q.length??.67))))
      this.audit?.({...q,seat:id,tick:s.tick,sample:!!clip})
    }
    return s.tick<=this.until
  }
  stop(){
    for(const voice of this.voices)voice.source.stop()
    this.voices.clear();this.charging=undefined;this.until=-1
    this.tracker=new Salvos()
  }
}
