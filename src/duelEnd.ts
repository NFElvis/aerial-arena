import {HZ,clamp,skyDist,type Match,type Slot} from './core.ts'
import {replayBetween} from './interpolate.ts'
import {aftermath,breaks,confirmedLoss,lastContact,wingRelease} from './aftermath.ts'
import {filmedFlight} from './finishStory.ts'
import {finalDamage,finishingHit} from './hitFeedback.ts'
import {fleet} from './fleet.ts'
import {framing,type CloseUp} from './finaleCamera.ts'
export type {CloseUp} from './finaleCamera.ts'

function motionTime(t:number){return .34*t+.19*t*t}
function screenTime(t:number){return (Math.sqrt(.34**2+.76*t)-.34)/.38}

// The last simulation snapshot remains authoritative. Only presentation
// time runs here, never flight controls, scoring, AI, or the replay slider.
export function endingPlan(last:Match,from:number,player:Slot|null,frames?:Match[]){
  const {winner,p,tick}=last
  if(last.free||winner===null)throw new Error('对局尚未结束')
  const timed=last.reason==='时间结束'
  const subject:Slot=p[0].life<=0?0:1
  // A take-over or a partial recording can have a gap before the ending.
  // Never cross a gap when cutting back to the opening of a shot.
  let first=tick
  if(frames&&!timed){
    const floor=Math.max(from,tick-3*HZ-37)
    while(first>floor&&frames[first-1]?.tick===first-1)first--
  }
  const available=timed?0:Math.max(0,tick-(frames?first:from))
  const paths=timed?undefined:aftermath(last)
  const fate=paths?.[subject].kind
  const defending=player===subject&&winner!==2
  const mark=lastContact(last,subject)
  const strike=finishingHit(last)
  const ignition=!!confirmedLoss(last,subject)
  const cannon=!!frames&&available>=84&&ignition&&mark?.kind==='bolt'
  const route=filmedFlight(last,frames,subject,first)
  const near=!!frames&&available>=84&&mark?.kind==='bolt'&&skyDist(...p)<330
  const span=route?route.first+route.travel:cannon?1.02:frames&&!timed&&winner!==2?1.36:1
  const wide=route||available>=84?span:0
  const tail=route?route.tail:Math.min(cannon?25:42,available)
  const lead=route?tick-route.start:Math.min(available,tail+Math.round(wide*HZ*.7))
  // Reserve a readable beat at the slowest speed before contact. Integrate
  // the speed ramp so the cut, the final frame and scrubbing all agree.
  const direct=mark?.kind==='chaser'&&!mark.splash
  const rupture=direct&&fate==='breakup'
  const fast=direct||cannon||ignition&&!!mark?.splash
  const slow=Math.min(6,lead),rate=wide?(fast?.115:.04):.1,linger=wide?(fast?.115:.4):0
  const ramp=(slow/HZ-linger*rate)/((.4+rate)*.5)
  const run=wide+(tail-slow)/(HZ*.4),pre=run+ramp+linger
  const verdict=winner===2?'平局':player===null?(winner===0?'蓝方获胜':'红方获胜'):
    winner===player?'胜利':'落败'
  const gap=Math.abs(p[0].life-p[1].life)
  const side=subject?'红方':'蓝方'
  const detail=timed?(gap?'剩余机况相差 '+gap+' 个百分点':'双方剩余机况相同'):
    last.reason==='空中相撞'&&winner===2?'空中相撞 · 双方出局':
    winner===2?'双方同时出局':strike?side+'被击毁  /  '+finalDamage(strike):side+' · '+last.reason
  const violent=!!fate&&breaks(fate)
  const burst=pre+(p[subject].crashed?.045:rupture?.035:violent?.135:.056)
  const loose=fate==='wing'?wingRelease:paths?.[subject].sever
  const tear=ignition&&loose!==undefined&&loose<paths![subject].limit?burst+screenTime(loose):Infinity
  const flare=ignition?pre+(rupture?.17:.215):Infinity
  const stop=screenTime(paths?.[subject].limit??Infinity)
  const lingerAfter=violent?2.04:clamp(stop+.39,1,2.46)
  const salute=!!frames&&!timed&&winner!==2&&!defending&&available>=42&&
    (paths?.[winner].limit??0)>motionTime(lingerAfter+1.46)
  const hero=salute?burst+lingerAfter:Infinity
  const duration=timed?3.65:burst+lingerAfter+(salute?1.46:0)
  // A comeback line must be earned in this match. Only use whole recorded
  // frames and never count the opponent's final drop as an earlier lead.
  let deficit=0
  if(salute&&frames)for(let i=from;i<tick;i++){
    const prior=frames[i]
    if(prior)deficit=Math.max(deficit,prior.p[subject].life-prior.p[winner].life)
  }
  const survivor=winner===2?'':fleet[p[winner].jet].name+'  ·  剩余机况 '+p[winner].life+'%'
  const closing=(deficit>=20?'曾落后 '+deficit+' 点  /  ':'')+survivor
  return {timed,subject,winner,paths,route,near,defending,tail,pre,lead,wide,run,ramp,rate,burst,tick,verdict,
    detail,duration,hero,closing,deficit,violent,rupture,ignition,flare,tear,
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
  if(plan.route&&t<plan.route.release&&next>=plan.route.release)return plan.route.release
  if(plan.route&&t<plan.route.first&&next>=plan.route.first)return plan.route.first
  if(t<plan.wide&&next>=plan.wide)return plan.wide
  const approach=plan.pre-.083
  if(t<approach&&next>=approach)return approach
  if(t<plan.pre&&next>=plan.pre)return plan.pre
  if(t<plan.burst&&next>=plan.burst)return plan.burst
  // Even with a large GPU delay the first close-up must include the fire
  // at its widest, and the next one should show the two parts separating.
  if(t<plan.flare&&next>=plan.flare)return plan.flare
  const separated=plan.tear+.155
  if(t<separated&&next>=separated)return separated
  if(t<plan.hero&&next>=plan.hero)return plan.hero
  return next
}

// A sharp first movement opens up the fracture in the hit beat. Rejoin
// the normal fall clock before the camera hands off to the survivor.
export function debrisTime(t:number,rupture:boolean){
  if(t<=0)return 0
  if(!rupture||t>=.86)return motionTime(t)
  const u=clamp((t-.18)/.68,0,1)
  return motionTime(t)+.109*(1-Math.exp(-t/.10))*(1-u*u*(3-2*u))
}

export function endingShot(plan:Ending,frames:Match[],elapsed:number){
  const {tick,lead,pre,timed,heading,side,subject,run,ramp,rate,burst,wide,tilt,pair}=plan
  const age=elapsed-pre
  const after=elapsed-burst
  const close:CloseUp|undefined=timed?undefined:{heading,side,tilt,pair,pan:clamp(age,-pre,2.1),after,
    at:plan.at,falling:!plan.violent,airburst:plan.airburst}
  const u=clamp(elapsed-run,0,ramp)
  const t=Math.max(0,elapsed-wide)
  const progress=t*.4-(.4-rate)*((ramp?u*u/(2*ramp):0)+Math.max(0,elapsed-run-ramp))
  let renderTick=age>=0?tick:clamp(tick-plan.tail+progress*HZ,tick-lead,tick)
  if(elapsed<wide){
    const r=plan.route
    if(r)renderTick=elapsed<r.first?r.start+(r.entry-r.start)*elapsed/r.first:
      r.entry+(tick-plan.tail-r.entry)*(elapsed-r.first)/r.travel
    else{
      const f=elapsed/wide
      renderTick=tick-lead+(lead-plan.tail)*f*(1-.3*f)/.7
    }
  }
  const at=Math.ceil(renderTick)
  const image=renderTick===at?frames[at]:replayBetween(frames[at-1],frames[at],renderTick-at+1)
  return {image,renderTick,close,subject,establish:elapsed<wide,reveal:timed||after>=(plan.ignition?.72:.34),
    effect:timed?0:debrisTime(after,plan.rupture)}
}
