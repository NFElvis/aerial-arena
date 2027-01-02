import {Announcer,localVoices} from '../announcer.ts'
import {aircraft13,alive13,blue13,hasEnding,map13,seat13,verdict13,weapon13,type Cue13} from './show13Plan.ts'
import type {Raid,RaidEvent} from './types.ts'

declare const R141_EDITION:boolean
const cue=(tick:number,priority:number,topic:Cue13['topic'],text:string,duration=198):Cue13=>
  ({tick,stop:tick+duration,priority,topic,text})

function subject(s:Raid,i:number){
  const seat=seat13(s,i)
  return s.config.rivals?seat+'号机':seat
}
function count(s:Raid,blue:boolean){
  return s.p.filter((p,i)=>blue13(s,i)===blue&&p.life>0).length
}
function ratio(s:Raid,blue:boolean){
  const planes=s.p.filter((_,i)=>blue13(s,i)===blue)
  return Math.round(planes.reduce((sum,p)=>sum+Math.max(0,p.life),0)/Math.max(1,planes.length))
}
function check(s:Raid,e:RaidEvent){
  return !!s.p[e.actor]&&!!s.p[e.target]&&e.tick===s.tick
}
export function call13(s:Raid):Cue13|undefined{
  const t=s.tick
  // Never infer the winner from a kill. A simultaneous shot, a missile
  // released before a loss or the match clock may change the verdict.
  if(hasEnding(s)){
    let note=s.reason.split(' · ')[0]
    if(s.config.rivals&&count(s,true)&&count(s,false)){
      const blue=ratio(s,true),red=ratio(s,false)
      // Rounded percentages can conceal a small lead. The verdict is final.
      note=blue===red?'时限已到':'时间到，剩余机况蓝队 '+blue+'%，红队 '+red+'%'
    }
    return cue(t,100,'终场',(note?note+'。':'')+verdict13(s)+'。',310)
  }
  const events=s.events.filter(e=>check(s,e))
  const lost=events.filter(e=>e.type==='kill'||e.type==='crash')
  if(lost.length>1)return cue(t,92,'战损','多机同时出局。蓝队剩 '+count(s,true)+' 架，红队剩 '+count(s,false)+' 架。')
  for(const e of lost){
    const who=subject(s,e.actor),victim=subject(s,e.target),part=weapon13(e.weapon)
    if(e.type==='crash')return cue(t,90,'战损',who+(e.detail==='相撞'?'相撞出局。':'触地出局。'))
    if(blue13(s,e.actor)===blue13(s,e.target))return cue(t,92,'战损',who+'误击友机，'+victim+'出局。')
    const after=alive13(s,e.actor)?'':!part?'已出局，先前的火力仍然':'出局前发射的'
    const action=after?after+part:part?'用'+part:''
    return cue(t,90,'战损',who+action+'击落'+victim+'。')
  }
  const hit=events.filter(e=>e.type==='hit'&&(e.value??0)>=4)
    .sort((x,y)=>(y.value??0)-(x.value??0))[0]
  if(hit){
    const who=subject(s,hit.actor),target=subject(s,hit.target)
    if(blue13(s,hit.actor)===blue13(s,hit.target))return cue(t,74,'战损',who+'误击'+target+'。')
    const pct=Math.ceil(s.p[hit.target].life)
    const weapon=weapon13(hit.weapon)
    const contact=target+(hit.detail?'的'+hit.detail:'')
    return cue(t,pct<=25?72:53,'战损',who+(weapon?'的'+weapon:'')+'命中'+contact+'，机况剩 '+pct+'%。')
  }
  const launch=events.find(e=>e.type==='launch')
  if(launch){
    const weapon=launch.detail||weapon13(launch.weapon)||'导弹'
    return cue(t,42,'发射',subject(s,launch.actor)+'向'+subject(s,launch.target)+'发射'+weapon+'。')
  }
  const flare=events.find(e=>e.type==='flare')
  if(flare&&s.projectiles.some(q=>q.kind==='chaser'&&!q.passed&&q.target===flare.actor))
    return cue(t,35,'规避',subject(s,flare.actor)+'释放诱饵。')
  if(t<90){
    const a=subject(s,1),b=subject(s,0)
    const title=s.p.length===2?a+'驾驶'+aircraft13(s,1)+'，迎战'+b+'的'+aircraft13(s,0):
      '蓝队 '+s.config.team.length+' 架，红队 '+(s.config.rivals?.length??1)+' 架'
    return cue(0,21,'开场',map13(s)+'。'+title+'。',235)
  }
  if(t%120)return
  let d=Infinity,m=0,n=1
  for(let i=0;i<s.p.length;i++)if(alive13(s,i)&&blue13(s,i)){
    for(let j=0;j<s.p.length;j++)if(alive13(s,j)&&!blue13(s,j)){
      const a=s.p[i],b=s.p[j],gap=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
      if(gap<d){d=gap;m=i;n=j}
    }
  }
  if(!Number.isFinite(d))return
  const a=s.p[m],b=s.p[n]
  const closure=((a.vx-b.vx)*(b.x-a.x)+(a.vy-b.vy)*(b.y-a.y)+(a.vz-b.vz)*(b.z-a.z))/Math.max(d,1)
  if(d<650&&closure>125)return cue(t,39,'交会',subject(s,m)+'和'+subject(s,n)+'正在高速接近，间距 '+Math.round(d)+' 米。')
  if(t%1080===0)return cue(t,24,'局势','蓝队 '+count(s,true)+' 架，红队 '+count(s,false)+' 架仍在空中。')
  if(t%600===0&&Math.abs(a.y-b.y)>340&&d<2600){
    const high=a.y>b.y?m:n,low=high===m?n:m
    return cue(t,25,'高度',subject(s,high)+'比'+subject(s,low)+'高 '+Math.round(Math.abs(a.y-b.y))+' 米。')
  }
  if(closure>155&&d>1000&&d<3200)return cue(t,26,'接敌',subject(s,m)+'和'+subject(s,n)+'正在接近，间距 '+(d/1000).toFixed(1)+' 公里。')
}

