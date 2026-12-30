import {effectSample,effectRate,type Effect} from '../impactAudio.ts'
import {recording,windBed,motorMix} from '../engineAudio.ts'
import {skyDist} from '../core.ts'
import type {Raid} from './types.ts'
import {EclipseSound} from './score.ts'
import {commitTicks} from './relicWeapons.ts'
import {crackSignal,passBy,localPan} from './passAudio.ts'

export class RaidSound{
  ctx?:AudioContext
  master?:GainNode
  private clips=new Map<string,AudioBuffer>()
  private loops:{source:AudioBufferSourceNode,level:GainNode}[]=[]
  private recent:number[]=[]
  private alert=-99
  private crossings:number[]=[]
  private lastCrack?:number
  private passes=new Set<AudioBufferSourceNode>()
  private score?:EclipseSound
  music=true
  radio=true
  get voices(){return this.score?.voices??0}
  get song(){return this.score?.song??-1}
  preview(index:number){
    this.wake()
    if(!this.ctx||!this.master)return
    this.master.gain.setTargetAtTime(.59,this.ctx.currentTime,.04)
    this.mix()?.preview(index)
  }
  private mix(){
    if(!this.ctx||!this.master)return
    const score=this.score??=new EclipseSound(this.ctx,this.master)
    score.music=this.music;score.radio=this.radio
    return score
  }
  prime(){this.mix()}
  intro(){
    if(!this.ctx)return
    this.mix()?.intro()
    this.master!.gain.setTargetAtTime(.54,this.ctx.currentTime,.05)
    this.pass(.75,.7,.68,3.1)
  }
  private noise(kind:Effect,n=0){
    const key=kind+n
    if(!this.clips.has(key))this.clips.set(key,this.buffer(effectSample(kind,n),effectRate))
    return this.clips.get(key)!
  }
  private buffer(v:Float32Array,hz:number){
    const b=this.ctx!.createBuffer(1,v.length,hz)
    b.getChannelData(0).set(v);return b
  }
  wake(){
    if(!window.AudioContext)return
    if(!this.ctx){
      const c=this.ctx=new AudioContext()
      this.master=c.createGain();this.master.gain.value=0
      const limiter=c.createDynamicsCompressor()
      limiter.threshold.value=-15;limiter.ratio.value=6
      this.master.connect(limiter).connect(c.destination)
      for(const b of [recording(c,'exhaust'),recording(c,'turbine'),this.buffer(windBed(22050,1),22050),this.noise('beam')]){
        const source=c.createBufferSource(),level=c.createGain()
        level.gain.value=0;source.buffer=b;source.loop=true
        source.connect(level).connect(this.master);source.start();this.loops.push({source,level})
      }
    }
    void this.ctx.resume().catch(()=>{})
  }
  mute(){
    this.score?.stop()
    for(const src of this.tones)src.stop()
    this.tones.clear()
    this.release()
    for(const src of this.passes)src.stop()
    this.passes.clear();this.crossings=[];this.lastCrack=undefined
    if(this.ctx)this.master!.gain.setTargetAtTime(0,this.ctx.currentTime,.018)
    this.recent=[];this.alert=-99
  }
  release(){
    if(this.ctx)for(const {level} of this.loops)level.gain.setTargetAtTime(0,this.ctx.currentTime,.11)
  }
  // Use a short pitch and stereo sweep of the licensed engine recording
  // when the listener actually crosses another jet's closest approach.
  private pass(strength:number,side:number,doppler:number,span=1.1,start=-side*.76){
    const c=this.ctx!,t=c.currentTime
    const src=c.createBufferSource(),pan=c.createStereoPanner(),amp=c.createGain()
    src.buffer=this.loops[0].source.buffer;src.loop=true
    src.playbackRate.setValueAtTime(1.07+.36*doppler,t)
    src.playbackRate.linearRampToValueAtTime(.96-.29*doppler,t+.58*span)
    pan.pan.setValueAtTime(start,t);pan.pan.linearRampToValueAtTime(side*.96,t+span*.52)
    amp.gain.setValueAtTime(.0001,t)
    amp.gain.linearRampToValueAtTime(.51*strength,t+span*.25)
    amp.gain.exponentialRampToValueAtTime(.0001,t+span)
    src.connect(amp).connect(pan).connect(this.master!)
    src.onended=()=>this.passes.delete(src);this.passes.add(src)
    src.start();src.stop(t+span)
  }
  private shot(k:Effect,level:number,n=0,pan=0,delay=0){
    const c=this.ctx!,src=c.createBufferSource(),gain=c.createGain(),stereo=c.createStereoPanner()
    src.buffer=this.noise(k,n);gain.gain.value=level;stereo.pan.value=pan
    src.connect(gain).connect(stereo).connect(this.master!)
    src.onended=()=>this.passes.delete(src);this.passes.add(src)
    src.start(c.currentTime+delay)
  }
  private crack(source:number,gain:number,pan:number){
    this.lastCrack=source
    if(!this.clips.has('pass'))this.clips.set('pass',this.buffer(crackSignal(),44100))
    const c=this.ctx!,t=c.currentTime
    const src=c.createBufferSource(),amp=c.createGain(),field=c.createStereoPanner()
    src.buffer=this.clips.get('pass')!
    amp.gain.value=.26+.56*gain
    field.pan.setValueAtTime(pan,t)
    field.pan.linearRampToValueAtTime(.24*pan,t+.32)
    src.connect(amp).connect(field).connect(this.master!)
    src.onended=()=>this.passes.delete(src);this.passes.add(src);src.start(t)
  }
  private tones=new Set<OscillatorNode>()
  private sweep(hz:number,end:number,seconds:number,strength:number,pan:number,delay=0){
    const c=this.ctx!,at=c.currentTime+delay
    const tone=c.createOscillator(),env=c.createGain(),stereo=c.createStereoPanner()
    tone.type='triangle'
    tone.frequency.setValueAtTime(hz,at);tone.frequency.exponentialRampToValueAtTime(end,at+seconds)
    env.gain.setValueAtTime(.0001,at)
    env.gain.linearRampToValueAtTime(strength,at+seconds*.1)
    env.gain.exponentialRampToValueAtTime(strength*.51,at+seconds*.7)
    env.gain.exponentialRampToValueAtTime(.0001,at+seconds)
    stereo.pan.setValueAtTime(pan,at);stereo.pan.linearRampToValueAtTime(-pan,at+seconds)
    tone.connect(env).connect(stereo).connect(this.master!)
    tone.onended=()=>this.tones.delete(tone);this.tones.add(tone)
    tone.start(at);tone.stop(at+seconds+.03)
  }
  play(s:Raid,id:number){
    if(!this.ctx)return
    const c=this.ctx,now=c.currentTime,a=s.p[id],m=motorMix(a,false)
    if(s.phase)this.mix()?.tick(s,id)
    this.master!.gain.setTargetAtTime(.59,now,.045)
    const levels=[m.roar,.065,m.wind,a.flash&&a.gun==='laser'?.22:0]
    this.loops.forEach(({source,level},j)=>{
      level.gain.setTargetAtTime(a.life&&!s.winner?Math.max(0,levels[j]):0,now,.045)
      if(j<2)source.playbackRate.setTargetAtTime(m.rate,now,.08)
    })
    for(const [i,p] of s.p.entries()){
      const gain=i===id?1:Math.min(.54,180/Math.max(1,skyDist(a,p)))
      if(s.phase&&p.life&&a.life&&i!==id&&skyDist(a,p)<240&&s.tick-(this.crossings[i]??-240)>155){
        const x=p.x-a.x,y=p.y-a.y,z=p.z-a.z,vx=p.vx-a.vx,vy=p.vy-a.vy,vz=p.vz-a.vz
        const v2=vx*vx+vy*vy+vz*vz,eta=-(x*vx+y*vy+z*vz)/Math.max(v2,1)
        if(v2>170**2&&eta>0&&eta<.24){
          const proximity=1-Math.hypot(x+vx*eta,y+vy*eta,z+vz*eta)/210
          if(proximity>0){
            this.crossings[i]=s.tick
            const shift=Math.min(1,Math.sqrt(v2)/400)
            if(s.p[0].relic&&(!i||!id)){
              const side=localPan(a,x+vx*eta,y+vy*eta,z+vz*eta)
              this.pass(proximity*(.85+.38*shift),side,shift,1.17,localPan(a,x,y,z))
            }else this.pass(proximity,Math.sign(vx*Math.cos(a.yaw)-vz*Math.sin(a.yaw))||1,shift)
          }
        }
      }
      if(this.recent[i]!=null&&p.shots>this.recent[i]&&p.gun!=='laser')
        this.shot(p.gun,gain*.5,p.shots%3,i===id?0:i%2?-.45:.45)
      this.recent[i]=p.shots
    }
    for(const e of s.events){
      if(s.p[0].duel){
        if(e.type==='warning'&&e.weapon!=='frost'){
          if(e.weapon==='lance'&&s.p[0].relic){
            if(e.target===id||!id)this.sweep(132,428,(e.value??60)/60,.055,0)
          }else this.sweep(78,e.weapon==='lance'?520:290,(e.value??60)/60,.052,0)
        }
        if(e.type==='maneuver'&&e.actor===id)this.pass(.75,.65,.81)
        if(e.type==='launch'&&e.weapon==='sun'){
          this.sweep(117,49,1.52,.15,-.7)
          this.sweep(384,175,1.37,.06,.64)
          this.shot('beam',.49)
        }
        if(s.p[0].relic&&e.type==='phase'){
          this.shot('eject',.21,0,-.7);this.shot('plume',.29,0,.68)
          this.sweep(98,49,1.48,.19,-.4)
        }
        if(e.type==='launch'&&e.weapon==='lance'){
          if(s.p[0].relic){
            // The listener hears the pressure front at the closest point,
            // then the broader report. Compress distant propagation times.
            const gun=s.p[0],pan=localPan(a,gun.x-a.x,gun.y-a.y,gun.z-a.z)
            const delay=Math.min(.85,skyDist(a,gun)/1510)
            this.shot('shock',.57-delay*.36,0,pan,delay)
            this.sweep(170,32,.69,.23-delay*.16,pan*.48,delay)
          }else{
            this.shot('shock',.46)
            for(let j=0;j<3;j++)this.sweep(176,34,.48,.21,j%2?.28:-.28,j*.1)
          }
        }
      }
      if(e.type==='launch'&&(!s.p[0].relic||e.weapon!=='lance'))this.shot('plume',e.actor===id?.6:.18)
      if(e.type==='flare'&&e.actor===id)this.shot('eject',.35)
      if(e.type==='hit'&&e.target===id)this.shot('frameHit',.32)
      if(e.type==='hit'&&e.actor===id&&s.tick-this.alert>=4){this.shot('panel',.21);this.alert=s.tick}
      if(e.type==='kill'||e.type==='crash')this.shot('shock',.85)
    }
    if(s.p[0].relic){
      if(s.contacts.some(h=>h.airburst)){
        this.shot('shock',.39);this.sweep(92,35,.63,.17,.4)
      }
      const r=s.p[0].arsenal
      if(r?.kind==='lance'&&r.target===id&&r.charge-r.age===commitTicks(s)){
        this.sweep(995,738,.061,.091,0)
        this.sweep(995,738,.061,.083,0,.093)
      }
      if(id&&a.life){
        for(const q of s.projectiles)if(q.special==='lance'&&q.born<s.tick&&this.lastCrack!==q.id){
          const pass=passBy(a,q,q.dx*q.pace,q.dy*q.pace,q.dz*q.pace)
          if(pass)this.crack(q.id,pass.gain,pass.pan)
        }
        for(const h of s.contacts)if(h.special==='lance'&&h.target!==id&&this.lastCrack!==h.id){
          const pass=passBy(a,h,h.x-h.fromX,h.y-h.fromY,h.z-h.fromZ)
          if(pass)this.crack(h.id,pass.gain,pass.pan)
        }
      }
    }
    if(s.p[0].duel)for(const q of s.projectiles)if(q.special==='salvo'&&q.born===s.tick){
      const side=q.lane%2?.64:-.64
      this.shot('eject',.21,0,side);this.shot('plume',.19,0,side)
    }
    if(s.tick%21===0&&s.projectiles.some(q=>q.kind==='chaser'&&q.target===id&&!q.passed)){
      const tone=c.createOscillator(),level=c.createGain()
      tone.frequency.value=810;level.gain.value=.07;level.gain.exponentialRampToValueAtTime(.001,now+.12)
      tone.connect(level).connect(this.master!);tone.start();tone.stop(now+.14)
    }
  }
}
