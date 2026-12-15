import {Music,type MusicStatus} from './music.ts'
import {CockpitAudio,type AlertStatus} from './cockpitAudio.ts'
import type {AlertCue,CockpitIndicators} from './cockpitAlerts.ts'
import type {LocalSong} from './localMusic.ts'
import {defaultMix,type AudioMix} from './score.ts'
import {fleet} from './fleet.ts'
import {noiseStream} from './audioDsp.ts'
import {engineBed,motorMix,windBed} from './engineAudio.ts'
import {guns,missiles} from './catalog.ts'
import {clamp,type Match,type Slot} from './core.ts'
import {crossing} from './terrain.ts'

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
  private enabled=true
  private mix={...defaultMix}
  private local?:LocalSong
  private idleTimer=0
  private sfx?:GainNode
  private music?:Music
  private cockpit?:CockpitAudio
  musicStatus:(state:MusicStatus)=>void=()=>{}
  alertStatus:(state:AlertStatus)=>void=()=>{}
  private random=noiseStream(799)
  private tones=new Map<AudioScheduledSourceNode,GainNode>()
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
  configure(mix:AudioMix,local?:LocalSong){
    if(!mix.sfx||mix.voice!==this.mix.voice)this.cockpit?.stop()
    this.mix={...mix};this.local=local
    this.music?.configure(mix.track,mix.music,local)
    this.effectVolume()
  }
  private effectVolume(){
    if(this.sfx&&this.ctx)this.sfx.gain.setTargetAtTime(this.enabled?this.mix.sfx/100:0,this.ctx.currentTime,.018)
  }
  power(on:boolean){
    this.enabled=on
    if(!on)this.mute()
    this.effectVolume()
  }
  preview(){
    if(!this.enabled||!this.mix.music||this.mix.track==='off')return
    this.cockpit?.stop()
    this.kick(false)
    if(!this.music){this.musicStatus('unavailable');return}
    this.music.preview()
  }
  previewAlert(cue:AlertCue){
    if(!this.enabled||!this.mix.sfx)return
    this.music?.stop()
    this.kick(false)
    if(!this.cockpit){this.alertStatus('unavailable');return}
    this.cockpit.preview(cue,this.mix.voice)
  }
  stopPreview(){this.music?.stop();this.cockpit?.stop()}
  private rest(){
    const c=this.ctx
    if(!c||typeof window.setTimeout!=='function')return
    if(this.idleTimer)window.clearTimeout(this.idleTimer)
    this.idleTimer=window.setTimeout(()=>{
      this.idleTimer=0
      if(this.lastTick<0&&!this.music?.playing&&!this.cockpit?.playing&&c.state==='running')void c.suspend().catch(()=>{})
    },1700)
  }
  private wake(){
    if(this.idleTimer){window.clearTimeout(this.idleTimer);this.idleTimer=0}
    const c=this.ctx
    if(c&&c.state!=='running')void c.resume().catch(()=>{
      if(this.music?.playing){this.mute();this.musicStatus('unavailable')}
      else if(this.cockpit?.playing){this.mute();this.alertStatus('unavailable')}
    })
  }
  kick(flight=true){
    if(!this.enabled)return
    if(!this.ctx){
      if(!window.AudioContext)return
      let c:AudioContext
      try{c=new AudioContext()}catch{return}
      this.ctx=c
      const bus=this.bus=c.createDynamicsCompressor()
      bus.threshold.value=-12;bus.knee.value=14;bus.ratio.value=4.5;bus.attack.value=.004;bus.release.value=.19
      bus.connect(c.destination)
      const sfx=this.sfx=c.createGain()
      sfx.gain.value=this.mix.sfx/100;sfx.connect(bus)
      this.music=new Music(c,bus,status=>{
        if(this.lastTick<0&&(status==='idle'||status==='unavailable'))this.rest()
        this.musicStatus(status)
      })
      this.music.configure(this.mix.track,this.mix.music,this.local)
      this.cockpit=new CockpitAudio(c,sfx,status=>{
        if(this.lastTick<0&&(status==='idle'||status==='fallback'))this.rest()
        this.alertStatus(status)
      })
      this.events=c.createGain();this.events.connect(sfx)
    }
    this.wake()
    // A menu audition need not synthesize or run continuous flight beds.
    if(flight&&this.mix.sfx)this.cockpit?.prepare(this.mix.voice)
    if(flight&&!this.engine)this.buildBeds(this.ctx,this.sfx!)
    if(this.lastTick<0)this.rest()
  }
  private buildBeds(c:AudioContext,sfx:GainNode){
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
    whine.type='triangle';tint.gain.value=.115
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
    this.air=layer(.91);this.pass=layer(1.45);this.strain=layer(1.4);this.tail=layer(.52)
    const tone=c.createOscillator(),amp=c.createGain()
    tone.setPeriodicWave(c.createPeriodicWave(new Float32Array(5),new Float32Array([0,1,.32,.114,.059])))
    tone.frequency.value=345;amp.gain.value=0
    tone.connect(amp).connect(sfx);tone.start();this.turbine={tone,volume:amp}
  }
  private playOnce(src:AudioScheduledSourceNode,amp:GainNode,pan:number,events:boolean,end:number){
    const out=events?this.events!:this.sfx!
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
    if(!this.enabled||!this.mix.sfx||!c||c.state!=='running')return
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
    if(!this.enabled||!this.mix.sfx||!c||!this.buffer||c.state!=='running')return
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
  explosion(){
    this.burst(3900,90,.58,1.54);this.tone(98,27,.159,.92,0,0,.194)
    this.burst(570,88,.66,1.73,-.22,.055)
    this.burst(397,95,.45,1.31,.21,.249)
    this.tone(72,38,.078,1.16,-.25,.116,.27)
    this.burst(1530,93,.32,1.33,.34,.154)
  }
  private hush(t:number){
    this.cockpit?.stop()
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
    this.lastTick=-1;this.music?.stop()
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
    if(!c||!this.enabled)return
    if(this.lastTick<0)this.wake()
    if(!this.engine)this.buildBeds(c,this.sfx!)
    const t=c.currentTime,a=s.p[id],b=s.p[1-id]
    if(id!==this.lastId||s.tick<this.lastTick)this.hush(t)
    const threat=!s.free&&b.flight>0&&!b.diverted
    const piloting=this.mix.sfx>0&&a.life>0&&s.winner===null
    const callout=this.cockpit?.flight(piloting?indicators:undefined,this.mix.voice)
    const duck=this.mix.sfx>0&&(callout||threat||a.hitAge<.55||a.touchAge<.42||a.stall>.44||s.winner!==null)
    this.music?.flight(duck)
    const m=motorMix(a,inside),wobble=Math.sin(s.tick*.81)*a.engine
    this.events!.gain.setTargetAtTime(inside?.58:.91,t,.03)
    const alive=a.life>0
    const frame=s.tick/60
    const pressure=1+.046*Math.sin(frame*9.2)+.032*Math.sin(frame*15.1)
    const sputter=a.engine*(.1*Math.sin(frame*25)+.06*Math.sin(frame*56))
    this.master!.gain.setTargetAtTime(alive?m.roar*(1+sputter)*((threat||callout) ? .694 : 1):0,t,alive?.116:.28)
    this.engine!.playbackRate.setTargetAtTime(m.rate,t,.22)
    this.exhaust!.frequency.setTargetAtTime(m.lowpass,t,.098)
    this.breeze!.gain.setTargetAtTime(m.wind*(alive?((threat||callout) ? .7 : 1):.14),t,.114)
    this.wind!.frequency.setTargetAtTime(m.rush,t,.105)
    this.turbine!.tone.frequency.setTargetAtTime(m.pitch+wobble*54,t,.271)
    this.turbine!.volume.gain.setTargetAtTime(alive?m.whistle*pressure:0,t,.15)
    this.tail!.eq.frequency.setTargetAtTime(m.burner,t,.15)
    this.tail!.volume.gain.setTargetAtTime(alive?m.heat*pressure:0,t,.059)
    this.strain!.eq.frequency.setTargetAtTime(149+68*a.load+48*a.wing,t,.064)
    this.strain!.volume.gain.setTargetAtTime((alive?m.strain:0)*(1+.31*Math.sin(42*frame)+.18*Math.sin(62*frame)),t,.026)
    this.strain!.stereo.pan.setTargetAtTime(m.buffetPan,t,.05)
    const pass=passMix(s,id)
    this.pass!.eq.frequency.setTargetAtTime(pass.frequency,t,.014)
    this.pass!.volume.gain.setTargetAtTime(pass.volume*(inside?.49:1),t,pass.volume?.009:.048)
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
        this.tone(188,66,.085,.21);this.burst(5120,730,.17,.78)
      }
      if(a.drain&&!this.drain)this.tone(540,71,.053,.67)
      if(a.shots>this.shots){
        const pitch=guns[a.gun].tone
        this.tone(pitch,41,a.gun==='stream'?.064:.11,a.gun==='heavy'?.22:.1)
        this.burst(pitch*20,150,a.gun==='stream'?.13:.21,a.gun==='heavy'?.26:.135)
        this.burst(5900,970,a.gun==='pod'?.16:.066,.042)
        if(a.gun==='heavy'||a.gun==='pod')this.burst(520,77,.27,.35)
      }
      if(a.hits>this.hits)this.burst(3900,1370,.082,.13)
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
        this.burst(6840,605,.185,.101,side)
        this.tone(110,37,.045,.21,side);this.burst(1850,273,a.impact===2?.4:.145,a.impact===2?.74:.16,side)
        this.tone(624,382,.031,.134,side,.01)
      }
      if(a.rockets<this.rockets){
        const m=missiles[a.missile]
        this.burst(6400,170,.27,m.flight/116);this.tone(152,47,.061,.411)
        if(m.cost===2)this.tone(171,460,.041,.72)
        if(a.missile==='pulse')this.tone(1400,270,.037,.62)
      }
      if(a.flares<this.flares)this.burst(7000,1520,.145,.45)
      if(a.lock===missiles[a.missile].lock&&this.lock<missiles[a.missile].lock)this.tone(855,1380,.058,.16,0,0,.061)
    }
    this.lastTouch=a.touchAge;this.lastAltitude=a.y;this.lastBoost=a.boosting;this.lastStall=a.stall
    this.channel=a.channel;this.overheat=a.overheat;this.drain=a.drain
    this.rockets=a.rockets;this.flares=a.flares;this.lock=a.lock
    this.lastEvade=a.evadeAge;this.heavyHits=a.rocketHits
    this.lastId=id;this.lastTick=s.tick;this.lastLife=a.life
    this.shots=a.shots;this.hits=a.hits
  }
}
