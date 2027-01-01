import {missions} from '../missionHost.ts'
import type {Sound} from '../sound.ts'
import {raidIndicators} from './cockpit.ts'
import {since} from './rules.ts'
import {effectSample,effectRate,type Effect} from '../impactAudio.ts'
import {recording,windBed,motorMix} from '../engineAudio.ts'
import {skyDist} from '../core.ts'
import type {Raid} from './types.ts'
import {EclipseSound} from './score.ts'
import type {TheaterSound} from './emberTheater.ts'
import {commitTicks} from './relicWeapons.ts'
import {approachCadence,crackSignal,passBy,localPan,turbinePass,type EarFrame} from './passAudio.ts'
import {WeaponField,beamLevel} from './weaponField.ts'

declare const R131_EDITION:boolean
declare const R8_EDITION:boolean
const closeMix=typeof R8_EDITION!=='undefined'&&R8_EDITION

export class RaidSound{
  ctx?:AudioContext
  master?:GainNode
  private buses:GainNode[]=[]
  private levels=[1,1,1]
  private cockpit?:ReturnType<Sound['attachCockpit']>
  private pilot=-1
  private flight?:Raid
  private previousTick=-1
  private background?:GainNode
  private ducked=false
  private duck(active:boolean){
    if(!this.background||active===this.ducked)return
    this.ducked=active
    this.background.gain.setTargetAtTime(active?.56:1,this.background.context.currentTime,active?.024:.12)
  }
  private stopCockpit(){
    this.cockpit?.stop()
    this.flight=undefined;this.pilot=-1
    this.duck(false)
  }
  private warn(s:Raid,seat:number){
    if(!this.cockpit)return false
    if(this.levels[2]<=0||s.winner||!s.p[seat]?.life){
      if(this.flight)this.stopCockpit()
      return false
    }
    if(this.flight!==s||this.pilot!==seat||s.tick<this.previousTick||s.tick-this.previousTick>=25)this.stopCockpit()
    this.flight=s;this.pilot=seat;this.previousTick=s.tick
    this.duck(this.cockpit.flight(raidIndicators(s,seat)))
    return true
  }
  setLevels(levels:number[]){
    this.levels=levels
    if(levels[2]<=0)this.stopCockpit()
    this.buses.forEach((bus,i)=>bus.gain.setTargetAtTime(levels[i],bus.context.currentTime,.02))
  }
  private clips=new Map<string,AudioBuffer>()
  private loops:{source:AudioBufferSourceNode,level:GainNode}[]=[]
  private recent:number[]=[]
  private alert=-99
  private crossings:number[]=[]
  private lastCrack?:number
  private incoming=-90
  private counter=-90
  private commTone=-90
  private breakCue=-90
  private flyby?:{power:GainNode,pan:StereoPannerNode,filter:BiquadFilterNode,sources:AudioBufferSourceNode[]}
  private passes=new Set<AudioBufferSourceNode>()
  private score?:EclipseSound
  private weapons?:WeaponField
  private beamPan?:StereoPannerNode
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
    const score=this.score??=new EclipseSound(this.ctx,this.background??this.master)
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
      const port:{active:boolean,cockpit?:Sound['attachCockpit']}|undefined=
        typeof R131_EDITION!=='undefined'&&R131_EDITION?missions():undefined
      if(port?.cockpit){
        this.background=c.createGain()
        this.background.connect(this.master)
      }
      this.buses=this.levels.map((v,i)=>{
        const bus=c.createGain();bus.gain.value=v
        bus.connect(i===2?this.master!:this.background??this.master!)
        return bus
      })
      this.cockpit=port?.cockpit?.(c,this.buses[2])
      const limiter=c.createDynamicsCompressor()
      limiter.threshold.value=-15;limiter.ratio.value=6
      if(closeMix){
        // A fast safety stage catches even simultaneous impacts. Leave
        // the centre of the waveform linear and avoid flattening speech.
        const ceiling=c.createWaveShaper()
        ceiling.curve=Float32Array.from({length:4097},(_,i)=>{
          const x=i/2048-1,v=Math.abs(x)
          return v<.77?x:Math.sign(x)*(.77+.16*Math.tanh((v-.77)/.16))
        })
        limiter.threshold.value=-12;limiter.knee.value=9;limiter.ratio.value=9
        limiter.attack.value=.002;limiter.release.value=.14
        this.master.connect(limiter).connect(ceiling).connect(c.destination)
        this.weapons=new WeaponField(c,this.buses[1])
      }else this.master.connect(limiter).connect(c.destination)
      for(const b of [recording(c,'exhaust'),recording(c,'turbine'),this.buffer(windBed(22050,1),22050),this.noise('beam')]){
        const source=c.createBufferSource(),level=c.createGain()
        level.gain.value=0;source.buffer=b;source.loop=true
        source.connect(level)
        if(closeMix&&this.loops.length===3){
          this.beamPan=c.createStereoPanner()
          level.connect(this.beamPan).connect(this.buses[1])
        }else level.connect(this.buses[0])
        source.start();this.loops.push({source,level})
      }
    }
    void this.ctx.resume().catch(()=>{})
  }
  mute(){
    this.score?.stop()
    this.weapons?.stop()
    for(const src of this.tones)src.stop()
    this.tones.clear()
    this.release()
    for(const src of this.passes)src.stop()
    this.passes.clear();this.crossings=[];this.lastCrack=undefined
    if(this.ctx)this.master!.gain.setTargetAtTime(0,this.ctx.currentTime,.018)
    this.recent=[];this.alert=this.incoming=this.counter=this.commTone=this.breakCue=-99
  }
  release(){
    this.stopCockpit()
    if(this.ctx)for(const {level} of this.loops)level.gain.setTargetAtTime(0,this.ctx.currentTime,.11)
    if(this.ctx)this.flyby?.power.gain.setTargetAtTime(0,this.ctx.currentTime,.035)
  }
  private opponent(s:Raid,id:number,ear?:EarFrame){
    const c=this.ctx!,t=c.currentTime,a=s.p[id],p=s.p[s.network?s.target[id]:id?0:s.target[0]]
    if(!p?.life||!a.life||s.winner||skyDist(a,p)>1080){
      this.flyby?.power.gain.setTargetAtTime(0,t,.075)
      return
    }
    if(!this.flyby){
      const power=c.createGain(),pan=c.createStereoPanner(),filter=c.createBiquadFilter()
      filter.type='lowpass';power.gain.value=0
      filter.connect(power).connect(pan).connect(this.buses[0])
      const sources=this.loops.slice(0,2).map(({source},i)=>{
        const node=c.createBufferSource(),voice=c.createGain()
        node.buffer=source.buffer;node.loop=true;voice.gain.value=i?.39:1
        node.connect(voice).connect(filter);node.start(t,source.buffer!.duration*.47)
        return node
      })
      this.flyby={power,pan,filter,sources}
    }
    const {power,pan,filter,sources}=this.flyby
    const mix=turbinePass(a,p,ear)
    const rpm=.84+.15*(p.throttle+1)/2+.17*p.surge
    pan.pan.setTargetAtTime(mix.pan,t,.025)
    filter.frequency.setTargetAtTime(mix.cut,t,.06)
    power.gain.setTargetAtTime(mix.level*rpm*.81,t,.053)
    sources[0].playbackRate.setTargetAtTime(mix.rate*rpm,t,.05)
    sources[1].playbackRate.setTargetAtTime(mix.rate*rpm*1.08,t,.028)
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
    src.connect(amp).connect(pan).connect(this.buses[0])
    src.onended=()=>this.passes.delete(src);this.passes.add(src)
    src.start();src.stop(t+span)
  }
  private shot(k:Effect,level:number,n=0,pan=0,delay=0){
    const c=this.ctx!,src=c.createBufferSource(),gain=c.createGain(),stereo=c.createStereoPanner()
    src.buffer=this.noise(k,n);gain.gain.value=level;stereo.pan.value=pan
    src.connect(gain).connect(stereo).connect(this.buses[1])
    src.onended=()=>this.passes.delete(src);this.passes.add(src)
    src.start(c.currentTime+delay)
  }
  private crack(source:number,gain:number,pan:number,close=false){
    this.lastCrack=source
    if(!this.clips.has('pass'))this.clips.set('pass',this.buffer(crackSignal(),44100))
    const c=this.ctx!,t=c.currentTime
    const src=c.createBufferSource(),amp=c.createGain(),field=c.createStereoPanner()
    src.buffer=this.clips.get('pass')!
    amp.gain.value=close?.045+.91*gain:.26+.56*gain
    field.pan.setValueAtTime(pan,t)
    field.pan.linearRampToValueAtTime(.24*pan,t+.32)
    src.connect(amp).connect(field).connect(this.buses[1])
    src.onended=()=>this.passes.delete(src);this.passes.add(src);src.start(t)
    if(close&&gain>.13){
      // A narrow pressure edge first, then a broader displaced air wash.
      // Airframe resonance only becomes prominent on very close passes.
      this.shot('rush',.39*gain,1,pan*.72,.026)
      if(gain>.47)this.shot('flex',.38*gain,2,pan*.39,.056)
    }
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
    tone.connect(env).connect(stereo).connect(this.buses[2])
    tone.onended=()=>this.tones.delete(tone);this.tones.add(tone)
    tone.start(at);tone.stop(at+seconds+.03)
  }
  play(s:Raid,id:number,camera?:EarFrame,theater?:TheaterSound,seat=-1){
    if(!this.ctx)return
    const monitoring=this.warn(s,seat)
    const c=this.ctx,now=c.currentTime,a=s.p[id],m=motorMix(a,false)
    const duel=since(s.config.rules,7)&&!!s.phase,ear=duel?camera:undefined
    const bearing=(p:{x:number,y:number,z:number})=>localPan(a,p.x-a.x,p.y-a.y,p.z-a.z,ear)
    const cinematic=duel&&since(s.config.rules,8)
    const speech=!!this.score?.speaking||this.radio&&s.radio?.since===s.tick
    const foreground=cinematic&&(this.weapons??=new WeaponField(c,this.buses[1])).tick(s,id,ear,speech)
    if(s.phase)this.mix()?.tick(s,id,foreground,theater)
    if(duel)this.opponent(s,id,ear)
    this.master!.gain.setTargetAtTime(.59,now,.045)
    const levels=[m.roar,.065,m.wind,a.flash&&a.gun==='laser'?.22:0]
    if(this.beamPan){
      const laser=cinematic?beamLevel(s,id,ear):undefined
      if(laser)levels[3]=laser.gain
      this.beamPan.pan.setTargetAtTime(laser?.pan??0,now,.045)
    }
    if(duel){
      // Clear the local roar briefly at rail commitment, keeping the
      // directional source and the warning pair distinct from the wind.
      const rail=s.p[0].arsenal
      const duck=rail?.target===id&&rail.kind==='lance'&&rail.charge-rail.age<=commitTicks(s)?.54:
        foreground?.65:this.score?.speaking?.72:1
      levels[0]*=duck;levels[1]*=duck;levels[2]*=duck
    }
    this.loops.forEach(({source,level},j)=>{
      level.gain.setTargetAtTime(a.life&&!s.winner?Math.max(0,levels[j]):0,now,.045)
      if(j<2)source.playbackRate.setTargetAtTime(m.rate,now,.08)
    })
    if(duel)this.loops[2].source.playbackRate.setTargetAtTime(m.windRate,now,.13)
    else if(this.flyby)this.loops[2].source.playbackRate.setTargetAtTime(1,now,.05)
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
            if(duel&&(!i||!id)){
              const side=localPan(a,x+vx*eta,y+vy*eta,z+vz*eta,ear)
              this.shot('rush',.68*proximity*shift,2,side,Math.max(0,eta-.04))
            }else if(s.p[0].relic&&(!i||!id)){
              const side=localPan(a,x+vx*eta,y+vy*eta,z+vz*eta)
              this.pass(proximity*(.85+.38*shift),side,shift,1.17,localPan(a,x,y,z))
            }else this.pass(proximity,Math.sign(vx*Math.cos(a.yaw)-vz*Math.sin(a.yaw))||1,shift)
          }
        }
      }
      if(this.recent[i]!=null&&p.shots>this.recent[i]&&p.gun!=='laser')
        this.shot(p.gun,gain*(cinematic?(speech?.13:.24):.5),p.shots%3,i===id?0:duel?bearing(p):i%2?-.45:.45)
      this.recent[i]=p.shots
    }
    for(const e of s.events){
      if(s.p[0].duel){
        if(!cinematic&&e.type==='warning'&&e.weapon!=='frost'){
          if(e.weapon==='lance'&&s.p[0].relic){
            if(e.target===id||!id)this.sweep(132,428,(e.value??60)/60,.055,0)
          }else this.sweep(78,e.weapon==='lance'?520:290,(e.value??60)/60,.052,0)
        }
        if(e.type==='maneuver'&&e.actor===id&&!duel)this.pass(.75,.65,.81)
        if(e.type==='launch'&&e.weapon==='sun'){
          this.sweep(117,49,1.52,.15,-.7)
          this.sweep(384,175,1.37,.06,.64)
          this.shot('beam',.49)
        }
        if(s.p[0].relic&&e.type==='phase'){
          this.shot('eject',.21,0,-.7);this.shot('plume',.29,0,.68)
          if(!cinematic)this.sweep(98,49,1.48,.19,-.4)
        }
        if(!cinematic&&e.type==='launch'&&e.weapon==='lance'){
          if(s.p[0].relic){
            // The listener hears the pressure front at the closest point,
            // then the broader report. Compress distant propagation times.
            const gun=s.p[0],pan=bearing(gun)
            const delay=Math.min(.85,skyDist(a,gun)/1510)
            this.shot('shock',.57-delay*.36,0,pan,delay)
            this.sweep(170,32,.69,.23-delay*.16,pan*.48,delay)
          }else{
            this.shot('shock',.46)
            for(let j=0;j<3;j++)this.sweep(176,34,.48,.21,j%2?.28:-.28,j*.1)
          }
        }
      }
      if(!cinematic&&e.type==='launch'&&(!s.p[0].relic||e.weapon!=='lance'))this.shot('plume',e.actor===id?.6:.18,0,duel?bearing(s.p[e.actor]):0)
      if(e.type==='flare'&&e.actor===id)this.shot('eject',.35)
      if(e.type==='hit'&&e.target===id)this.shot('frameHit',.32)
      if(e.type==='hit'&&e.actor===id&&s.tick-this.alert>=4){this.shot('panel',.21);this.alert=s.tick}
      if(e.type==='kill'||e.type==='crash'){
        if(duel){
          const plane=s.p[e.target],pan=bearing(plane),weight=Math.max(.3,1-skyDist(a,plane)/2000)
          this.shot('shock',.82*weight,1,pan)
          this.shot('shear',.31*weight,2,pan,.077)
          this.shot('fire',.44*weight,1,.74*pan,.14)
        }else this.shot('shock',.85)
      }
    }
    if(since(s.config.rules,10)){
      if(s.events.some(e=>e.type==='flank'&&e.actor===id||e.type==='hit'&&e.actor===id&&e.target===0&&(e.value??0)>=6)){
        this.sweep(1240,1620,.055,.048,0)
        this.shot('panel',.28,1)
      }
      if(s.tick-this.breakCue>=18&&s.events.some(e=>e.type==='module'&&e.target===0||e.type==='burst'&&e.weapon==='interrupt')){
        this.breakCue=s.tick
        const pan=bearing(s.p[0])
        this.shot('shear',.56,2,pan)
        this.shot('shock',.48,1,pan,.03)
        this.sweep(920,1380,.08,.068,0)
      }
      if(s.p[0].drive&&s.events.some(e=>e.type==='warning'&&e.weapon==='talon'&&e.target===id)){
        const pan=bearing(s.p[0])*.77
        this.sweep(820,1460,.072,.068,pan)
        this.sweep(1100,1790,.082,.052,pan,.108)
      }
      const drive=s.p[0].drive
      if(drive?.ignition===s.tick){
        const pan=bearing(s.p[0]),w=Math.max(0,1-skyDist(a,s.p[0])/3200)
        if(w>0){
          this.sweep(145,432,.39,.039*w,pan)
          this.sweep(141,49,.47,.103*w,pan,.15)
        }
      }
      if(since(s.config.rules,11)&&s.events.some(e=>e.type==='warning'&&e.weapon==='salvo')&&
         (s.p[0].arsenal?.target===id||s.p[0].arsenal?.spread?.some(x=>x.id===id))){
        this.sweep(560,1030,.17,.11,0)
        this.sweep(690,1380,.18,.11,0,.24)
        this.sweep(830,1490,.12,.082,0,.48)
      }
      const radioEv=this.radio?s.events.find(e=>e.type==='radio'&&e.actor!==id&&s.sides?.[id]===s.sides?.[e.actor]):undefined
      if(radioEv&&s.tick-this.commTone>=90){
        this.commTone=s.tick
        if(radioEv.weapon==='evade'||radioEv.weapon==='cover'){
          this.sweep(1480,1680,.045,.036,0)
          this.sweep(1680,1480,.045,.032,0,.06)
        }else this.sweep(1080,1220,.04,.026,0)
      }
    }
    if(s.p[0].relic){
      if(duel){
        // Render the two closest airbursts at their real bearings. A
        // whole row detonating together must not sum five identical hits.
        if(!cinematic&&s.contacts.some(h=>h.airburst)){
          const nearest=s.contacts.filter(h=>h.airburst).sort((x,y)=>skyDist(a,x)-skyDist(a,y)).slice(0,2)
          nearest.forEach((h,i)=>{
            const d=skyDist(a,h),w=Math.max(0,1-d/1050)/(1+d/200)
            if(w>0)this.shot('shock',w*(i?.42:.71),i,bearing(h),Math.min(.38,d/820)+i*.018)
          })
        }
        if(id&&s.p[0].vent&&s.tick-this.counter>17&&s.contacts.some(h=>h.owner===id&&h.target===0&&h.power&&(h.part==='engine'||h.part==='hull'))){
          this.counter=s.tick
          this.shot('shear',.42,1,bearing(s.p[0]))
          this.shot('motor',.35,2,bearing(s.p[0]),.054)
        }
      }else if(s.contacts.some(h=>h.airburst)){
        this.shot('shock',.39);this.sweep(92,35,.63,.17,.4)
      }
      const r=s.p[0].arsenal
      if(r?.kind==='lance'&&r.target===id&&r.charge-r.age===commitTicks(s)){
        this.sweep(995,738,.061,.091,0)
        this.sweep(995,738,.061,.083,0,.093)
      }
      if(!cinematic&&id&&a.life){
        for(const q of s.projectiles)if(q.special==='lance'&&q.born<s.tick&&this.lastCrack!==q.id){
          const pass=passBy(a,q,q.dx*q.pace,q.dy*q.pace,q.dz*q.pace,ear)
          if(pass)this.crack(q.id,pass.gain,pass.pan,duel)
        }
        for(const h of s.contacts)if(h.special==='lance'&&h.target!==id&&this.lastCrack!==h.id){
          const pass=passBy(a,h,h.x-h.fromX,h.y-h.fromY,h.z-h.fromZ,ear)
          if(pass)this.crack(h.id,pass.gain,pass.pan,duel)
        }
      }
    }
    if(!cinematic&&s.p[0].duel)for(const q of s.projectiles)if(q.special==='salvo'&&(q.born===s.tick||q.ignite&&s.tick===q.born+q.ignite+5)){
      const side=duel&&id?bearing(q):q.lane%2?.64:-.64
      if(q.born===s.tick)this.shot('eject',.21,0,side)
      if(!q.ignite||q.born!==s.tick)this.shot('plume',.19,0,side)
    }
    // The original cockpit handles missile chimes and repeat pulses.
    // Keep the directional approach tone for spectators and older builds.
    if(monitoring)return
    if(duel){
      let nearest=Infinity,pan=0
      if(a.life&&!s.winner)for(const q of s.projectiles)if(q.kind==='chaser'&&q.target===id&&!q.passed){
        const d=skyDist(a,q)
        if(d<nearest){nearest=d;pan=bearing(q)}
      }
      if(nearest<Infinity&&s.tick-this.incoming>=approachCadence(nearest)){
        this.incoming=s.tick
        this.sweep(860,nearest<650?1120:820,.095,(nearest<650?.102:.082)*(cinematic?.72:1),pan*.27)
      }
    }else if(s.tick%21===0&&s.projectiles.some(q=>q.kind==='chaser'&&q.target===id&&!q.passed)){
      const tone=c.createOscillator(),level=c.createGain()
      tone.frequency.value=810;level.gain.value=.07;level.gain.exponentialRampToValueAtTime(.001,now+.12)
      tone.connect(level).connect(this.buses[2]);tone.start();tone.stop(now+.14)
    }
  }
}
