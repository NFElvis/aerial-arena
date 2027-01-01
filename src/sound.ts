import {fleet} from './fleet.ts'
import {engineBed,motorMix,recording,windBed} from './engineAudio.ts'
import {missiles} from './catalog.ts'
import {effectRate,effectSample,type Effect} from './impactAudio.ts'
import {BeamSound,RotarySound,shotGroup,departureCues,launchCues,type Cue} from './weaponMix.ts'
import {contactTake,recentContact,strikeCues} from './strikeAudio.ts'
import {mixDefaults,outputGraph,type Group} from './mixer.ts'
import {clamp,type Match,type Slot} from './core.ts'
import {inSight} from './sight.ts'
import {crossing,ground} from './terrain.ts'
import type {VoiceClips} from './localCockpitVoices.ts'
import {CockpitAudio,type AlertStatus} from './cockpitAudio.ts'
import {inbound} from './e6/inbound.ts'
import {isE6,missiles as trialMissiles} from './e6/weapons.ts'
import {warningBand} from './warning.ts'
import {LibraryPlayer} from './localPlayback.ts'
import type {AlertCue,CockpitIndicators,VoiceLanguage} from './cockpitAlerts.ts'

declare const EFFECT_WORKER:string

// Wind rush is continuous, including while scrubbing or switching sides.
// Longitudinal movement sets the pitch, lateral position sets stereo pan.
export function airMix(s:Match,id:Slot){
  const a=s.p[id],b=s.p[1-id]
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z
  const range=Math.max(1,Math.hypot(dx,dy,dz))
  const vx=b.vx-a.vx,vy=b.vy-a.vy,vz=b.vz-a.vz
  const speed=Math.hypot(vx,vy,vz)
  const near=s.free||range>=470||!inSight(a,b)?0:clamp(1-range/470,0,1)**2*clamp(speed/330,0,1)
  const side=clamp((dx*Math.cos(a.yaw)-dz*Math.sin(a.yaw))/range)
  const approach=clamp(-(vx*dx+vy*dy+vz*dz)/(range*390))
  const under=a.map==='coast'&&a.x>crossing.left&&a.x<crossing.right&&a.y<crossing.deck?
    clamp(1-Math.abs(a.z-crossing.z)/162,0,1)**2:0
  const floor=ground(a.x,a.z,a.map)
  const skim=clamp(1-(a.y-floor)/130,0,1)*clamp((a.speed-145)/175,0,1)
  const overRock=floor>1||a.map==='canyon'
  return {volume:.26*near+.23*under+(overRock?.118:.078)*skim,
    flyby:near*(.31+.12*b.surge)*(1-.27*b.engine),
    flybyRate:(1+.35*approach)*(.82+.18*fleet[b.jet].voice),
    pan:side*clamp(near*4,0,1),frequency:near>.045?650+approach*375:235+(overRock?112:231)*skim+390*under}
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
    const heavy=item.kind==='chaser',reach=heavy?(item.modern?430:220):116
    if(distance>=reach)continue
    const loudness=(1-distance/reach)**1.35*(heavy?(item.modern?.38:.32):.128)
    if(loudness<=volume)continue
    const sweep=(dx*item.dx+dy*item.dy+dz*item.dz)/distance
    pan=clamp(1.8*(dx*Math.cos(a.yaw)-dz*Math.sin(a.yaw))/distance)
    volume=loudness
    frequency=(heavy?1210:2380)*(1-.49*clamp(sweep))
  }
  return {volume,pan,frequency}
}
type Layer={eq:BiquadFilterNode,volume:GainNode,stereo:StereoPannerNode}
type Motor={source:AudioBufferSourceNode,eq:BiquadFilterNode,volume:GainNode}
export class Sound{
  ctx?:AudioContext
  readonly library=new LibraryPlayer()
  readonly hangar=new LibraryPlayer()
  private cockpit?:CockpitAudio
  private localVoice:VoiceClips={}
  private language:VoiceLanguage='zh'
  alertStatus:(status:AlertStatus)=>void=()=>{}
  private idleTimer=0
  private replayEffects=false
  private get holdsReplayAudio(){return this.replayEffects&&this.levels.events>0}
  private output?:ReturnType<typeof outputGraph>
  private levels={...mixDefaults}
  private eventFilter?:BiquadFilterNode
  private lastLoad=0
  private nextFlex=0
  private nextContact=[0,0]
  private tones=new Map<AudioScheduledSourceNode,GainNode>()
  private rotary=new RotarySound()
  private beam=new BeamSound()
  private impacts=new Map<string,AudioBuffer>()
  private warming?:Promise<number>
  private passing?:{jet:AudioBufferSourceNode,pan:StereoPannerNode,level:GainNode,eq:BiquadFilterNode}
  private lastTouch=20
  private lastBoost=false
  private lastAltitude=0
  private lastStall=0
  master?:GainNode
  engine?:AudioBufferSourceNode
  events?:GainNode
  exhaust?:BiquadFilterNode
  breeze?:GainNode
  wind?:BiquadFilterNode
  air?:Layer
  pass?:Layer
  private turbine?:Motor
  private tail?:Motor
  private airSource?:AudioBufferSourceNode
  private windPan?:StereoPannerNode
  strain?:Layer
  rockets=0
  lock=0
  lastWarn=-1
  private building=false
  private warnedPieces=new Set<number>()
  flares=0
  shots=0
  podShots=0
  hits=0
  lastLife=100
  lastEvade=20
  heavyHits=0
  channel=0
  overheat=0
  drain=0
  lastId:Slot=0
  lastTick=-1
  setMix(group:Group,percent:number){
    if(!Number.isFinite(percent))return
    this.levels[group]=clamp(percent,0,100)
    if(!this.ctx||!this.output)return
    // A silent input may leave target smoothing idle until the next clip.
    // Give every fader an explicit end time, including exact zero.
    const gain=this.output.groups[group].gain,t=this.ctx.currentTime,v=gain.value
    if(group==='events'&&!this.levels.events){this.rotary.stop(t);this.beam.stop(t)}
    gain.cancelScheduledValues(t)
    gain.setValueAtTime(v,t)
    gain.linearRampToValueAtTime(this.levels[group]/100,t+.024)
    if(group==='events'&&this.replayEffects){
      if(this.holdsReplayAudio)this.wake(true)
      else this.rest()
    }
  }
  // The unified missions have their own AudioContext. Keep the recorded
  // clips and live preference source here, beside the hangar's preview.
  attachCockpit(ctx:BaseAudioContext,output:AudioNode){
    const player=new CockpitAudio(ctx,output,()=>{})
    let clips=this.localVoice,language=this.language
    player.setLocal(clips)
    void player.prepare(language)
    return {
      flight:(indicators:CockpitIndicators)=>{
        if(clips!==this.localVoice||language!==this.language){
          if(clips!==this.localVoice)player.setLocal(clips=this.localVoice)
          else player.stop()
          void player.prepare(language=this.language)
        }
        return player.flight(indicators,language)
      },
      stop:()=>player.stop()
    }
  }
  setLocalVoice(clips:VoiceClips){
    this.localVoice=clips
    this.cockpit?.setLocal(clips)
    void this.cockpit?.prepare(this.language)
  }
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
    if(this.idleTimer){window.clearTimeout(this.idleTimer);this.idleTimer=0}
    if(this.holdsReplayAudio)return
    this.idleTimer=window.setTimeout(()=>{
      this.idleTimer=0
      if(this.lastTick<0&&!this.holdsReplayAudio&&!this.cockpit?.playing&&c.state==='running'){
        if(this.library.playing||this.hangar.playing)this.rest()
        else void c.suspend().then(()=>{
          // A review may have started just as the idle suspend was queued.
          if(c===this.ctx&&(this.holdsReplayAudio||this.lastTick>=0))this.wake(this.holdsReplayAudio)
        }).catch(()=>{})
      }
    },1700)
  }
  private wake(replay=false){
    if(this.idleTimer){window.clearTimeout(this.idleTimer);this.idleTimer=0}
    const c=this.ctx
    if(c&&c.state!=='running'){
      const pending=c.resume()
      if(replay)void pending.then(()=>{
        // The idle check can have elapsed while a review resume was pending.
        if(c===this.ctx&&!this.holdsReplayAudio&&this.lastTick<0&&!this.idleTimer)this.rest()
      },()=>{})
      void pending.catch(()=>{
        if(this.cockpit?.playing){this.mute();this.alertStatus('unavailable')}
      })
    }
  }
  // Also used by the silent browser audit with an offline destination.
  connect(c:AudioContext,destination:AudioNode){
    this.ctx=c
    const output=this.output=outputGraph(c,destination)
    for(const key of Object.keys(this.levels) as Group[])output.groups[key].gain.value=this.levels[key]/100
    this.library.connect(c,output.music)
    this.hangar.connect(c,output.music)
    this.cockpit=new CockpitAudio(c,output.groups.alerts,status=>{
      if(this.lastTick<0&&(status==='idle'||status==='fallback'))this.rest()
      this.alertStatus(status)
    })
    this.cockpit.setLocal(this.localVoice)
    const filter=this.eventFilter=c.createBiquadFilter()
    filter.type='lowpass';filter.frequency.value=4250;filter.Q.value=.29
    this.events=c.createGain()
    this.events.connect(filter).connect(output.groups.events)
  }
  kick(flight=true){
    if(!this.ctx){
      if(!window.AudioContext)return
      let c:AudioContext
      try{c=new AudioContext()}catch{return}
      this.connect(c,c.destination)
    }
    this.wake()
    if(flight){
      void this.warmEffects()
      this.cockpit?.prepare(this.language)
      if(!this.engine)this.buildBeds(this.ctx!,this.output!.groups.flight)
    }
    if(this.lastTick<0)this.rest()
  }
  private cache(key:string,sample:Float32Array<ArrayBuffer>){
    const buffer=this.ctx!.createBuffer(1,sample.length,effectRate)
    buffer.copyToChannel(sample,0)
    this.impacts.set(key,buffer)
    return buffer
  }
  // Start once during flight loading. Generating synchronously is still
  // possible for early clicks and when offline pages disallow blob workers.
  warmEffects(){
    if(!this.ctx||typeof EFFECT_WORKER==='undefined'||typeof Worker==='undefined')return Promise.resolve(0)
    return this.warming??=new Promise<number>(resolve=>{
      const url=URL.createObjectURL(new Blob([EFFECT_WORKER],{type:'text/javascript'}))
      let worker:Worker|undefined
      const done=()=>{
        worker?.terminate();URL.revokeObjectURL(url)
        resolve(this.impacts.size)
      }
      try{
        worker=new Worker(url)
        worker.onerror=done
        worker.onmessage=({data})=>{
          if(!data){done();return}
          if(!this.impacts.has(data.key))this.cache(data.key,data.sample)
        }
      }catch{done()}
    })
  }
  private buildBeds(c:AudioContext,sfx:GainNode){
    const gain=this.master=c.createGain()
    gain.gain.value=0;gain.connect(sfx)
    const o=this.engine=c.createBufferSource(),bed=c.createBuffer(2,Math.round(32000*4.75),32000)
    for(let j=0;j<2;j++)bed.copyToChannel(engineBed(bed.sampleRate,j),j)
    const exhaust=this.exhaust=c.createBiquadFilter()
    exhaust.type='lowpass';exhaust.Q.value=.46
    o.buffer=bed;o.loop=true;o.connect(exhaust).connect(gain);o.start()
    const turbine=recording(c,'turbine'),hot=recording(c,'exhaust')
    const loop=(buffer:AudioBuffer,offset=0)=>{
      const source=c.createBufferSource()
      source.buffer=buffer;source.loop=true;source.start(0,offset)
      return source
    }
    const motor=(buffer:AudioBuffer):Motor=>{
      const source=loop(buffer),eq=c.createBiquadFilter(),volume=c.createGain()
      eq.type='lowpass';eq.Q.value=.34;volume.gain.value=0
      source.connect(eq).connect(volume).connect(sfx)
      return {source,eq,volume}
    }
    this.turbine=motor(turbine);this.tail=motor(hot)
    // Reuse the recording, with an independent speed, position and phase.
    const jet=loop(turbine,4.705),pan=c.createStereoPanner(),level=c.createGain(),eq=c.createBiquadFilter()
    level.gain.value=0;eq.type='lowpass';eq.Q.value=.38
    jet.connect(eq).connect(pan).connect(level).connect(sfx)
    this.passing={jet,pan,level,eq}
    const noise=c.createBuffer(2,3*32000,32000)
    for(let j=0;j<2;j++)noise.copyToChannel(windBed(noise.sampleRate,j),j)
    const src=this.airSource=loop(noise)
    const filter=this.wind=c.createBiquadFilter();filter.type='lowpass';filter.frequency.value=700
    const breeze=this.breeze=c.createGain(),windPan=this.windPan=c.createStereoPanner()
    breeze.gain.value=0;src.connect(filter).connect(windPan).connect(breeze).connect(sfx)
    const layer=(quality:number,offset:number)=>{
      const eq=c.createBiquadFilter(),volume=c.createGain(),stereo=c.createStereoPanner()
      eq.type='bandpass';eq.Q.value=quality;volume.gain.value=0
      loop(noise,offset).connect(eq).connect(stereo).connect(volume).connect(sfx)
      return {eq,volume,stereo}
    }
    this.air=layer(.81,.535);this.pass=layer(.94,1.134);this.strain=layer(1.15,2.081)
  }
  private playOnce(src:AudioScheduledSourceNode,amp:GainNode,pan:number,end:number,alert=false){
    const out=alert?this.output!.groups.alerts:this.events!
    const stereo=pan?this.ctx!.createStereoPanner():undefined
    if(stereo){
      stereo.pan.value=clamp(pan)
      amp.connect(stereo).connect(out)
    }else amp.connect(out)
    this.tones.set(src,amp)
    src.onended=()=>{this.tones.delete(src);src.disconnect();amp.disconnect();stereo?.disconnect()}
    src.stop(end)
  }
  private tone(freq:number,end:number,vol:number,duration:number,alert=false,pan=0){
    const c=this.ctx
    if(!c||c.state!=='running'||!this.levels[alert?'alerts':'events'])return
    const o=c.createOscillator(),amp=c.createGain(),t=c.currentTime
    o.type='sine';o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(end,t+duration)
    amp.gain.setValueAtTime(0,t);amp.gain.linearRampToValueAtTime(vol,t+.012)
    amp.gain.exponentialRampToValueAtTime(.0001,t+duration)
    o.connect(amp);o.start(t);this.playOnce(o,amp,pan,t+duration+.006,alert)
  }
  private sample(kind:Effect,take:number){
    const key=kind+take
    return this.impacts.get(key)??this.cache(key,effectSample(kind,take))
  }
  private playCues(cues:Cue[]){
    for(const e of cues)this.emit(e.kind,e.take,e.pan,e.rate,e.level,e.delay)
  }
  private emit(kind:Effect,take:number,pan=0,rate=1,level=1,delay=0){
    const c=this.ctx
    if(!c||c.state!=='running'||!this.levels.events)return
    const buffer=this.sample(kind,take)
    const src=c.createBufferSource(),amp=c.createGain(),at=c.currentTime+delay
    src.buffer=buffer;src.playbackRate.value=rate
    amp.gain.value=0;amp.gain.setValueAtTime(level,at)
    src.connect(amp);src.start(at)
    this.playOnce(src,amp,pan,at+buffer.duration/rate+.006)
  }
  click(){
    this.emit('latch',0,0,1,.73)
  }
  broadcastCue(phase:'intro'|'score'){
    // Short, low register station ident through the existing events bus.
    // Never opens an audio device, touches music gain or uses a voice alert.
    if(!this.ctx||this.ctx.state!=='running'||!this.levels.events)return
    this.emit('rush',2,phase==='intro'?-.3:.23,.9,.27)
    this.tone(phase==='intro'?149:98,73,.11,.54)
    this.tone(220,phase==='intro'?147:220,.048,.42,false,.14)
    if(phase==='score')this.tone(330,330,.035,.73,false,-.21)
  }
  finalImpact(s:Match){
    if(s.winner===null||s.winner===2||s.reason!=='战机被击毁')return
    const h=recentContact(s,s.winner,s.tick-1)
    if(!h?.part)return
    const cues=strikeCues({part:h.part,side:h.side,power:h.power!,heavy:false,graze:!!h.splash,finishing:true},
      contactTake(h.id),false,0,false)
    this.playCues(cues)
  }
  finale(kind:import('./aftermath.ts').Fate|'departure'|'tear',ignition=false,side=1){
    // All delays here are short reflections of a marker already reached.
    // A later structural break has its own marker so seeking cannot cue it.
    if(kind==='tear'){
      this.emit('shear',3,.39*side,.78,.91)
      this.emit('panel',2,-.21*side,.71,.58,.051)
      this.emit('vent',2,.61*side,.89,.52,.083)
      return
    }
    if(ignition){
      const split=kind==='breakup',burn=kind==='burn'
      const take=split?3:burn?0:kind==='wing'?1:2
      this.emit('shock',take,.07*side,split?.86:burn?.92:1.04,split?1:.88)
      this.emit('fire',take,.24*side,split?1.2:burn?.86:.98,split?.78:1.04,.024)
      this.emit('rush',1,-.23*side,.76,.57,.09)
      if(split)this.emit('shock',2,-.28*side,.78,.57,.17)
      if(burn)this.emit('motor',1,.17*side,.78,.67,.16)
      return
    }
    if(kind==='breakup'||kind==='ground'){this.explosion();return}
    if(kind==='pass'||kind==='departure'){
      this.emit('rush',kind==='pass'?2:1,-.22,kind==='pass'?.81:1.08,.72)
      this.emit('vent',0,.23,1,.42,.12)
      return
    }
    this.emit(kind==='burn'?'motor':'panel',1,.13,.85,.92)
    this.emit('flex',0,-.16,kind==='wing'?.71:.94,kind==='glide'?.43:.78,.056)
    if(kind==='wing'||kind==='burn')this.emit('rush',1,0,.77,.59,.14)
  }
  explosion(){
    this.emit('shock',0)
    this.emit('rush',1,-.24,.72,.8,.07)
    this.emit('shock',2,.26,.84,.49,.19)
  }
  private hush(t:number){
    this.rotary.stop(t)
    this.beam.stop(t)
    this.warnedPieces.clear()
    this.cockpit?.stop()
    this.building=false;this.lastWarn=-1;this.nextFlex=0;this.nextContact.fill(0)
    // Pause, seek and global mute also fade scheduled warnings, not just
    // the continuous beds. A new UI click can still play after pause.
    for(const [src,gain] of this.tones){
      const value=gain.gain.value
      gain.gain.cancelScheduledValues(t);gain.gain.setValueAtTime(value,t)
      gain.gain.linearRampToValueAtTime(0,t+.018);src.stop(t+.02)
    }
    this.tones.clear()
  }
  // Automatic and manual non-timed endings share the same effect markers.
  // The score screen may carry music, but has no markers of its own.
  presentEnding(audible:boolean,paused:boolean,modal:string,plan?:{timed:boolean}){
    const playing=!!plan&&!paused&&!modal
    this.endScene(audible&&(playing||modal==='finish'),playing&&!plan.timed)
  }
  private carryMusic=false
  // End of simulation and end of presentation are separate events. An
  // already running track can outlive the flight sounds and the results UI.
  endScene(active:boolean,playingReview=false){
    this.replayEffects=active&&playingReview
    if(this.library.waiting||this.library.playing&&!this.library.previewing)this.carryMusic=true
    if(!active||!this.carryMusic)this.library.stop()
    else if(!this.library.playing&&this.ctx){
      this.wake()
      this.library.flight()
    }
    this.stopEffects()
    // Reviews have no flight ticks. Wake only an already unlocked context.
    if(this.holdsReplayAudio)this.wake(true)
  }
  mute(){
    this.replayEffects=false
    this.carryMusic=false
    this.library.stop()
    this.stopEffects()
  }
  private stopEffects(){
    this.lastTick=-1
    this.hangar.stop()
    if(!this.ctx)return
    const t=this.ctx.currentTime
    this.hush(t);this.rest()
    if(!this.engine)return
    for(const fader of [this.master!,this.breeze!,this.strain!.volume,this.turbine!.volume,
      this.passing!.level,this.air!.volume,this.pass!.volume,this.tail!.volume])
      fader.gain.setTargetAtTime(0,t,.015)
  }
  step(s:Match,id:Slot,inside=false,indicators?:CockpitIndicators,history?:Match[]){
    this.replayEffects=false
    this.carryMusic=false
    const c=this.ctx
    if(!c)return
    if(this.lastTick<0)this.wake()
    if(!this.engine)this.buildBeds(c,this.output!.groups.flight)
    const t=c.currentTime,a=s.p[id]
    const trial=isE6(a)
    if(id!==this.lastId||s.tick<this.lastTick||this.lastTick>=0&&s.tick-this.lastTick>=25)this.hush(t)
    const live=a.life>0&&s.winner===null&&this.levels.alerts>0?indicators:undefined
    const callout=this.cockpit?.flight(live,this.language)
    const quiet=callout
    this.library.flight()
    const building=live?.alert.stage==='building'
    const threat=live?.incoming?live.alert.threat??inbound(s,id):undefined
    if(!threat)this.warnedPieces.clear()
    const m=motorMix(a,inside),alive=a.life>0
    this.events!.gain.setTargetAtTime((inside?.67:.88)*(quiet?.84:1),t,.034)
    this.eventFilter!.frequency.setTargetAtTime(inside?1370:4720,t,.051)
    const frame=s.tick/60
    const pressure=1+.028*Math.sin(frame*9.2)+.017*Math.sin(frame*15.1)
    const sputter=a.engine*(.115*Math.sin(frame*25+.8*Math.sin(frame*7))+.073*Math.sin(frame*49))
    this.master!.gain.setTargetAtTime(alive?m.roar*(1+sputter)*(quiet?.86:1):0,t,alive?.116:.28)
    this.engine!.playbackRate.setTargetAtTime(m.rate,t,.22)
    this.exhaust!.frequency.setTargetAtTime(m.lowpass,t,.098)
    this.breeze!.gain.setTargetAtTime(m.wind*(alive?(quiet?.85:1):.14),t,.114)
    this.wind!.frequency.setTargetAtTime(m.rush,t,.105)
    this.airSource!.playbackRate.setTargetAtTime(m.windRate,t,.16)
    this.windPan!.pan.setTargetAtTime(m.windPan,t,.105)
    const fan=this.turbine!,tail=this.tail!
    fan.source.playbackRate.setTargetAtTime(m.spool*(1+sputter*.17),t,m.spool>fan.source.playbackRate.value?.29:.48)
    fan.volume.gain.setTargetAtTime(alive?m.turbine*pressure*(quiet?.84:1):0,t,.17)
    fan.eq.frequency.setTargetAtTime(m.turbineCutoff,t,.14)
    tail.source.playbackRate.setTargetAtTime(.75+.28*a.surge,t,.23)
    tail.eq.frequency.setTargetAtTime(m.burner,t,.15)
    tail.volume.gain.setTargetAtTime(alive?m.heat*pressure*(quiet?.83:1):0,t,.077)
    this.strain!.eq.frequency.setTargetAtTime(149+68*a.load+48*a.wing,t,.064)
    this.strain!.volume.gain.setTargetAtTime((alive?m.strain:0)*(quiet?.82:1)*(1+.21*Math.sin(42*frame)+.11*Math.sin(62*frame)),t,.044)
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
    close.level.gain.setTargetAtTime(mix.flyby*(inside?.61:1),t,.044)
    close.eq.frequency.setTargetAtTime((inside?907:2130)*mix.flybyRate,t,.058)
    close.pan.pan.setTargetAtTime(mix.pan,t,.024)
    if(id===this.lastId&&this.lastTick>=0&&s.tick>this.lastTick&&s.tick-this.lastTick<25){
      const take=s.tick%4
      if(!this.lastBoost&&a.boosting)this.emit('surge',take,0,1,.88)
      if(this.lastBoost&&!a.boosting&&a.surge>.41)this.emit('vent',take,0,.86,.75)
      const strain=this.lastLoad<.7&&a.load>=.7,stall=this.lastStall<.29&&a.stall>=.29
      if((strain||stall)&&t>=this.nextFlex){
        this.emit('flex',take,m.buffetPan,stall?.75:1,inside?1:.73)
        this.nextFlex=t+.68
      }
      if(a.touchAge<this.lastTouch&&this.lastTouch>.24){
        this.emit('shell',take,mix.pan,.89)
        this.emit('panel',take,-mix.pan,.86,.53,.052)
      }
      if(s.free&&(a.respawned||a.y-this.lastAltitude>Math.max(145,(s.tick-this.lastTick)*9))){
        this.emit('shock',take,0,1.12,.9)
        this.emit('shell',take,.26,.8,.76,.024)
      }
      if(!this.channel&&a.channel)this.tone(613,740,.024,.11)
      if(this.channel&&!a.channel&&a.flight)this.tone(610,421,.025,.14)
      if(a.overheat&&!this.overheat){
        this.emit('latch',take)
        this.emit('vent',take,0,.79,.66,.036)
      }
      if(a.drain&&!this.drain)this.emit('latch',take,0,.72)
      if(this.levels.events&&c.state==='running'){
        this.beam.update(c,this.events!,()=>this.sample('beam',0),s,id,inside)
        const cues=shotGroup(s,id,this.lastTick,this.shots,inside,history,this.podShots)
        this.playCues(cues)
        const coast=this.rotary.update(c,this.events!,()=>this.sample('rotary',0),a,s.tick,cues.some(e=>e.kind==='stream'),inside)
        if(coast>0)this.emit('brake',take,.06,.78+.23*coast,.43+.84*coast)
        for(const owner of [0,1] as const){
          const received=id!==owner
          if(received?a.life>=this.lastLife||a.crashed:a.hits<=this.hits&&a.rocketHits<=this.heavyHits)continue
          const hit=recentContact(s,owner,this.lastTick,history)
          if(!hit?.part){
            // Standalone older clips and airframe collisions can lack an
            // individual projectile. A collision already has a contact cue.
            if(received&&s.collision?.tick!==s.tick&&t>=this.nextContact[owner]){
              this.playCues(strikeCues({part:a.hitPart,power:this.lastLife-a.life,side:0,
                heavy:a.impact===2,graze:false},take,true,0,inside))
              this.nextContact[owner]=t+.09
            }
            continue
          }
          const heavy=hit.kind==='chaser',beam=trial&&hit.gun==='laser'
          if(!heavy&&t<this.nextContact[owner])continue
          const repeated=this.nextContact[owner]>0&&t<this.nextContact[owner]+.105
          this.playCues(strikeCues({part:hit.part,power:hit.power!,side:hit.side,heavy,beam,repeated,
            graze:!!hit.splash},contactTake(hit.id),received,mix.pan,inside))
          this.nextContact[owner]=t+(heavy?.115:beam?.112:.044)
        }
      }
      if(a.evadeAge<this.lastEvade&&a.evadeKind===1)this.emit('rush',take,mix.pan,1.36,.85)
      if(trial){
        if(this.levels.events&&c.state==='running')this.playCues(launchCues(s,id,this.lastTick,inside,history))
      }else if(a.rockets<this.rockets){
        // The two beats may straddle a dropped frame. Keep both wing cues.
        if(history&&s.tick-this.lastTick>1&&this.rockets-a.rockets===2&&a.pack){
          for(let j=this.lastTick+1;j<=s.tick;j++){
            const p=history[j]?.p[id]
            if(p?.departure===j){
              const cues=departureCues(p,j%4,inside)
              if(!p.salvo)for(const cue of cues)cue.delay+=.055
              this.playCues(cues)
            }
          }
        }else this.playCues(departureCues(a,take,inside))
      }
      if(a.flares<this.flares)this.emit('vent',take,0,1.2)
      const lock=(trial?trialMissiles:missiles)[a.missile].lock
      if(a.lock===lock&&this.lock<lock)this.tone(680,842,.029,.135)
      // One soft directional cue at the red arc, including the second
      // member of a pair. Rewinding and spectator mode are silent here.
      if(threat&&warningBand(threat.time,threat.piece.card,a,s.tick-threat.piece.born)==='break'&&!this.warnedPieces.has(threat.piece.id)){
        const p=threat.piece
        const side=((p.x-a.x)*Math.cos(a.yaw)-(p.z-a.z)*Math.sin(a.yaw))/Math.max(1,threat.range)
        if(!live?.['pull-up'])this.tone(1080,620,callout?.017:.032,.115,true,.65*clamp(side*2))
        this.warnedPieces.add(p.id)
      }
      // The cockpit owns all spoken alerts and their matching beeps.
      // Only a brief early indication precedes the confirmed states.
      if(building&&!this.building&&!callout&&t-this.lastWarn>.55){
        this.tone(557,462,.025,.105,true)
        this.lastWarn=t
      }
    }
    this.building=building;this.lastLoad=a.load
    this.lastTouch=a.touchAge;this.lastAltitude=a.y;this.lastBoost=a.boosting;this.lastStall=a.stall
    this.channel=a.channel;this.overheat=a.overheat;this.drain=a.drain
    this.rockets=a.rockets;this.flares=a.flares;this.lock=a.lock
    this.lastEvade=a.evadeAge;this.heavyHits=a.rocketHits
    this.lastId=id;this.lastTick=s.tick;this.lastLife=a.life
    this.shots=a.shots;this.podShots=a.podShots??0;this.hits=a.hits
  }
}
