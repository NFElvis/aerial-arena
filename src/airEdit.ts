import {impactLabel} from './e6/telemetry.ts'
import {HZ,LIMIT,clamp,relative,skyDist,type Match,type Slot} from './core.ts'
import {sides} from './contestRules.ts'
import {behindTarget,pursuitMoment} from './pursuit.ts'
import {missiles} from './catalog.ts'
import {paceAt,shotAt,type Rundown,type Shot} from './broadcast.ts'
import {zoneName} from './hitFeedback.ts'
import {advanceEnding,type Ending} from './duelEnd.ts'

export type Passage={start:number,stop:number,rate:number,chart:boolean}
export type Insert={start:number,stop:number,beat:number,focus:Slot,title:string,caption:string,missile?:number}
export type Edit={passages:Passage[],insert?:Insert,beats:Float32Array,comment:Map<number,string>,flybys:Set<number>,portrait:number}
const ease=(v:number)=>{const t=clamp(v,0,1);return t*t*(3-2*t)}
const opposite=(i:Slot):Slot=>i?0:1
export const replayLength=5.2

// A chase lens travels with the missile. By the time it frames the hit
// the two aircraft may still be kilometres apart. Keep the hold after
// contact clear, including when scrubbing back over a spent missile.
export function targetOpacity(shot:Shot,range:number,missileGap?:number){
  if(shot.missile===undefined)return range>330?1:0
  const incoming=shot.lens==='incoming'
  if(missileGap===undefined||!incoming&&range<=330)return 0
  return ease((missileGap-(incoming?110:125))/135)
}

// The broadcast clock starts at impact. Retain the same key frames as
// the interactive ending even when an entire flash fits inside one frame.
export function advanceCredits(finish:Ending|undefined,elapsed:number,delta:number){
  if(!finish||elapsed>=finish.duration-finish.pre)return elapsed+delta
  return advanceEnding(finish,finish.pre+elapsed,delta)-finish.pre
}

// Do not fast-forward through a scoring opportunity. Leave lead-in before
// each release, establish the initial merge, and protect the overtime bell.
function quietPassages(frames:Match[],from:number,plan:Rundown){
  const end=frames.length-1,busy=new Uint8Array(end+1)
  const mark=(a:number,b:number)=>busy.fill(1,Math.max(from,Math.floor(a)),Math.ceil(b)+1)
  mark(from,from+4.8*HZ)
  mark(end-3*HZ,end)
  if(end>LIMIT)mark(LIMIT-2*HZ,LIMIT+HZ)
  for(const c of plan.cues)mark(c.tick-HZ*1.24,c.tick+HZ)
  for(const s of plan.slow)mark(s.start-35,s.stop+28)
  for(const shot of plan.shots)if(shot.missile||shot.cross)mark(shot.start,shot.stop)
  for(let t=from+1;t<end;t++){
    const s=frames[t],prev=frames[t-1]
    if(!s||!prev){mark(t-1,t+1);continue}
    if(s.collision?.tick===t||s.p.some((p,i)=>p.life!==prev.p[i].life))mark(t-HZ*1.4,t+HZ)
    else if(s.projectiles.some(m=>m.kind==='chaser'&&!m.passed&&(!m.lured||skyDist(m,s.p[1-m.owner])<400)))
      mark(t-14,t+16)
    else if(s.p.some((p,i)=>p.shots>prev.p[i].shots)||skyDist(...s.p)<270)mark(t-20,t+19)
    else if(behindTarget(s)!==undefined)mark(t-10,t+12)
  }
  const spans:Passage[]=[]
  for(let i=from;i<=end;i++){
    if(busy[i])continue
    const start=i
    while(i<=end&&!busy[i])i++
    const dt=(i-start)/HZ
    if(dt<3.6)continue
    const chart=dt>=7.5
    spans.push({start,stop:i,rate:chart?Math.min(5,dt/3.35):dt>=5?2:1.65,chart})
  }
  return spans
}

