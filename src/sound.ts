import {fleet} from './fleet.ts'
import {noiseStream} from './audioDsp.ts'
import {engineBed,motorMix,windBed} from './engineAudio.ts'
import {missiles,type Gun} from './catalog.ts'
import {effectRate,impactSample} from './impactAudio.ts'
import {clamp,type Match,type Slot} from './core.ts'
import {crossing} from './terrain.ts'
import {CockpitAudio,type AlertStatus} from './cockpitAudio.ts'
import {LibraryPlayer} from './localPlayback.ts'
import type {AlertCue,CockpitIndicators,VoiceLanguage} from './cockpitAlerts.ts'

// Wind rush is continuous, including while scrubbing or switching sides.
// Longitudinal movement sets the pitch, lateral position sets stereo pan.
export function airMix(s:Match,id:Slot){
  const a=s.p[id],b=s.p[1-id]
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z
  const range=Math.max(1,Math.hypot(dx,dy,dz))
  const vx=b.vx-a.vx,vy=b.vy-a.vy,vz=b.vz-a.vz
  const speed=Math.hypot(vx,vy,vz)
  const near=s.free?0:clamp(1-range/470,0,1)**2*clamp(speed/330,0,1)
  const side=clamp((dx*Math.cos(a.yaw)-dz*Math.sin(a.yaw))/range)
  const approach=clamp(-(vx*dx+vy*dy+vz*dz)/(range*390))
  const under=a.map==='coast'&&a.x>crossing.left&&a.x<crossing.right&&a.y<crossing.deck?
    clamp(1-Math.abs(a.z-crossing.z)/162,0,1)**2:0
  const water=a.map==='canyon'?0:clamp(1-a.y/110,0,1)*clamp((a.speed-145)/175,0,1)
  return {volume:.31*near+.23*under+.083*water,
    flyby:near*(.31+.12*b.surge)*(1-.27*b.engine),
    flybyRate:(1+.35*approach)*(.82+.18*fleet[b.jet].voice),
    pan:side*clamp(near*4,0,1),frequency:near>.045?780+approach*460:265+205*water+450*under}
}
// A short stereo rush where a visible piece passes the listening aircraft.
// Recompute it from the current frame so seeking never queues old sounds.
export function passMix(s:Match,id:Slot){
  const a=s.p[id]
  let volume=0,pan=0,frequency=500
  for(const item of s.projectiles){
    if(item.owner===id)continue
    const dx=item.x-a.x,dy=item.y-a.y,dz=item.z-a.z
    const distance=Math.max(1,Math.hypot(dx,dy,dz))
    const heavy=item.kind==='chaser',reach=heavy?220:116
    if(distance>=reach)continue
    const loudness=(1-distance/reach)**1.35*(heavy?.32:.128)
    if(loudness<=volume)continue
    const sweep=(dx*item.dx+dy*item.dy+dz*item.dz)/distance
    pan=clamp(1.8*(dx*Math.cos(a.yaw)-dz*Math.sin(a.yaw))/distance)
    volume=loudness
    frequency=(heavy?1210:2380)*(1-.49*clamp(sweep))
  }
  return {volume,pan,frequency}
}
type Layer={eq:BiquadFilterNode,volume:GainNode,stereo:StereoPannerNode}
export class Sound{
  ctx?:AudioContext
  readonly library=new LibraryPlayer()
  private cockpit?:CockpitAudio
  private language:VoiceLanguage='zh'
  alertStatus:(status:AlertStatus)=>void=()=>{}
  private idleTimer=0
  private random=noiseStream(799)
  private tones=new Map<AudioScheduledSourceNode,GainNode>()
  private impacts=new Map<string,AudioBuffer>()
  private tail?:Layer
  private passing?:{jet:AudioBufferSourceNode,whine:OscillatorNode,pan:StereoPannerNode,level:GainNode,eq:BiquadFilterNode}
  private lastTouch=20
  private lastBoost=false
  private lastAltitude=0
  private lastStall=0
  master?:GainNode
  engine?:AudioBufferSourceNode
  bus?:DynamicsCompressorNode
  events?:GainNode
  exhaust?:BiquadFilterNode
  breeze?:GainNode
  wind?:BiquadFilterNode
  air?:Layer
  pass?:Layer
  turbine?:{tone:OscillatorNode,volume:GainNode}
  strain?:Layer
  buffer?:AudioBuffer
  rockets=0
  lock=0
  lastWarn=-1
  private building=false
  flares=0
  shots=0
  hits=0
  lastLife=100
  lastEvade=20
  heavyHits=0
  channel=0
  overheat=0
  drain=0
  lastId:Slot=0
  lastTick=-1
  setVoice(language:VoiceLanguage){
    if(language===this.language)return
    this.cockpit?.stop()
    this.language=language
    this.cockpit?.prepare(language)
  }
  previewAlert(cue:AlertCue){
    this.library.stop()
    this.kick(false)
    if(!this.cockpit){this.alertStatus('unavailable');return}
    this.cockpit.preview(cue,this.language)
  }
  previewLocal(){
    this.cockpit?.stop()
    this.kick(false)
    this.library.preview()
  }
  stopPreview(){
    this.cockpit?.stop()
    if(this.library.previewing)this.library.stop()
    if(this.lastTick<0)this.rest()
  }
  private rest(){
    const c=this.ctx
    if(!c||typeof window.setTimeout!=='function')return
    if(this.idleTimer)window.clearTimeout(this.idleTimer)
    this.idleTimer=window.setTimeout(()=>{
      this.idleTimer=0
      if(this.lastTick<0&&!this.cockpit?.playing&&c.state==='running'){
        if(this.library.playing)this.rest()
        else void c.suspend().catch(()=>{})
      }
    },1700)
  }
  private wake(){
    if(this.idleTimer){window.clearTimeout(this.idleTimer);this.idleTimer=0}
    const c=this.ctx
    if(c&&c.state!=='running')void c.resume().catch(()=>{
      if(this.cockpit?.playing){this.mute();this.alertStatus('unavailable')}
    })
  }
  kick(flight=true){
    if(!this.ctx){
      if(!window.AudioContext)return
      let c:AudioContext
      try{c=new AudioContext()}catch{return}
      this.ctx=c
      const bus=this.bus=c.createDynamicsCompressor()
      bus.threshold.value=-12;bus.knee.value=14;bus.ratio.value=4.5;bus.attack.value=.004;bus.release.value=.19
      bus.connect(c.destination)
      this.library.connect(c,bus)
      this.cockpit=new CockpitAudio(c,bus,status=>{
        if(this.lastTick<0&&(status==='idle'||status==='fallback'))this.rest()
        this.alertStatus(status)
      })
      this.events=c.createGain();this.events.connect(bus)
    }
    this.wake()
    if(flight){
      this.cockpit?.prepare(this.language)
      if(!this.engine)this.buildBeds(this.ctx,this.bus!)
    }
    if(this.lastTick<0)this.rest()
  }
  private buildBeds(c:AudioContext,sfx:DynamicsCompressorNode){
    const gain=this.master=c.createGain()
    gain.gain.value=0;gain.connect(sfx)
    const o=this.engine=c.createBufferSource(),bed=c.createBuffer(2,Math.round(32000*4.75),32000)
    for(let j=0;j<2;j++)bed.copyToChannel(engineBed(bed.sampleRate,j),j)
    const exhaust=this.exhaust=c.createBiquadFilter()
    exhaust.type='lowpass';exhaust.Q.value=.46
    o.buffer=bed;o.loop=true;o.connect(exhaust).connect(gain);o.start()
    // A decorrelated copy of the other jet's exhaust travels across the
    // listening aircraft. Reuse the bed rather than allocating a second one.
    const jet=c.createBufferSource(),pan=c.createStereoPanner(),level=c.createGain(),eq=c.createBiquadFilter()
    jet.buffer=bed;jet.loop=true;level.gain.value=0
    eq.type='lowpass';eq.Q.value=.38
    jet.connect(eq).connect(pan).connect(level).connect(sfx);jet.start(0,1.705)
    const whine=c.createOscillator(),tint=c.createGain()
    whine.type='triangle';tint.gain.value=.05
    whine.connect(tint).connect(pan);whine.start()
    this.passing={jet,pan,level,eq,whine}
    const noise=this.buffer=c.createBuffer(2,3*32000,32000)
    for(let j=0;j<2;j++)noise.copyToChannel(windBed(noise.sampleRate,j),j)
    const src=c.createBufferSource();src.buffer=noise;src.loop=true
    const filter=this.wind=c.createBiquadFilter();filter.type='lowpass';filter.frequency.value=700
    const breeze=this.breeze=c.createGain()
    breeze.gain.value=0;src.connect(filter).connect(breeze).connect(sfx);src.start()
    const layer=(quality:number)=>{
      const eq=c.createBiquadFilter(),volume=c.createGain(),stereo=c.createStereoPanner()
      eq.type='bandpass';eq.Q.value=quality;volume.gain.value=0
      src.connect(eq).connect(stereo).connect(volume).connect(sfx)
      return {eq,volume,stereo}
    }
    this.air=layer(.81);this.pass=layer(.94);this.strain=layer(1.15);this.tail=layer(.52)
    const tone=c.createOscillator(),amp=c.createGain()
    tone.setPeriodicWave(c.createPeriodicWave(new Float32Array(5),new Float32Array([0,1,.32,.114,.059])))
    tone.frequency.value=345;amp.gain.value=0
    tone.connect(amp).connect(sfx);tone.start();this.turbine={tone,volume:amp}
  }
  private playOnce(src:AudioScheduledSourceNode,amp:GainNode,pan:number,events:boolean,end:number){
    const out=events?this.events!:this.bus!
    if(pan){
      const stereo=this.ctx!.createStereoPanner()
      stereo.pan.value=clamp(pan)
      amp.connect(stereo).connect(out)
    }else amp.connect(out)
    this.tones.set(src,amp)
    src.onended=()=>{this.tones.delete(src);src.disconnect();amp.disconnect()}
    src.stop(end)
  }
  tone(freq:number,end:number,vol:number,duration:number,pan=0,delay=0,hold=0){
    const c=this.ctx
    if(!c||c.state!=='running')return
    const o=c.createOscillator(),amp=c.createGain(),t=c.currentTime+delay
    amp.gain.value=0
    o.type='sine';o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(end,t+duration)
    amp.gain.setValueAtTime(.0001,t);amp.gain.exponentialRampToValueAtTime(vol,t+.005)
    if(hold)amp.gain.exponentialRampToValueAtTime(vol*.78,t+hold)
    amp.gain.exponentialRampToValueAtTime(.0001,t+duration)
    o.connect(amp);o.start(t);this.playOnce(o,amp,pan,false,t+duration+.01)
  }
  burst(start:number,stop:number,vol:number,length:number,pan=0,delay=0){
    const c=this.ctx
    if(!c||!this.buffer||c.state!=='running')return
    const src=c.createBufferSource(),amp=c.createGain(),filter=c.createBiquadFilter(),t=c.currentTime+delay
    amp.gain.value=0
    src.buffer=this.buffer;filter.type='lowpass';filter.Q.value=.34
    filter.frequency.setValueAtTime(start,t)
    filter.frequency.exponentialRampToValueAtTime(stop,t+length)
    amp.gain.setValueAtTime(.0001,t);amp.gain.exponentialRampToValueAtTime(vol,t+.0018)
    amp.gain.exponentialRampToValueAtTime(.0002,t+length)
    src.connect(filter).connect(amp)
    src.start(t,(this.random()+1)*.5*(this.buffer.duration-length))
    this.playOnce(src,amp,pan,true,t+length)
  }
  private impact(kind:Gun,shot:number){
    const c=this.ctx
    if(!c||c.state!=='running')return
    const take=shot%4,key=kind+take
    let buffer=this.impacts.get(key)
    if(!buffer){
      const sample=impactSample(kind,take)
      buffer=c.createBuffer(1,sample.length,effectRate)
      buffer.copyToChannel(sample,0)
      this.impacts.set(key,buffer)
    }
    const src=c.createBufferSource(),amp=c.createGain()
    src.buffer=buffer
    src.connect(amp)
    const t=c.currentTime
    src.start(t)
    this.playOnce(src,amp,kind==='pod'?(take%2?.32:-.32):0,true,t+buffer.duration+.006)
  }
  explosion(){
    this.burst(3900,90,.58,1.54);this.tone(98,27,.159,.92,0,0,.194)
    this.burst(570,88,.66,1.73,-.22,.055)
    this.burst(397,95,.45,1.31,.21,.249)
    this.tone(72,38,.078,1.16,-.25,.116,.27)
    this.burst(1530,93,.32,1.33,.34,.154)
  }
  private hush(t:number){
    this.cockpit?.stop()
    this.building=false;this.lastWarn=-1
    // Pause, seek and global mute also fade scheduled warnings, not just
    // the continuous beds. A new result chime can still play after pause.
    for(const [src,gain] of this.tones){
      const value=gain.gain.value
      gain.gain.cancelScheduledValues(t);gain.gain.setValueAtTime(value,t)
      gain.gain.linearRampToValueAtTime(0,t+.018);src.stop(t+.02)
    }
    this.tones.clear()
  }
  mute(){
    this.lastTick=-1
    this.library.stop()
    if(!this.ctx)return
    const t=this.ctx.currentTime
    this.hush(t);this.rest()
    if(!this.engine)return
    for(const fader of [this.master!,this.breeze!,this.strain!.volume,this.turbine!.volume,this.events!,
      this.passing!.level,this.air!.volume,this.pass!.volume,this.tail!.volume])
      fader.gain.setTargetAtTime(0,t,.015)
  }
  step(s:Match,id:Slot,inside=false,indicators?:CockpitIndicators){
    const c=this.ctx
    if(!c)return
    if(this.lastTick<0)this.wake()
    if(!this.engine)this.buildBeds(c,this.bus!)
    const t=c.currentTime,a=s.p[id]
    if(id!==this.lastId||s.tick<this.lastTick)this.hush(t)
    const live=a.life>0&&s.winner===null?indicators:undefined
    const callout=this.cockpit?.flight(live,this.language)
    const quiet=callout||live?.incoming
    this.library.flight(!!quiet||a.hitAge<.55||a.touchAge<.42||a.stall>.44||s.winner!==null)
    const building=live?.alert.stage==='building'
    const m=motorMix(a,inside),wobble=Math.sin(s.tick*.81)*a.engine
    this.events!.gain.setTargetAtTime((inside?.56:.87)*(quiet?.62:1),t,.034)
    const alive=a.life>0
    const frame=s.tick/60
    const pressure=1+.046*Math.sin(frame*9.2)+.032*Math.sin(frame*15.1)
    const sputter=a.engine*(.1*Math.sin(frame*25)+.06*Math.sin(frame*56))
    this.master!.gain.setTargetAtTime(alive?m.roar*(1+sputter)*(quiet?.694:1):0,t,alive?.116:.28)
    this.engine!.playbackRate.setTargetAtTime(m.rate,t,.22)
    this.exhaust!.frequency.setTargetAtTime(m.lowpass,t,.098)
    this.breeze!.gain.setTargetAtTime(m.wind*(alive?(quiet?.7:1):.14),t,.114)
    this.wind!.frequency.setTargetAtTime(m.rush,t,.105)
    this.turbine!.tone.frequency.setTargetAtTime(m.pitch+wobble*54,t,.271)
    this.turbine!.volume.gain.setTargetAtTime(alive?m.whistle*pressure*(quiet?.43:1):0,t,.15)
    this.tail!.eq.frequency.setTargetAtTime(m.burner,t,.15)
    this.tail!.volume.gain.setTargetAtTime(alive?m.heat*pressure*(quiet?.65:1):0,t,.059)
    this.strain!.eq.frequency.setTargetAtTime(149+68*a.load+48*a.wing,t,.064)
    this.strain!.volume.gain.setTargetAtTime((alive?m.strain:0)*(quiet?.55:1)*(1+.21*Math.sin(42*frame)+.11*Math.sin(62*frame)),t,.044)
    this.strain!.stereo.pan.setTargetAtTime(m.buffetPan,t,.05)
    const pass=passMix(s,id)
    this.pass!.eq.frequency.setTargetAtTime(pass.frequency,t,.014)
    this.pass!.volume.gain.setTargetAtTime(pass.volume*(inside?.38:.75),t,pass.volume?.013:.056)
    this.pass!.stereo.pan.setTargetAtTime(pass.pan,t,.014)
    const mix=airMix(s,id)
    this.air!.eq.frequency.setTargetAtTime(mix.frequency,t,.064)
    this.air!.volume.gain.setTargetAtTime(mix.volume*(inside?.67:1),t,.04)
    this.air!.stereo.pan.setTargetAtTime(mix.pan,t,.037)
    const close=this.passing!
    close.jet.playbackRate.setTargetAtTime(mix.flybyRate,t,.041)
    close.whine.frequency.setTargetAtTime(706*mix.flybyRate,t,.042)
    close.level.gain.setTargetAtTime(mix.flyby*(inside?.61:1),t,.044)
    close.eq.frequency.setTargetAtTime((inside?907:2130)*mix.flybyRate,t,.058)
    close.pan.pan.setTargetAtTime(mix.pan,t,.024)
    if(id===this.lastId&&this.lastTick>=0&&s.tick>this.lastTick&&s.tick-this.lastTick<25){
      if(!this.lastBoost&&a.boosting){
        this.tone(85,51,.079,.31);this.burst(1680,305,.21,.49)
      }
      if(this.lastStall<.29&&a.stall>=.29)this.burst(803,154,.23,.59,m.buffetPan)
      if(a.touchAge<this.lastTouch&&this.lastTouch>.24){
        this.burst(4120,240,.26,.27,mix.pan)
        this.tone(183,52,.1,.24,mix.pan);this.burst(1710,193,.19,.22,-mix.pan,.052)
      }
      // Free practice recreates the same plane at a safe altitude in one
      // tick, so no persistent crashed flag exists on the displayed frame.
      if(s.free&&a.y-this.lastAltitude>Math.max(145,(s.tick-this.lastTick)*9)){
        this.burst(2100,116,.36,.71);this.tone(109,42,.128,.42)
      }
      if(!this.channel&&a.channel)this.tone(613,922,.033,.14)
      if(this.channel&&!a.channel&&a.flight)this.tone(610,218,.046,.32)
      if(a.overheat&&!this.overheat){
        this.tone(188,66,.056,.21);this.burst(2820,630,.123,.67)
      }
      if(a.drain&&!this.drain)this.tone(540,71,.053,.67)
      if(a.shots>this.shots)this.impact(a.gun,a.shots)
      if(a.hits>this.hits)this.burst(2850,780,.079,.14)
      if(a.rocketHits>this.heavyHits){
        this.tone(268,59,.092,.45);this.burst(2130,112,.29,.74)
        if(a.splashAge<.42){this.tone(89,28,.119,.63);this.burst(3700,90,.31,.93)}
      }
      if(a.evadeAge<this.lastEvade&&a.evadeKind===1){
        this.burst(2600,210,.19,.54)
      }
      if(a.life<this.lastLife&&!a.crashed){
        if(a.impact===2)this.tone(66,29,.125,.55)
        const side=a.hitPart==='port'?-.69:a.hitPart==='starboard'?.69:0
        this.burst(3280,445,.142,.12,side)
        this.burst(1450,175,a.impact===2?.33:.152,a.impact===2?.74:.23,side)
        this.burst(550,130,.142,.22,side,.031)
      }
      if(a.rockets<this.rockets){
        const m=missiles[a.missile]
        this.burst(3400,170,.21,m.flight/116);this.tone(152,47,.041,.411)
        if(m.cost===2)this.tone(171,460,.041,.72)
        if(a.missile==='pulse')this.tone(1400,270,.037,.62)
      }
      if(a.flares<this.flares)this.burst(3570,920,.112,.45)
      if(a.lock===missiles[a.missile].lock&&this.lock<missiles[a.missile].lock)this.tone(680,958,.038,.13,0,0,.047)
      // The cockpit owns all spoken alerts and their matching beeps.
      // Only a brief early indication precedes the confirmed states.
      if(building&&!this.building&&!callout&&t-this.lastWarn>.55){
        this.tone(557,462,.036,.094)
        this.lastWarn=t
      }
    }
    this.building=building
    this.lastTouch=a.touchAge;this.lastAltitude=a.y;this.lastBoost=a.boosting;this.lastStall=a.stall
    this.channel=a.channel;this.overheat=a.overheat;this.drain=a.drain
    this.rockets=a.rockets;this.flares=a.flares;this.lock=a.lock
    this.lastEvade=a.evadeAge;this.heavyHits=a.rocketHits
    this.lastId=id;this.lastTick=s.tick;this.lastLife=a.life
    this.shots=a.shots;this.hits=a.hits
  }
}