// This desk never receives a Story141 or an indexed event list. A jump
// discards previous contacts; a joint hit requires two observed impacts.
class Live141{
  private hits=new Map<number,Map<number,number>>()
  private announced=new Set<number>()
  private lastLoss=-Infinity
  reset(){this.hits.clear();this.announced.clear();this.lastLoss=-Infinity}
  observe(s:Raid):Cue13|undefined{
    if(!s.config.rivals||!s.events.length)return
    const t=s.tick,events=s.events.filter(e=>check(s,e))
    const lost=events.filter(e=>e.type==='kill'||e.type==='crash')
    const blue=count(s,true),red=count(s,false)
    const tally='蓝队 '+blue+' 架，红队 '+red+' 架。'
    const seat=(i:number)=>subject(s,i)
    const struck=events.filter(e=>e.type==='hit'&&(e.value??0)>0&&blue13(s,e.actor)!==blue13(s,e.target))
    const late=struck.find(e=>!alive13(s,e.actor)&&!lost.some(x=>x.target===e.actor))
    if(hasEnding(s)){
      if(late)return cue(t,100,'终场',seat(late.actor)+'出局后，先前的火力命中'+seat(late.target)+'。'+verdict13(s)+'。',310)
      return
    }
    if(lost.length){
      const rapid=t-this.lastLoss<=60
      this.lastLoss=t
      const cmd=events.find(e=>(s.config.rules==='R14'||s.config.rules==='R15'||s.config.rules==='R15B'||s.config.rules==='R15C')&&e.type==='command'&&alive13(s,e.actor)&&
        blue13(s,e.actor)===blue13(s,e.target)&&lost.some(x=>x.target===e.target))
      if(cmd)return cue(t,95,'局势',seat(cmd.target)+'出局，'+seat(cmd.actor)+'接任长机。'+
        (lost.length>1?tally:''),202)
      if(lost.length===1&&lost[0].type==='kill'&&!late){
        const {actor,target}=lost[0]
        if(blue13(s,actor)===blue13(s,target))return
        const before=blue+red+1,first=before===s.p.length
        const label=blue===red?'双方各剩 '+blue+' 架。':tally
        return cue(t,92,'战损',(rapid?'接连出局。':first?'首架出局。':'')+seat(actor)+'击落'+seat(target)+'。'+label)
      }
      return
    }
    if(late&&!this.announced.has(late.actor)){
      this.announced.add(late.actor)
      return cue(t,91,'战损',seat(late.actor)+'出局后，先前的火力命中'+seat(late.target)+'。')
    }
    for(const e of struck){
      const allies=this.hits.get(e.target)??new Map<number,number>()
      this.hits.set(e.target,allies)
      for(const [i,tick] of allies)if(t-tick>240)allies.delete(i)
      const joint=allies.size===1&&!allies.has(e.actor)
      allies.set(e.actor,t)
      if(joint&&t-this.lastLoss>90){
        const how=Array.from(allies.values()).every(at=>at===t)?'同时':'先后'
        return cue(t,90,'局势',Array.from(allies.keys(),seat).join('和')+how+'命中'+seat(e.target)+'。')
      }
    }
  }
}