function chooseReplay(frames:Match[],from:number,plan:Rundown,second:boolean){
  const end=frames.length-1,last=frames[end]
  const verdict=last.court?.verdict
  if(end-from<HZ*10||last.winner===null||verdict==='doubleFault'||verdict==='forfeit')return
  const choices:{moment:Insert,rank:number}[]=[]
  const offer=(beat:number,focus:Slot,title:string,caption:string,rank:number,missile?:number)=>{
    // Never rewind the wreck itself or retell a departure as a hit.
    if(beat-from<2*HZ||beat>end-HZ*.85)return
    choices.push({rank,moment:{beat,focus,start:beat-116,stop:Math.min(end-1,beat+58),title,caption,missile}})
  }
  const pursuit=pursuitMoment(frames,from)
  if(pursuit)offer(pursuit.tick,pursuit.seat,pursuit.reversed?'反咬得手':'尾追命中',
    '在 '+pursuit.range+' 米处发射'+pursuit.weapon,pursuit.reversed?145:80)
  if(plan.turn)offer(plan.turn.tick,plan.turn.side,plan.turn.title,plan.turn.detail,plan.turn.title==='反超'?134:90)
  for(const c of plan.cues){
    const s=frames[c.tick]
    if(c.title==='近距交汇')offer(c.tick,c.side,c.title,c.detail,second?121:66)
    if(c.title==='机动脱险')offer(c.tick,c.side,'摆脱追击','来弹从机旁掠过',84)
    const hit=s.strikes?.[c.side]
    if(!hit||hit.tick!==s.tick||hit.fatal)continue
    const rocket=s.contacts.find(m=>m.owner===c.side&&m.kind==='chaser'&&m.part)
    const weapon=impactLabel(s,c.side,rocket?.card?missiles[rocket.card].name:'机炮')
    if(rocket||hit.loss>=18)offer(s.tick,c.side,rocket?'导弹命中':'近距重击',
      weapon+'命中'+zoneName(hit),(second?128:78)+Math.min(38,hit.loss),rocket?.id)
  }
  return choices.sort((a,b)=>b.rank-a.rank||b.moment.beat-a.moment.beat)[0]?.moment
}

// A 5.2 s interstitial uses a second angle and a continuous slow push
// through the decisive action. The official clock stays at the last tick.
export function replayTick(clip:Insert,seconds:number){
  const u=clamp(seconds/replayLength,0,1)
  const offset=u<.4?u*1.45:u<.8?.58+(u-.4)*.39:.736+(u-.8)*1.32
  return clip.start+(clip.stop-clip.start)*offset
}

function commentary(frames:Match[],from:number,plan:Rundown){
  const lines=new Map<number,string>()
  let trailing:Slot|undefined,held=0
  const recent=[-Infinity,-Infinity]
  for(let t=from;t<frames.length;t++){
    const s=frames[t]
    if(!s)continue
    const tail=behindTarget(s)
    if(tail!==trailing){held=t;trailing=tail}
    if(tail!==undefined&&t-held>HZ*.56)recent[tail]=t
    if(t%15)continue
    const d=skyDist(...s.p),prev=frames[Math.max(from,t-HZ)]
    const closing=prev?skyDist(...prev.p)-d:0
    const focus=shotAt(plan,t).focus
    const a=s.p[focus],b=s.p[1-focus],gap=Math.round(a.y-b.y)
    let text=''
    const sight=relative(a,b)
    if(tail!==undefined&&t-held>HZ*.56)text=t-recent[1-tail]<HZ*9?'咬尾关系逆转':'持续占据后方'
    else if(d>1200&&closing>260)text='高速接近　'+Math.round(closing)+' m/s'
    else if(closing< -165)text='拉开间距'
    else if(Math.abs(gap)>210)text=(gap>0?'高出对手 ':'低于对手 ')+Math.abs(gap)+' m'
    else if(d<1250&&Math.hypot(sight.right,sight.up)<.105)text='机头对准目标'
    else if(d<960&&s.p.every(p=>Math.abs(p.bank)>.78&&Math.abs(p.turn)>.06))text='近距盘旋'
    if(text)lines.set(t,text)
  }
  return lines
}
export function programmeEdit(frames:Match[],from:number,plan:Rundown,second=false):Edit{
  const end=frames.length-1,beats=new Float32Array(end+1)
  const passages=quietPassages(frames,from,plan)
  for(let t=from;t<=end;t++)beats[t]=paceAt(plan,t)
  for(const {start,stop,rate} of passages){
    const edge=Math.min(HZ*.95,(stop-start)*.23)
    for(let t=start;t<stop;t++)beats[t]=1+(rate-1)*ease(Math.min(t-start,stop-t)/edge)
  }
  // Pick an intact, clear section of the survivor's flight for the
  // scorecard. It is presentation footage and never written to history.
  const winner=frames[end].winner
  let portrait=from,best=-Infinity
  if(winner===0||winner===1)for(let t=from;t<end-85;t+=12){
    const s=frames[t],p=s.p[winner]
    const value=Math.min(1,skyDist(...s.p)/650)-Math.abs(p.bank)*.22-Math.abs(p.pitch)*.7-
      Math.abs(p.rollVelocity)*.6-(p.clouded?3:0)-(s.projectiles.length ? .42 : 0)+t/end*.24
    if(value>best){best=value;portrait=t}
  }
  // Keep the closer escort rig in hard rolls or tight pursuits. A distant
  // long lens works best when there is room to pan along a stable bearing.
  const flybys=new Set<number>()
  for(const shot of plan.shots){
    if(shot.label!=='伴飞'||shot.stop-shot.start<2*HZ)continue
    const s=frames[Math.floor((shot.start+shot.stop)/2)],p=s.p[shot.focus]
    if(!p.clouded&&skyDist(...s.p)>1050&&Math.abs(p.rollVelocity)<.8&&Math.abs(p.turn)<.2)flybys.add(shot.start)
  }
  return {beats,passages,insert:chooseReplay(frames,from,plan,second),comment:commentary(frames,from,plan),portrait,flybys}
}

