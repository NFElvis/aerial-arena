import {since} from './rules.ts'
import type {Raid} from './types.ts'
import type {CueId} from './channel.ts'
import type {TheaterSound} from './emberTheater.ts'
import {EmberScore} from './emberScore.ts'
import {fenceMarks} from './escape.ts'
declare const R6_EDITION:boolean

declare const RADIO_TRACKS:Partial<Record<CueId,string>>
const tracks=typeof RADIO_TRACKS==='undefined'?{}:RADIO_TRACKS
const note=(n:number)=>440*2**((n-69)/12)
const bass=[38,38,34,36,38,41,34,33]
const melody=[12,19,17,15,14,10,9,7, 12,14,15,22,19,17,14,9]
const rhythm=[0,7,12,7,3,7,12,14,12,7,0,7,12,15,14,7]
// The drums and the ostinato share one clock. Starting a new section or
// scrubbing discards pending notes instead of playing catch-up on a slow frame.
export class EclipseSound{
  private ember?:EmberScore
  private lastBurst=-1
  get song(){return this.ember?.playing??-1}
  get speaking(){return !!this.ember?.speaking}
  preview(index:number){this.ember?.preview(index,this.music,this.radio)}
  private stems:GainNode
  private voice?:AudioBufferSourceNode
  private decoded=new Map<string,AudioBuffer>()
  private index=-1
  private next=0
  private beat=0
  private nodes=new Set<AudioScheduledSourceNode>()
  private dust:AudioBuffer
  private string:PeriodicWave
  private band:BiquadFilterNode
  music=true
  radio=true
  get voices(){return this.decoded.size}
  constructor(private c:AudioContext,private out:GainNode){
    this.stems=c.createGain();this.stems.gain.value=.56
    if(typeof R6_EDITION!=='undefined'&&R6_EDITION)this.ember=new EmberScore(c,out,this.decoded)
    this.stems.connect(out)
    const high=c.createBiquadFilter(),low=c.createBiquadFilter(),comp=c.createDynamicsCompressor()
    this.band=high
    high.type='highpass';high.frequency.value=330
    low.type='lowpass';low.frequency.value=3350
    comp.threshold.value=-28;comp.ratio.value=4;comp.attack.value=.005
    const gain=c.createGain();gain.gain.value=2.15
    high.connect(low).connect(comp).connect(gain).connect(out)
    this.dust=c.createBuffer(1,c.sampleRate,c.sampleRate)
    const dust=this.dust.getChannelData(0)
    let n=87
    for(let i=0;i<dust.length;i++){
      n=(Math.imul(n,1664525)+1013904223)>>>0
      dust[i]=n/2147483648-1
    }
    this.string=c.createPeriodicWave(new Float32Array(12),Float32Array.of(0,1,.52,.33,.25,.11,.19,.08,.07,.04,.05,.02))
    for(const [k,b] of Object.entries(tracks)){
      const raw=Uint8Array.from(atob(b),v=>v.charCodeAt(0))
      void c.decodeAudioData(raw.buffer).then(data=>this.decoded.set(k,data)).catch(()=>{})
    }
  }
  private schedule(src:AudioScheduledSourceNode,at:number,stop:number){
    this.nodes.add(src);src.onended=()=>this.nodes.delete(src)
    src.start(at);src.stop(stop)
  }
  private tone(at:number,hz:number,d:number,vol:number,style:'bow'|'hit'|'sub'|'ping',pan=0){
    const c=this.c,osc=c.createOscillator(),env=c.createGain(),p=c.createStereoPanner()
    if(style==='bow')osc.setPeriodicWave(this.string)
    if(style==='sub')osc.type='triangle'
    osc.frequency.setValueAtTime(hz,at)
    if(style==='hit')osc.frequency.exponentialRampToValueAtTime(39,at+d*.6)
    const attack=style==='bow'?Math.min(.22,d*.21):.006
    env.gain.setValueAtTime(.0001,at)
    env.gain.exponentialRampToValueAtTime(vol,at+attack)
    env.gain.exponentialRampToValueAtTime(vol*.55,at+d*.58)
    env.gain.exponentialRampToValueAtTime(.0001,at+d)
    p.pan.value=pan
    osc.connect(env).connect(p).connect(style==='ping'?this.out:this.stems)
    this.schedule(osc,at,at+d+.01)
  }
  private hiss(at:number,d:number,level:number,cut:number,radio=false){
    const c=this.c,src=c.createBufferSource(),env=c.createGain(),filter=c.createBiquadFilter()
    filter.frequency.value=cut;filter.type='bandpass';filter.Q.value=.65
    src.buffer=this.dust
    env.gain.setValueAtTime(level,at);env.gain.exponentialRampToValueAtTime(.0001,at+d)
    src.connect(filter).connect(env).connect(radio?this.band:this.stems)
    this.schedule(src,at,at+d)
  }
  private say(key:CueId){
    const b=this.decoded.get(key),now=this.c.currentTime
    this.voice?.stop();this.voice=undefined
    if(!b||!this.radio)return
    const src=this.c.createBufferSource()
    this.hiss(now,.11,.14,2100,true)
    src.buffer=b;src.connect(this.band);src.start(now+.035)
    this.voice=src
    src.onended=()=>{if(this.voice===src){this.voice=undefined;this.hiss(this.c.currentTime,.13,.09,1900,true)}}
  }
  private measure(i:number,at:number,d:number,stage:number){
    const m=i%16,bar=(i>>4)%8,root=bass[bar],f=note(root)
    if(m===0||m===10||(stage===2&&m===6)){
      this.tone(at,f/2,.88,.21,'sub')
      this.tone(at,114,.42,.23,'hit')
      this.hiss(at,.65,.065,330)
    }
    if(m===0){
      for(const [j,offset] of [0,7,12,root===38?15:16].entries())
        this.tone(at,note(root+offset),d*18,j===0?.085:.05,'bow',j%2?.58:-.58)
    }
    if(stage>0||m%2===0){
      const semis=rhythm[m]+(root!==38&&[3,15].includes(rhythm[m])?1:0)
      this.tone(at,note(root+semis),d*1.85,m%4===0?.089:.055,'bow',m%4<2?-.35:.35)
    }
    if(m===4||m===12){
      this.hiss(at,.3,.12,stage===2?2100:1230)
      this.tone(at,183,.22,.079,'hit')
    }
    if(stage===2&&m%2===1)this.hiss(at,.12,.073,5200)
    if(m%8===0&&(stage>0||bar%2===1)){
      const lead=note(50+melody[bar*2+(m>>3)])
      this.tone(at,lead,d*9,.052,'bow',-.35)
      this.tone(at,lead*1.003,d*9,.042,'bow',.35)
      if(stage===2)this.tone(at+d*.75,lead*.5,d*7,.052,'bow')
    }
  }
  stop(){
    this.ember?.stop();this.lastBurst=-1
    this.index=-1;this.voice?.stop();this.voice=undefined
    for(const node of this.nodes)node.stop()
    this.nodes.clear()
  }
  intro(){
    if(!this.music)return
    if(this.ember){this.ember.intro();return}
    const now=this.c.currentTime
    this.out.gain.setTargetAtTime(.59,now,.04)
    this.stems.gain.setTargetAtTime(.63,now,.06)
    this.tone(now,105,.77,.21,'hit')
    for(const [j,n] of [38,45,53,64,62].entries())this.tone(now+j*.78,note(n),4.9-j*.72,.098,'bow',j%2?.5:-.5)
    this.hiss(now+3.19,.85,.19,780)
  }
  tick(s:Raid,id:number,foreground=false,theater?:TheaterSound){
    if(!s.phase)return
    const now=this.c.currentTime,stage=s.phase.index
    const modern=since(s.config.rules,6)&&this.ember
    if(!modern&&s.radio?.cue&&s.radio.since===s.tick)this.say(s.radio.cue)
    const warn=s.events.find(e=>e.type==='warning'&&(e.target===id||
      modern&&e.weapon==='salvo'&&s.p[0].arsenal?.spread?.some(v=>v.id===id)))
    if(warn&&(!modern||warn.weapon!=='fence')){
      const notes=warn.weapon==='fence'?[1140,800,540]:warn.weapon==='salvo'?[1510,940,1510,940]:warn.weapon==='sun'?[580,870,1160,1740]:
        warn.weapon==='lance'?[690,690,1390]:[1250,1345,1440]
      notes.forEach((hz,i)=>this.tone(now+i*.115,hz,.085,since(s.config.rules,8)?.064:.092,'ping'))
    }
    if(modern){
      const burst=fenceMarks(s,id)[0]
      if(burst&&s.tick+burst.ticks!==this.lastBurst){
        this.lastBurst=s.tick+burst.ticks
        for(const [j,hz] of [1120,735,1120].entries())this.tone(now+j*.14,hz,.104,since(s.config.rules,8)?.104:.16,'ping')
      }
      const rail=s.p[0].arsenal
      const jet=s.p[id]
      const incoming=since(s.config.rules,7)&&s.projectiles.some(q=>q.kind==='chaser'&&q.target===id&&!q.passed&&
        Math.hypot(jet.x-q.x,jet.y-q.y,jet.z-q.z)<900)
      const threat=!!(burst||rail?.target===id||s.p[0].frostTarget===id||s.p[0].shoulder?.locking?.target===id||incoming||foreground)
      modern.tick(s,this.music,this.radio,threat,since(s.config.rules,7)?id:undefined,theater)
      return
    }
    if(!this.music)return
    if(s.winner){
      for(const node of this.nodes)node.stop()
      const notes=s.winner==='team'?[38,45,54,62]:[34,41,50,57]
      for(const [j,n] of notes.entries())this.tone(now+j*.12,note(n),2.78,.068,'bow')
      return
    }
    if(this.index!==stage){
      this.index=stage;this.next=now;this.beat=0
      this.hiss(now,.95,.16,520)
    }
    if(s.p[0].relic&&stage===2&&s.tick-s.phase.since<75)return
    this.stems.gain.setTargetAtTime(this.voice ? .29 : .58,now,.09)
    const d=15/(s.p[0].relic?[84,122,158]:[104,128,148])[stage]
    if(this.next<now-.13)this.next=now
    while(this.next<now+.09){
      this.measure(this.beat++,Math.max(now,this.next),d,stage);this.next+=d
    }
  }
}
