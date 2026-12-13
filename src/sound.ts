import {engineBed,motorMix} from './engineAudio.ts'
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
  strain?:{eq:BiquadFilterNode,volume:GainNode}
  buffer?:AudioBuffer
  rockets=0
  lock=0
  lastWarn=-1
  incoming=false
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
  kick(){
    if(this.ctx){void this.ctx.resume().catch(()=>{});return}
    if(!window.AudioContext)return
    const c=this.ctx=new AudioContext()
    const bus=this.bus=c.createDynamicsCompressor()
    bus.threshold.value=-12;bus.knee.value=14;bus.ratio.value=4.5;bus.attack.value=.004;bus.release.value=.19
    bus.connect(c.destination)
    this.events=c.createGain();this.events.connect(bus)
    const gain=this.master=c.createGain()
    gain.gain.value=0;gain.connect(bus)
    const o=this.engine=c.createBufferSource(),bed=c.createBuffer(2,Math.round(32000*4.75),32000)
    for(let j=0;j<2;j++)bed.copyToChannel(engineBed(bed.sampleRate,j),j)
    const exhaust=this.exhaust=c.createBiquadFilter()
    exhaust.type='lowpass';exhaust.Q.value=.46
    o.buffer=bed;o.loop=true;o.connect(exhaust).connect(gain);o.start()
    const noise=this.buffer=c.createBuffer(1,3*c.sampleRate,c.sampleRate)
    const data=noise.getChannelData(0)
    for(let j=0;j<data.length;j++)data[j]=Math.random()*2-1
    const src=c.createBufferSource();src.buffer=noise;src.loop=true
    const filter=this.wind=c.createBiquadFilter();filter.type='lowpass';filter.frequency.value=700
    const breeze=this.breeze=c.createGain()
    breeze.gain.value=0;src.connect(filter).connect(breeze).connect(bus);src.start()
    const layer=(quality:number)=>{
      const eq=c.createBiquadFilter(),volume=c.createGain(),stereo=c.createStereoPanner()
      eq.type='bandpass';eq.Q.value=quality;volume.gain.value=0
      src.connect(eq).connect(stereo).connect(volume).connect(bus)
      return {eq,volume,stereo}
    }
    this.air=layer(.91);this.pass=layer(1.45)
    const tone=c.createOscillator(),level=c.createGain()
    tone.type='sine';tone.frequency.value=345;level.gain.value=0
    tone.connect(level).connect(bus);tone.start();this.turbine={tone,volume:level}
    const eq=c.createBiquadFilter(),volume=c.createGain()
    eq.type='bandpass';eq.Q.value=1.4;volume.gain.value=0
    src.connect(eq).connect(volume).connect(bus)
    this.strain={eq,volume}
  }
  tone(freq:number,end:number,vol:number,duration:number){
    const c=this.ctx
    if(!c || c.state!=='running')return
    const o=c.createOscillator(),amp=c.createGain(),t=c.currentTime
    o.type='sine';o.frequency.value=freq;o.frequency.exponentialRampToValueAtTime(end,t+duration)
    amp.gain.setValueAtTime(.0001,t);amp.gain.exponentialRampToValueAtTime(vol,t+.004);amp.gain.exponentialRampToValueAtTime(.0001,t+duration)
    o.connect(amp).connect(this.bus!);o.start(t);o.stop(t+duration+.01)
  }
  burst(start:number,stop:number,vol:number,length:number){
    const c=this.ctx
    if(!c||!this.buffer||c.state!=='running')return
    const src=c.createBufferSource(),amp=c.createGain(),filter=c.createBiquadFilter(),t=c.currentTime
    src.buffer=this.buffer;filter.type='lowpass'
    filter.frequency.setValueAtTime(start,t)
    filter.frequency.exponentialRampToValueAtTime(stop,t+length)
    amp.gain.setValueAtTime(vol,t)
    amp.gain.exponentialRampToValueAtTime(.0002,t+length)
    src.connect(filter).connect(amp).connect(this.events!)
    src.start(t,Math.random());src.stop(t+length)
  }
  explosion(){
    this.burst(4700,70,.65,1.74);this.tone(145,26,.17,.87)
    this.burst(510,88,.59,1.94)
  }
  mute(){
    this.lastTick=-1
    if(!this.ctx)return
    for(const fader of [this.master!,this.breeze!,this.strain!.volume,this.turbine!.volume,this.events!])
      fader.gain.setTargetAtTime(0,this.ctx.currentTime,.025)
    for(const layer of [this.air!,this.pass!])layer.volume.gain.setTargetAtTime(0,this.ctx.currentTime,.026)
  }
  step(s:Match,id:Slot,inside=false){
    const c=this.ctx
    if(!c)return
    const t=c.currentTime,a=s.p[id]
    const m=motorMix(a,inside),wobble=Math.sin(s.tick*.81)*a.engine
    this.events!.gain.setTargetAtTime(inside?.58:.91,t,.03)
    this.master!.gain.setTargetAtTime(m.roar,t,.123)
    this.engine!.playbackRate.setTargetAtTime(m.rate,t,.22)
    this.exhaust!.frequency.setTargetAtTime(m.lowpass,t,.098)
    this.breeze!.gain.setTargetAtTime(m.wind,t,.114)
    this.wind!.frequency.setTargetAtTime(m.rush,t,.105)
    this.turbine!.tone.frequency.setTargetAtTime(m.pitch+wobble*54,t,.271)
    this.turbine!.volume.gain.setTargetAtTime(m.whistle,t,.15)
    this.strain!.eq.frequency.setTargetAtTime(149+68*a.load+48*a.wing,t,.064)
    this.strain!.volume.gain.setTargetAtTime(m.strain,t,.085)
    const pass=passMix(s,id)
    this.pass!.eq.frequency.setTargetAtTime(pass.frequency,t,.014)
    this.pass!.volume.gain.setTargetAtTime(pass.volume*(inside?.49:1),t,pass.volume?.009:.048)
    this.pass!.stereo.pan.setTargetAtTime(pass.pan,t,.014)
    const mix=airMix(s,id)
    this.air!.eq.frequency.setTargetAtTime(mix.frequency,t,.064)
    this.air!.volume.gain.setTargetAtTime(mix.volume*(inside?.67:1),t,.04)
    this.air!.stereo.pan.setTargetAtTime(mix.pan,t,.037)
    if(id===this.lastId&&this.lastTick>=0&&s.tick>this.lastTick&&s.tick-this.lastTick<25){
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
      if(a.life<this.lastLife){
        if(a.impact===2)this.tone(66,29,.125,.55)
        this.burst(6840,605,.185,.101);this.tone(110,37,.045,.21);this.burst(1850,273,a.impact===2?.4:.145,a.impact===2?.74:.16)
      }
      if(a.rockets<this.rockets){
        const m=missiles[a.missile]
        this.burst(6400,170,.27,m.flight/116);this.tone(152,47,.061,.411)
        if(m.cost===2)this.tone(171,460,.041,.72)
        if(a.missile==='pulse')this.tone(1400,270,.037,.62)
      }
      if(a.flares<this.flares)this.burst(7000,1520,.145,.45)
      if(a.lock===missiles[a.missile].lock&&this.lock<missiles[a.missile].lock)this.tone(855,1380,.044,.16)
      const b=s.p[1-id]
      if(b.flight>0&&!b.diverted&&(t-this.lastWarn>.21||!this.incoming)){
        this.tone(787,766,.032,.133);this.lastWarn=t
      }
      this.incoming=b.flight>0&&!b.diverted
    }
    this.channel=a.channel;this.overheat=a.overheat;this.drain=a.drain
    this.rockets=a.rockets;this.flares=a.flares;this.lock=a.lock
    this.lastEvade=a.evadeAge;this.heavyHits=a.rocketHits
    this.lastId=id;this.lastTick=s.tick;this.lastLife=a.life
    this.shots=a.shots;this.hits=a.hits
  }
}
