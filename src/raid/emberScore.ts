import {since} from './rules.ts'
import type {Raid} from './types.ts'
import type {CueId} from './channel.ts'
import type {TheaterSound} from './emberTheater.ts'
import {profile} from './pressureBed.ts'

declare const EMBER_TRACKS:string[]
declare const R8_EDITION:boolean
const field=typeof R8_EDITION!=='undefined'&&R8_EDITION
const songs=typeof EMBER_TRACKS==='undefined'?[]:EMBER_TRACKS
type Deck={node:AudioBufferSourceNode,fader:GainNode}

// One clock per loop, not per simulation frame. Enter at the correct
// point on a replay seek. Phase III only plays its horn call once.
export class EmberScore{
  private bed:GainNode
  private speech:GainNode
  private score:Promise<AudioBuffer>[]
  private deck?:Deck
  private spoken?:AudioBufferSourceNode
  private measured=new WeakMap<AudioBuffer,number>()
  private cueTick=-1
  private stage=-1
  private token=0
  private lastLevel=-1
  private audition=0
  private dropUntil=0
  private beatNext=0
  private beatPulse=0
  private beatNodes=new Set<AudioScheduledSourceNode>()
  private clickDust?:AudioBuffer
  constructor(private c:AudioContext,private out:GainNode,private voices:Map<string,AudioBuffer>){
    this.bed=c.createGain();this.bed.gain.value=.8;this.bed.connect(out)
    const low=c.createBiquadFilter(),high=c.createBiquadFilter(),edge=c.createBiquadFilter()
    high.type='highpass';high.frequency.value=82;low.type='lowpass';low.frequency.value=5280
    edge.type='peaking';edge.frequency.value=1780;edge.Q.value=.78;edge.gain.value=2.2
    // Soft transmitter saturation retains chest resonance. A hard 330 Hz
    // radio cut here would remove the identity of the low register.
    const mic=c.createWaveShaper()
    mic.curve=Float32Array.from({length:2049},(_,i)=>{
      const x=i/1024-1
      return .62*x+.29*Math.tanh(2.7*x)
    })
    mic.oversample='2x'
    const comp=c.createDynamicsCompressor()
    comp.threshold.value=-17;comp.ratio.value=2.3;comp.attack.value=.009;comp.release.value=.15
    this.speech=c.createGain();this.speech.gain.value=1.17
    if(field){
      // Keep the recorded voice at its original pitch. Preserve the chest
      // and let consonants through above the turbine and exhaust band.
      high.frequency.value=70;low.frequency.value=8450
      edge.frequency.value=2670;edge.gain.value=1.65
      comp.threshold.value=-14;comp.knee.value=10;comp.ratio.value=2.8
      this.speech.gain.value=1
      this.speech.connect(high).connect(edge).connect(low).connect(comp).connect(out)
    }else this.speech.connect(high).connect(edge).connect(mic).connect(low).connect(comp).connect(out)
    this.score=songs.map(file=>c.decodeAudioData(Uint8Array.from(atob(file),v=>v.charCodeAt(0)).buffer))
  }
  get playing(){return this.deck?this.stage:-1}
  get speaking(){return !!this.spoken}
  decoded(){return Promise.all(this.score)}
  private leave(seconds:number){
    const old=this.deck
    if(!old)return
    const t=this.c.currentTime
    old.fader.gain.cancelScheduledValues(t)
    old.fader.gain.setTargetAtTime(0,t,seconds*.24)
    old.node.stop(t+seconds)
    this.deck=undefined
  }
  private start(stage:number,offset:number,fade:number){
    if(!this.score[stage])return
    const id=++this.token
    this.stage=stage
    this.leave(fade)
    void this.score[stage].then(clip=>{
      if(id!==this.token)return
      const c=this.c,now=c.currentTime,node=c.createBufferSource(),fader=c.createGain()
      const loop=stage===2?6.34:0
      node.buffer=clip;node.loopStart=loop;node.loopEnd=clip.duration;node.loop=true
      node.connect(fader).connect(this.bed)
      fader.gain.value=0
      fader.gain.linearRampToValueAtTime(1,now+Math.min(fade,.23))
      node.onended=()=>{node.disconnect();fader.disconnect()}
      node.start(now,offset<clip.duration?offset:loop+(offset-loop)%(clip.duration-loop))
      this.deck={node,fader}
    }).catch(()=>{if(id===this.token)this.stage=-1})
  }
  private level(volume:number,seconds:number){
    if(this.lastLevel===volume)return
    this.lastLevel=volume
    const now=this.c.currentTime
    this.bed.gain.cancelScheduledValues(now)
    this.bed.gain.setTargetAtTime(volume,now,seconds)
  }
  private say(key:CueId,delay=.07){
    const clip=this.voices.get(key)
    if(!clip)return false
    this.spoken?.stop()
    const node=this.c.createBufferSource()
    node.buffer=clip
    node.playbackRate.value=field?1:.974
    if(field){
      let level=this.measured.get(clip)
      if(level===undefined){
        const stats=profile(clip)
        level=Math.min(3.2,1.25/Math.max(.001,stats.peak),.35/Math.max(.001,stats.rms))
        this.measured.set(clip,level)
      }
      const pre=this.c.createGain();pre.gain.value=level
      node.connect(pre).connect(this.speech)
    }else node.connect(this.speech)
    node.onended=()=>{node.disconnect();if(this.spoken===node)this.spoken=undefined}
    node.start(this.c.currentTime+delay)
    this.spoken=node
    return true
  }
  private beatDrop(seconds=.35){
    const now=this.c.currentTime
    this.dropUntil=now+seconds
    this.lastLevel=-1
    this.bed.gain.cancelScheduledValues(now)
    this.bed.gain.setTargetAtTime(.05,now,.018)
  }
  private addCueNode(node:AudioScheduledSourceNode,at:number,stop:number){
    this.beatNodes.add(node)
    node.onended=()=>this.beatNodes.delete(node)
    node.start(at);node.stop(stop)
  }
  private playTheaterTone(kind:'sys'|'ember'|'limiter'){
    const c=this.c,now=c.currentTime
    if(kind==='ember'){
      if(!this.clickDust){
        const b=c.createBuffer(1,Math.floor(c.sampleRate*.08),c.sampleRate)
        const d=b.getChannelData(0)
        for(let i=0;i<d.length;i++)d[i]=Math.sin(i*1.72+Math.cos(i*i*.86))
        this.clickDust=b
      }
      const src=c.createBufferSource(),filter=c.createBiquadFilter(),env=c.createGain()
      src.buffer=this.clickDust
      filter.type='bandpass';filter.frequency.value=1950;filter.Q.value=.8
      env.gain.setValueAtTime(.075,now);env.gain.exponentialRampToValueAtTime(.0001,now+.06)
      src.connect(filter).connect(env).connect(this.speech)
      this.addCueNode(src,now,now+.065)
      return
    }
    const seq=kind==='limiter'?[1280,1760,2080]:[1620,1340]
    seq.forEach((hz,i)=>{
      const osc=c.createOscillator(),env=c.createGain()
      const at=now+i*(kind==='limiter'?.09:.065),dur=kind==='limiter'?.065:.04
      osc.type='sine';osc.frequency.setValueAtTime(hz,at)
      env.gain.setValueAtTime(.0001,at)
      env.gain.exponentialRampToValueAtTime(kind==='limiter'?.07:.05,at+.006)
      env.gain.exponentialRampToValueAtTime(.0001,at+dur)
      osc.connect(env).connect(this.speech)
      this.addCueNode(osc,at,at+dur+.01)
    })
  }
  private scheduleHeartbeat(at:number,strength:number){
    const c=this.c,osc=c.createOscillator(),env=c.createGain()
    osc.type='sine'
    osc.frequency.setValueAtTime(56,at)
    osc.frequency.exponentialRampToValueAtTime(34,at+.11)
    env.gain.setValueAtTime(.0001,at)
    env.gain.exponentialRampToValueAtTime(strength,at+.01)
    env.gain.exponentialRampToValueAtTime(.0001,at+.13)
    osc.connect(env).connect(this.out)
    this.beatNodes.add(osc)
    osc.onended=()=>this.beatNodes.delete(osc)
    osc.start(at);osc.stop(at+.15)
  }
  stop(){
    this.token++;this.stage=-1;this.cueTick=-1;this.audition++;this.dropUntil=0;this.beatNext=0;this.beatPulse=0
    this.leave(.055)
    for(const n of this.beatNodes)n.stop()
    this.beatNodes.clear()
    this.spoken?.stop();this.spoken=undefined
    this.level(.8,.055)
  }
  intro(){
    this.start(0,0,.23)
  }
  preview(stage:number,music:boolean,radio:boolean){
    this.stop()
    const serial=this.audition
    if(music)this.start(stage,[6.6,11.3,0][stage],.2)
    if(!radio)return
    const play=(attempt:number)=>{
      if(serial!==this.audition)return
      if(this.say(field?(['vetOpen','vetCut','vetFinal'] as const)[stage]:(['ashOpen','ashPack','ashLine'] as const)[stage])){
        this.level(.29,.044)
        const hold=field?Math.ceil(1000*(this.spoken?.buffer?.duration??3.1))+120:3100
        window.setTimeout(()=>{if(serial===this.audition)this.level(.85,.28)},hold)
      }else if(attempt<20)window.setTimeout(()=>play(attempt+1),80)
    }
    window.setTimeout(()=>play(0),400)
  }
  tick(s:Raid,music:boolean,radio:boolean,alert:boolean,seat?:number,theater?:TheaterSound){
    const phase=s.phase!,cue=s.radio
    const active=since(s.config?.rules,12)&&!s.network&&!!s.p[0]?.relic
    const theaterCue=theater?.cue,bpm=theater?.bpm??0
    const delay=seat!==undefined&&s.winner?.33:.07
    if(active&&music&&theaterCue?.beatdrop)this.beatDrop(.35)
    if(active&&theater&&theater.mode!=='radio'){
      if(radio&&theaterCue){
        if(!this.say(theaterCue.id as CueId,delay)){
          this.playTheaterTone(theaterCue.limiter?'limiter':theaterCue.speaker)
        }
      }
    }else if(radio&&cue?.cue&&cue.since!==this.cueTick&&s.tick-cue.since<36&&this.say(cue.cue,delay)){
      this.cueTick=cue.since
    }
    if(!radio&&this.spoken){this.spoken.stop();this.spoken=undefined}
    if(!music||s.winner){
      if(seat!==undefined&&s.winner)this.level(this.spoken?.24:.53,.085)
      if(this.stage!==-1){this.token++;this.stage=-1;this.leave(s.winner?1.8:.08)}
      return
    }
    if(phase.index!==this.stage){
      const elapsed=Math.max(0,(s.tick-phase.since)/60)
      this.start(phase.index,elapsed+(phase.index===0?5.2:0),phase.index===2?.26:.68)
    }
    if(active&&phase.index>=2&&bpm>=130){
      const now=this.c.currentTime
      const interval=60/Math.min(210,bpm)
      if(this.beatNext<now-.15)this.beatNext=now
      while(this.beatNext<now+.12){
        const lub=this.beatPulse++%2===0
        this.scheduleHeartbeat(Math.max(now,this.beatNext),lub?.085:.055)
        this.beatNext+=lub?.13:Math.max(.14,interval-.13)
      }
    }
    if(this.c.currentTime<this.dropUntil){
      this.level(.06,.02)
      return
    }
    if(seat!==undefined){
      // The local pilot hears a short pocket of quiet at trigger break.
      // Hold it through the wave front, then bring the brass back under
      // the counterattack. The clip keeps running throughout.
      const ace=s.p[0],r=ace.arsenal
      const aimed=r?.kind==='lance'&&r.target===seat
      const close=aimed&&r.age>=r.charge-15
      const underFire=aimed||alert
      const modern=since(s.config?.rules,8)
      const level=modern?(close?.125:this.spoken?(underFire?.158:.245):underFire?.282:
        ace.vent?.83:ace.run?.leg==='extend'?.67:[.78,.74,.81][phase.index]):
        close?.13:this.spoken?(underFire?.20:.26):
        underFire?.37:ace.vent?.96:ace.run?.leg==='extend'?.72:[.86,.81,.9][phase.index]
      this.level(level,close?.023:underFire||this.spoken?.047:ace.vent?.145:.32)
      return
    }
    if(this.spoken)this.level(.27,.037)
    else if(alert)this.level(.38,.036)
    else this.level([.9,.8,.88][phase.index],.22)
  }
}
