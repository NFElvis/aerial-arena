import {HZ,clamp,type Match,type Slot} from './core.ts'
import {replayBetween} from './interpolate.ts'

// The last simulation snapshot remains authoritative. Only presentation
// time runs here, never flight controls, scoring, AI, or the replay slider.
export function endingPlan(last:Match,from:number,player:Slot|null){
  const {winner,p,tick}=last
  if(last.free||winner===null)throw new Error('对局尚未结束')
  const timed=last.reason==='时间结束'
  const subject:Slot=p[0].life<=0?0:1
  const lead=timed?0:Math.min(42,Math.max(0,tick-from))
  // Ease down from 0.4× to 0.1× over the last six recorded frames.
  const slow=Math.min(6,lead),ramp=slow/(HZ*.25)
  const run=(lead-slow)/(HZ*.4),pre=run+ramp
  const verdict=winner===2?'平局':player===null?(winner===0?'蓝方获胜':'红方获胜'):
    winner===player?'胜利':'落败'
  const gap=Math.abs(p[0].life-p[1].life)
  const detail=timed?(gap?'剩余机况相差 '+gap+' 个百分点':'双方剩余机况相同'):
    winner===2?'双方同时出局':(subject?'红方':'蓝方')+' · '+last.reason
  const burst=pre+(p[subject].crashed?.045:.135)
  return {timed,subject,pre,lead,run,ramp,burst,tick,verdict,detail,duration:timed?3.15:burst+1.72,
    yaw:p[subject].yaw,side:subject===0?1:-1}
}
export type Ending=ReturnType<typeof endingPlan>
export type CloseUp={yaw:number,side:number,pan:number,after:number}
export function practiceDuration(ticks:number){
  return ticks<HZ/10?'不足 0.1 秒':(ticks/HZ).toFixed(1)+' 秒'
}

// Always present the approach and the recorded contact on distinct paints,
// even if a slow display delivers multiple ticks in a single callback.
export function advanceEnding(plan:Ending,t:number,delta:number){
  const next=t+delta
  if(plan.timed)return next
  const approach=plan.pre-.083
  if(t<approach&&next>=approach)return approach
  if(t<plan.pre&&next>=plan.pre)return plan.pre
  if(t<plan.burst&&next>=plan.burst)return plan.burst
  return next
}

export function endingShot(plan:Ending,frames:Match[],elapsed:number){
  const {tick,lead,pre,timed,yaw,side,subject,run,ramp,burst}=plan
  const age=elapsed-pre
  const after=elapsed-burst
  const close:CloseUp|undefined=timed?undefined:{yaw,side,pan:clamp(age,-pre,1.9),after}
  const u=clamp(elapsed-run,0,ramp)
  const progress=elapsed*.4-(ramp?.15*u*u/ramp:0)
  const renderTick=age>=0?tick:clamp(tick-lead+progress*HZ,tick-lead,tick)
  const at=Math.ceil(renderTick)
  const image=renderTick===at?frames[at]:replayBetween(frames[at-1],frames[at],renderTick-at+1)
  return {image,renderTick,close,subject,reveal:timed||after>=.34,
    effect:timed||after<=0?0:.34*after+.19*after*after}
}
