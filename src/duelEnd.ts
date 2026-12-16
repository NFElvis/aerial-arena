import {HZ,clamp,type Match,type Slot} from './core.ts'
import {replayBetween} from './interpolate.ts'
import {framing,type CloseUp} from './finaleCamera.ts'
export type {CloseUp} from './finaleCamera.ts'

// The last simulation snapshot remains authoritative. Only presentation
// time runs here, never flight controls, scoring, AI, or the replay slider.
export function endingPlan(last:Match,from:number,player:Slot|null){
  const {winner,p,tick}=last
  if(last.free||winner===null)throw new Error('对局尚未结束')
  const timed=last.reason==='时间结束'
  const subject:Slot=p[0].life<=0?0:1
  const available=timed?0:Math.max(0,tick-from)
  // Allow the two-shot a full second or skip the cut in a short recording.
  // The first 42 ticks run continuously from 1× down to 0.4×.
  const wide=available>=84?1:0
  const lead=wide?84:Math.min(42,available)
  // Reserve a readable beat at the slowest speed before contact. Integrate
  // the speed ramp so the cut, the final frame and scrubbing all agree.
  const slow=Math.min(6,lead),rate=wide?.04:.1,linger=wide?.4:0
  const ramp=(slow/HZ-linger*rate)/((.4+rate)*.5)
  const run=wide+(lead-42*wide-slow)/(HZ*.4),pre=run+ramp+linger
  const verdict=winner===2?'平局':player===null?(winner===0?'蓝方获胜':'红方获胜'):
    winner===player?'胜利':'落败'
  const gap=Math.abs(p[0].life-p[1].life)
  const detail=timed?(gap?'剩余机况相差 '+gap+' 个百分点':'双方剩余机况相同'):
    last.reason==='空中相撞'&&winner===2?'空中相撞 · 双方出局':
    winner===2?'双方同时出局':(subject?'红方':'蓝方')+' · '+last.reason
  const burst=pre+(p[subject].crashed?.045:.135)
  return {timed,subject,pre,lead,wide,run,ramp,rate,burst,tick,verdict,detail,duration:timed?3.65:burst+1.88,
    ...framing(last,subject)}
}
export type Ending=ReturnType<typeof endingPlan>
export function endingOffset(seconds:number){
  if(seconds===0)return '出局瞬间'
  const value=Math.abs(seconds)
  return (seconds>0?'+':'−')+(value<.1?Math.max(1,Math.round(value*1000))+' 毫秒':value.toFixed(2)+' 秒')
}
export function practiceDuration(ticks:number){
  return ticks<HZ/10?'不足 0.1 秒':(ticks/HZ).toFixed(1)+' 秒'
}

// Always present the approach and the recorded contact on distinct paints,
// even if a slow display delivers multiple ticks in a single callback.
export function advanceEnding(plan:Ending,t:number,delta:number){
  const next=t+delta
  if(plan.timed)return next
  if(t<plan.wide&&next>=plan.wide)return plan.wide
  const approach=plan.pre-.083
  if(t<approach&&next>=approach)return approach
  if(t<plan.pre&&next>=plan.pre)return plan.pre
  if(t<plan.burst&&next>=plan.burst)return plan.burst
  return next
}

export function endingShot(plan:Ending,frames:Match[],elapsed:number){
  const {tick,lead,pre,timed,heading,side,subject,run,ramp,rate,burst,wide,tilt,pair}=plan
  const age=elapsed-pre
  const after=elapsed-burst
  const close:CloseUp|undefined=timed?undefined:{heading,side,tilt,pair,pan:clamp(age,-pre,2.1),after,at:plan.at}
  const u=clamp(elapsed-run,0,ramp)
  const t=Math.min(elapsed,wide)
  const progress=t*(1-.3*t)+(elapsed-t)*.4-(.4-rate)*((ramp?u*u/(2*ramp):0)+Math.max(0,elapsed-run-ramp))
  const renderTick=age>=0?tick:clamp(tick-lead+progress*HZ,tick-lead,tick)
  const at=Math.ceil(renderTick)
  const image=renderTick===at?frames[at]:replayBetween(frames[at-1],frames[at],renderTick-at+1)
  return {image,renderTick,close,subject,establish:elapsed<wide,reveal:timed||after>=.34,
    effect:timed||after<=0?0:.34*after+.19*after*after}
}