// Integrate each boundary in *display* time. Even a dropped frame while
// accelerating cannot project the fast rate across a protected attack.
export function playThrough(edit:Edit,start:number,seconds:number){
  let pos=start,left=seconds*HZ
  const end=edit.beats.length-1
  while(left>0&&pos<end){
    const t=Math.floor(pos),rate=edit.beats[t]||1,cost=(t+1-pos)/rate
    if(left<cost)return pos+left*rate
    pos=t+1;left-=cost
  }
  return pos
}

export function cameraAt(plan:Rundown,edit:Edit,tick:number,compact:boolean,second:boolean):Shot{
  const shot=shotAt(plan,tick)
  const passage=compact&&edit.passages.find(p=>p.chart&&tick>=p.start&&tick<p.stop)
  if(passage)return {start:passage.start,stop:passage.stop,mode:2,label:'战术俯瞰',focus:shotAt(plan,passage.start).focus}
  if(shot.label==='出场')return {...shot,lens:shot.focus===0?'reveal':'flyby',flip:shot.focus===0?second:!second}
  if(edit.flybys.has(shot.start))
    return {...shot,lens:'flyby',flip:second}
  if(second&&shot.missile!==undefined)return {...shot,mode:9,focus:opposite(shot.focus),lens:'incoming',label:'来弹'}
  return shot
}

export type StudioShot={kind:'review'|'portrait',tick:number,shot:Shot,progress:number}
export function studioShot(edit:Edit,frames:Match[],after:number,elapsed:number,withReview:boolean):StudioShot|undefined{
  if(elapsed<after)return
  const clip=withReview?edit.insert:undefined
  const age=elapsed-after
  if(clip&&age<replayLength){
    const tick=replayTick(clip,age),progress=age/replayLength
    const first=progress<.38
    // Establish both jets, then hold one uninterrupted profile of the
    // receiving aircraft through the hit. No live chase swaps in a salvo.
    const focus=first?clip.focus:opposite(clip.focus)
    const shot:Shot={focus,start:clip.start,stop:clip.stop,label:'回看',mode:first?9:7,
      lens:first?undefined:'replay',
      progress:first?progress/.38:(progress-.38)/.62,flip:clip.focus===0}
    return {kind:'review',tick,shot,progress}
  }
  const end=frames.at(-1)!,winner=end.winner
  if((winner!==0&&winner!==1)||end.tick-edit.portrait<85||end.court?.verdict==='forfeit')return
  const progress=Math.min(1,(age-(clip?replayLength:0))/5.6)
  const tick=edit.portrait+progress*82
  return {kind:'portrait',tick,progress,shot:{start:edit.portrait,stop:edit.portrait+83,mode:7,
    focus:winner,label:'胜者',lens:'winner',progress}}
}
