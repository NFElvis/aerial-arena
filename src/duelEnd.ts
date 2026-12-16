import {HZ,clamp,type Match,type Slot} from './core.ts'
import {interpolate} from './interpolate.ts'

// The last simulation snapshot remains authoritative. Only presentation
// time runs here, never flight controls, scoring, AI, or the replay slider.
export function endingPlan(last:Match,from:number,player:Slot|null){
  const {winner,p,tick}=last
  if(last.free||winner===null)throw new Error('对局尚未结束')
  const timed=last.reason==='时间结束'
  const subject:Slot=p[0].life<=0?0:1
  const lead=timed?0:Math.min(42,Math.max(0,tick-from))
  const pre=lead/(HZ*.4)
  const verdict=winner===2?'平局':player===null?(winner===0?'蓝方获胜':'红方获胜'):
    winner===player?'胜利':'落败'
  const gap=Math.abs(p[0].life-p[1].life)
  const detail=timed?(gap?'剩余机况相差 '+gap+' 个百分点':'双方剩余机况相同'):
    winner===2?'双方同时出局':(subject?'红方':'蓝方')+' · '+last.reason
  return {timed,subject,pre,lead,tick,verdict,detail,duration:timed?3.15:pre+1.72,
    yaw:p[subject].yaw,side:subject===0?1:-1}
}
export type Ending=ReturnType<typeof endingPlan>
export type CloseUp={yaw:number,side:number,pan:number}
export function practiceDuration(ticks:number){
  return ticks<HZ/10?'不足 0.1 秒':(ticks/HZ).toFixed(1)+' 秒'
}

export function endingShot(plan:Ending,frames:Match[],elapsed:number){
  const {tick,lead,pre,timed,yaw,side,subject}=plan
  const age=elapsed-pre
  const close:CloseUp|undefined=timed?undefined:{yaw,side,pan:clamp(age,-pre,1.72)}
  const renderTick=age>=0?tick:clamp(tick+age*HZ*.4,tick-lead,tick-1)
  const at=Math.ceil(renderTick)
  const image=renderTick===at?frames[at]:interpolate(frames[at-1],frames[at],renderTick-at+1)
  return {image,renderTick,close,subject,reveal:timed||age>=.18,
    effect:timed||age<0?0:.01+.38*age+.16*age*age}
}
