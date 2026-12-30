import {effectSample,effectRate,type Effect} from '../impactAudio.ts'
import {recording,windBed,motorMix} from '../engineAudio.ts'
import {skyDist} from '../core.ts'
import type {Raid} from './types.ts'

export class RaidSound{
  ctx?:AudioContext
  master?:GainNode
  private clips=new Map<string,AudioBuffer>()
  private loops:{source:AudioBufferSourceNode,level:GainNode}[]=[]
  private recent:number[]=[]
  private alert=-99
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
    if(this.ctx)this.master!.gain.setTargetAtTime(0,this.ctx.currentTime,.018)
    this.recent=[];this.alert=-99
  }
  private shot(k:Effect,level:number,n=0,pan=0){
    const c=this.ctx!,src=c.createBufferSource(),gain=c.createGain(),stereo=c.createStereoPanner()
    src.buffer=this.noise(k,n);gain.gain.value=level;stereo.pan.value=pan
    src.connect(gain).connect(stereo).connect(this.master!);src.start()
  }
  play(s:Raid,id:number){
    if(!this.ctx)return
    const c=this.ctx,now=c.currentTime,a=s.p[id],m=motorMix(a,false)
    this.master!.gain.setTargetAtTime(.59,now,.045)
    const levels=[m.roar,.065,m.wind,a.flash&&a.gun==='laser'?.22:0]
    this.loops.forEach(({source,level},j)=>{
      level.gain.setTargetAtTime(a.life?Math.max(0,levels[j]):0,now,.045)
      if(j<2)source.playbackRate.setTargetAtTime(m.rate,now,.08)
    })
    for(const [i,p] of s.p.entries()){
      const gain=i===id?1:Math.min(.54,180/Math.max(1,skyDist(a,p)))
      if(this.recent[i]!=null&&p.shots>this.recent[i]&&p.gun!=='laser')
        this.shot(p.gun,gain*.5,p.shots%3,i===id?0:i%2?-.45:.45)
      this.recent[i]=p.shots
    }
    for(const e of s.events){
      if(e.type==='launch')this.shot('plume',e.actor===id?.6:.18)
      if(e.type==='flare'&&e.actor===id)this.shot('eject',.35)
      if(e.type==='hit'&&e.target===id)this.shot('frameHit',.32)
      if(e.type==='hit'&&e.actor===id&&s.tick-this.alert>=4){this.shot('panel',.21);this.alert=s.tick}
      if(e.type==='kill'||e.type==='crash')this.shot('shock',.85)
    }
    if(s.tick%21===0&&s.projectiles.some(q=>q.kind==='chaser'&&q.target===id&&!q.passed)){
      const tone=c.createOscillator(),level=c.createGain()
      tone.frequency.value=810;level.gain.value=.07;level.gain.exponentialRampToValueAtTime(.001,now+.12)
      tone.connect(level).connect(this.master!);tone.start();tone.stop(now+.14)
    }
  }
}