// An interrupted line never gets queued. A replay seek clears all
// cooldowns, and a voice is only triggered at the beginning of its line.
export class Commentary13{
  current?:Cue13
  private tick=-1
  private seen=new Map<string,number>()
  private live?:Live141
  constructor(tactics=typeof R141_EDITION!=='undefined'&&R141_EDITION){
    if(tactics)this.live=new Live141()
  }
  reset(){this.current=undefined;this.tick=-1;this.seen.clear();this.live?.reset()}
  observe(s:Raid){
    if(s.tick===this.tick)return
    if(s.tick<this.tick||s.tick>this.tick+1)this.reset()
    this.tick=s.tick
    const next=this.live?.observe(s)??call13(s)
    if(!next)return
    const last=this.current
    if(last&&next.priority<90&&s.tick<last.stop&&next.priority<=last.priority+16)return
    if(last&&next.priority<90&&s.tick<last.tick+100)return
    if(next.priority<90){
      const topic=next.topic
      const gap=topic==='战损'?246:topic==='发射'?288:topic==='规避'?360:540
      if(this.seen.has(topic)&&next.tick-this.seen.get(topic)!<gap)return
      this.seen.set(topic,next.tick)
    }
    this.current=next
  }
  line(t:number){
    const line=this.current
    return line&&t>=line.tick&&t<line.stop?line:undefined
  }
}
function preference(key:string,defaultValue:string){
  try{return localStorage.getItem('aa1.'+key)??defaultValue}catch{return defaultValue}
}
export type Talk13='off'|'text'|'voice'
export class Voice13{
  mode:Talk13=preference('commentary','1')==='0'?'off':'text'
  private synth?:SpeechSynthesis
  private mic:Announcer
  private voice?:SpeechSynthesisVoice
  private voices:SpeechSynthesisVoice[]=[]
  private preferred?:string
  private level=48
  private onUpdate:()=>void
  constructor(silent:boolean,onUpdate:()=>void){
    this.onUpdate=onUpdate
    if(!silent&&'speechSynthesis' in window&&'SpeechSynthesisUtterance' in window){
      try{this.synth=window.speechSynthesis}catch{}
    }
    this.mic=new Announcer(this.synth,()=>{this.mode='text';this.onUpdate()})
    this.synth?.addEventListener('voiceschanged',()=>{this.load();this.onUpdate()})
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.stop()})
    window.addEventListener('pagehide',()=>this.stop())
    this.load()
  }
  get ready(){return !!this.voice&&this.level>0}
  get labels(){
    const names:Record<string,string>={Kangkang:'康康',Huihui:'慧慧',Yaoyao:'瑶瑶'}
    return this.voices.map(v=>{
      const name=v.name.replace(/^Microsoft /,'').split(' - ')[0]
      return Object.hasOwn(names,name)?names[name]:name
    })
  }
  get selected(){return this.voice?this.voices.indexOf(this.voice):-1}
  get muted(){return this.level<=0}
  load(){
    this.level=Math.min(100,Math.max(0,Number(preference('commentaryLevel','48'))||0))
    const uri=this.preferred??preference('commentaryVoice','')
    let choices:SpeechSynthesisVoice[]=[]
    try{choices=localVoices(this.synth?.getVoices()??[])}catch{}
    this.voices=choices
    this.voice=choices.find(x=>x.voiceURI===uri)??choices.find(x=>x.default)??choices[0]
    if(!this.ready&&this.mode==='voice'){this.mode='text';this.stop()}
  }
  set(mode:Talk13,selection?:number){
    this.stop()
    if(mode==='voice'&&selection!==undefined)this.preferred=this.voices[selection]?.voiceURI
    this.load()
    this.mode=mode==='voice'&&!this.ready?'text':mode
    this.onUpdate()
  }
  stop(){this.mic.stop(true)}
  play(line:Cue13|undefined,tick:number,enabled:boolean){
    if(!enabled||document.hidden||this.mode!=='voice'||!this.voice){this.mic.stop();return}
    this.mic.play(line,this.voice,this.level,!!line&&tick-line.tick<10)
  }
}
