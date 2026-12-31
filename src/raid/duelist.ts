import {since} from './rules.ts'
import {ahead,angle,clamp,position,relative} from '../core.ts'
import type {VisibleObservation} from '../core.ts'
import {aimPoint} from '../e8/gunnery.ts'
import {Vector3} from 'three'
import {frameOf} from '../projectiles.ts'
import {XF_Muzzle} from './aceModelLayout.ts'
import {X39_Muzzle} from './aceModel39Layout.ts'
import {X01_Muzzle} from './aceModel01Layout.ts'
import {talonReady,trackTalon} from './talon.ts'
import {beforeFlight} from './aceTactics.ts'
import type {World} from './physicsPilot.ts'
import type {Raid,RaidInput,RaidPlane,RaidRound} from './types.ts'

// Shared R2/R3 equipment. Timings are ticks, muzzle velocity in metres/tick.
export const frostWarning=30, talonCount=6, talonStride=33
const sat=(n:number)=>clamp(n,0,1)

function shortPass(s:Raid){
  const a=s.p[0]
  if(a.stage===3||a.talonBurst)return true
  if(since(s.config.rules,9)&&a.relic&&!a.modules?.control.disabled&&
    (a.stage===2||s.phase?.merge!==undefined))return true
  // With two pursuers closing from different headings there may be
  // only one brief nose crossing before the next defensive turn.
  if(!since(s.config.rules,7)||a.stage!==2||a.modules?.control.disabled)return false
  const tracks=(s as World).tracks
  let nearby=0
  for(let i=1;i<tracks.length;i++){
    if(!s.p[i].life||tracks[i].sight?.tick!==s.tick)continue
    const b=s.p[i]
    if(Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)<1350&&++nearby>=2)return true
  }
  return false
}

// Called only inside the current-visibility gate. Input consists of our
// aircraft and visual geometry, not the opponent's stick, cooldown or ammo.
export function duelistBias(a:RaidPlane,held:boolean,d:number,angle:number,threat:number,speed:number,life:number){
  const pressing=sat((.37-threat)/.29)*sat((1750-d)/1100)
  const behind=angle>1.52&&pressing>.4
  const shot=sat((.36-angle)/.22)*sat((1640-d)/700)
  const recoverable=held?Math.min(.9,(a.frostWindup??0)*.033)+(a.talonBurst ? .55 : 0):0
  const exposed=shot*(sat((193-speed)/65)*.39+sat((56-life)/40)*.55)
  // An attacker already in our sights can be removed faster than we
  // can reverse. When surrounded favour the next real crossing window.
  return recoverable+exposed+shot*(a.stage===3 ? .85 : .3)+(behind ? .56 : .29)*pressing
}

function barrelAim(o:VisibleObservation,lag:number,stride:number){
  const {self:a,other:b}=o
  const muzzle=(a as RaidPlane).relic?X01_Muzzle:(a as RaidPlane).duel?X39_Muzzle:XF_Muzzle
  const at=new Vector3(...muzzle).applyQuaternion(frameOf(a)).add(a)
  const moving=(a as RaidPlane).inertial
  if(moving)stride-=2.5
  let t=o.target.range/(stride*60)
  let x=0,y=0,z=0
  for(let i=0;i<3;i++){
    x=b.x-at.x+b.vx*(t+lag)-a.vx*(moving?t+lag:lag)
    y=b.y-at.y+b.vy*(t+lag)-a.vy*(moving?t+lag:lag)
    z=b.z-at.z+b.vz*(t+lag)-a.vz*(moving?t+lag:lag)
    t=Math.hypot(x,y,z)/(stride*60)
  }
  return relative(a,{x:a.x+x,y:a.y+y,z:a.z+z})
}

export function duelistPilot(s:Raid,o:VisibleObservation,base:RaidInput):RaidInput{
  const a=s.p[0],b=o.other,r=o.target,d=r.range,stage=a.stage??1,hard=s.config.boss==='elite'
  const off=Math.hypot(r.right*Math.cos(a.pitch),r.up),c={...base}
  // The flight leader may only count contacts actually visible this step.
  // An unseen wingman cannot change the ingress or the release envelope.
  const tracks=(s as World).tracks
  const surrounded=tracks.length>=4&&tracks.slice(1).every((t,i)=>t.sight?.tick===s.tick&&s.p[i+1].life>0)
  const low=o.clearance<410||a.y-o.terrainAhead<340+Math.max(0,-a.vy)*2
  const free=!low&&o.edge>1200&&!o.obstacleAhead&&!a.returnTurn&&!a.returnDive&&!a.lowAssist&&a.y<3680
  const threat=o.incomingTime!==null&&o.incomingTime<1.86
  const side=Math.sign(r.right||1)
  const along=(a.vx*b.vx+a.vy*b.vy+a.vz*b.vz)/Math.max(1,a.speed*b.speed)
  const closing=((b.x-a.x)*(a.vx-b.vx)+(b.y-a.y)*(a.vy-b.vy)+(b.z-a.z)*(a.vz-b.vz))/Math.max(1,d)
  const crossing=off>.8&&d<1480&&a.speed<238&&Math.abs(a.bank)>.68
  const overshoot=off>1.82&&d<880&&along>.35&&closing>-16&&o.clearance>610
  const vertical=r.up>.22&&Math.abs(r.right)<1.45&&d<1230&&o.clearance>520
  const ready=!a.modules?.vector.disabled&&!a.vectorRest&&!a.vectorTime&&a.engine<.55&&a.boost>13&&!a.stalled&&
    a.speed>151&&a.speed<252&&Math.abs(a.pitch)<.81
  const reverse=stage===3&&d<990&&off>1.62&&Math.abs(a.bank)>.56
  c.vector=!a.duel&&ready&&free&&!threat?side*(overshoot?2:vertical?3:reverse?4:crossing?1:0):0
  if(c.vector||a.vectorTime||free&&a.speed<(a.boosting?196:177)&&!a.stalled&&a.boost>(a.boosting?1:22)){
    c.thrust=1;c.boost=true;c.flaps=false
  }
  let flareGate=hard?.74:.67
  if(since(s.config.rules,10)&&o.incomingTime!==null){
    if(a.modules?.radar.disabled){
      flareGate=.34
    }else{
      let bestEta=Infinity,nearestQ:RaidRound|undefined
      for(const q of s.projectiles){
        if(q.kind!=='chaser'||q.target!==0||q.passed)continue
        const eta=Math.hypot(q.x-a.x,q.y-a.y,q.z-a.z)/Math.max(1,q.pace)
        if(eta<bestEta){bestEta=eta;nearestQ=q}
      }
      if(nearestQ&&nearestQ.owner>0){
        const qDir=new Vector3(nearestQ.x-a.x,nearestQ.y-a.y,nearestQ.z-a.z).normalize()
        const hasWingSight=s.p.some((p,k)=>k>0&&k!==nearestQ!.owner&&p.life>0&&tracks[k]?.sight?.tick===s.tick&&
          Math.hypot(p.x-a.x,p.y-a.y,p.z-a.z)<2000)
        const focusDir=s.target[0]>0&&s.p[s.target[0]].life?position(s.p[s.target[0]]).sub(a).normalize():ahead(a)
        if(hasWingSight&&nearestQ.owner!==s.target[0]&&qDir.dot(focusDir)<0.5&&ahead(a).dot(qDir)<0.65)
          flareGate=hard?.44:.40
      }
    }
  }
  if(o.incomingTime!==null&&o.incomingTime<flareGate&&a.flares&&!a.flareCD)c.flare=true

  // Intercept offset, then turn across the merge. Terrain and a credible
  // threat always take priority over the opening line.
  if(stage===1&&free&&!threat&&d>2840&&off<.75&&!a.departure){
    const lane=(a.style<.5?-1:1)*sat((d-2840)/1350)
    c.thrust=1;c.boost=a.boost>42&&a.speed<257
    // A broad formation can bracket a wide offset. Intercept the nearest
    // lane before all of the observed contacts can point at the same pass.
    c.right=clamp((r.right+lane*(surrounded ? .085 : hard ? .21 : .14))*1.56)
    c.up=clamp((surrounded ? .075 : .13)-1.54*a.pitch-.05*lane)
    c.cursorX=c.cursorY=undefined
  }
  if(free&&!threat&&a.vectorTime){
    const roll=a.vectorMode===2,side=a.vectorSide??1
    const arc=roll&&a.vectorTime<27?-side:side
    c.cursorX=c.cursorY=undefined
    c.right=arc
    c.up=roll?clamp((a.vectorTime>27 ? .35 : .16)-a.pitch,-.4,.84):clamp(r.up*1.2+.25,-.22,.77)
    if(roll)c.bankKey=arc
  }else if(free&&stage>1&&off>1.42&&d<1520&&!a.stalled&&a.speed>116){
    // When a target crosses the rear seam, avoid reversing the roll every
    // decision. Pull the line through the turn until its bearing resolves.
    const side=off>2.37&&Math.abs(a.bank)>.65?-Math.sign(a.bank):Math.sign(r.right||1)
    c.right=side;c.up=clamp((b.y-a.y)*.00053-a.pitch*1.7,-.48,.54)
    c.cursorX=c.cursorY=undefined
    c.thrust=1
  }else if(free&&!threat&&off<.16&&d<1070&&d>155){
    c.thrust=clamp(.54+(b.speed+14-a.speed)*.022)
    if(a.speed>b.speed+22)c.boost=false
  }

  // Retain the two paired rails through the opening interception.
  const quick=since(s.config.rules,6)&&stage===3
  const standard=!!a.stock?.includes('M')
  const formation=since(s.config.rules,7)&&stage>1&&tracks.slice(1).filter((t,i)=>t.sight?.tick===s.tick&&s.p[i+1].life>0).length>1
  // The short single-rail shot fits the crossing of a retreating attacker.
  // Keep a paired lock already warming. A fresh tail angle is worth more
  // than sending an extra seeker after the same aircraft.
  const snap=formation&&(d<1450||closing<77&&d<1850||off>.17&&d<1630)
  // A fleeting nose pass is usually too short to warm the paired rails.
  // Keep an existing lock and use single rounds for new crossing shots.
  const brief=standard&&(quick||snap)&&(a.lock?a.missile==='standard':snap||d<1050||closing>145)
  const twin=stage>=2&&!brief&&!a.modules?.radar.disabled&&!!a.stock?.includes('D')
  c.select=twin?'twin':standard?'standard':undefined
  const predicted=d-closing*.48
  c.missile=!a.recycle&&off<(formation&&!twin?.44:.354)&&(
    twin?d>270&&d<(hard?2010:1880)&&predicted>130:
      standard&&d>(formation?205:255)&&d<(hard||surrounded?2940:2660)&&predicted>160)
  if(formation&&s.projectiles.some(q=>q.owner===0&&q.kind==='chaser'&&q.target===s.target[0]&&!q.passed))c.missile=false
  if(!a.reload&&d>56&&d<1240&&off<.45&&!a.modules?.control.disabled){
    const stride=shortPass(s)?talonStride:26
    const aim=barrelAim(o,.05,stride)
    const aligned=Math.hypot(aim.up,aim.right*Math.cos(a.pitch))<(since(s.config.rules,9)?.044:quick?.053:.032)+7/d
    c.fire=aligned||stage<3&&base.fire
    if(free&&!threat&&c.cursorX!==undefined&&c.cursorY!==undefined){
      const fast=barrelAim(o,.17,stride),prior=aimPoint(o,.17)
      c.cursorX=clamp(c.cursorX+1.48*angle(fast.right-prior.right))
      c.cursorY=clamp(c.cursorY+1.48*(fast.up-prior.up))
    }
  }
  return c
}

function keepRailReady(s:World,id:number){
  const a=s.p[0]
  if(a.stage!==3||!a.powerUnit?.lance||a.vent)return false
  if(a.run?.leg==='attack'&&s.tick-a.run.since<=80)return true
  if(s.tracks[id].sight?.tick!==s.tick-1||a.powerUnit.ready>s.tick+99)return false
  const b=s.p[id],r=relative(a,b)
  if(r.range<605||r.range>3120||Math.abs(r.up)>.75)return false
  const back=relative(b,a)
  return Math.abs(r.right)*Math.cos(a.pitch)<.78&&Math.hypot(back.right*Math.cos(b.pitch),back.up)<.81
}

// Clock and trigger state live in the replayable aircraft snapshot. Every
// override, including a long held request, must see the same warning window.
export function duelistBefore(s:Raid,action:RaidInput){
  const a=s.p[0],id=s.target[0],hard=s.config.boss==='elite'
  if(since(s.config.rules,10)){
    if(a.moduleStun&&a.moduleStun>0){
      a.moduleStun--
      action.fire=false;action.missile=false;action.vector=0;a.talonBurst=0
    }
  }
  // Interlock the rails in the first chapter, including during replay
  // or a manual override. No stored lock to cash in on transformation.
  if(a.relic&&a.stage===1){
    a.lock=0;a.recycle=Math.max(a.recycle,2)
    action.missile=false;action.pod=false
    if(action.fire){
      const seen=(s as World).tracks[id].sight?.tick===s.tick-1
      const r=seen?relative(a,s.p[id]):null
      if(!r||r.range>1260||r.range<118||Math.hypot(r.right*Math.cos(a.pitch),r.up)>.29)
        action.fire=false
    }
  }
  const pair=a.missile==='twin'
  // The emitter and missile seeker share a tracking channel. Reserve it
  // throughout a committed shot so the pilot gets one readable warning.
  const recover=since(s.config.rules,7)&&a.ventStart!==undefined&&s.tick-a.ventStart<82
  const protect=since(s.config.rules,7)&&(
    recover||keepRailReady(s as World,id)||
    s.projectiles.some(q=>q.special==='fence'&&q.target===id&&q.pop!==undefined&&q.pop>=s.tick))
  const shared=since(s.config.rules,7)&&a.arsenal?.kind==='salvo'&&a.arsenal.target!==id&&
    !a.arsenal.spread?.some(x=>x.id===id)
  const reserved=a.relic&&(!!a.shoulder?.locking||!!a.arsenal&&!shared||!!a.vent&&!a.interceptor||protect)
  // A close overshoot leaves little room for a seeker turn. Keep the
  // tracking channel clear for the gun until the separation opens up.
  const over=a.drive&&a.tactics?.last===13&&s.tick-a.tactics.since<260&&(s as World).tracks[id].sight?.tick===s.tick-1&&position(a).distanceTo(s.p[id])<276
  if(!over&&!reserved&&pair&&(a.stage??1)>=2&&!a.modules?.radar.disabled&&!a.recycle&&a.lock>=5&&a.stock?.includes('D')&&s.p[id].life>0){
    a.frostWindup=a.frostTarget===id?Math.min(frostWarning,(a.frostWindup??0)+1):1
    a.frostTarget=id
    if(a.frostWindup===1)s.events.push({type:'warning',tick:s.tick,actor:0,target:id,
      detail:'霜刃锁定',weapon:'frost',value:frostWarning})
  }else{a.frostWindup=0;a.frostTarget=-1}
  if(pair&&(a.frostWindup??0)<frostWarning)action.missile=false
  if(a.drive){
    trackTalon(s as World)
    // The high-rate belt and standard ammunition use one breech.
    // A prepared pass commits the gun until the sight is lost or the
    // volley leaves. Unprepared snap shots retain the basic ballistics.
    if(!a.talonBurst&&(a.talon&&!talonReady(a,id,s.tick)||a.nextTalon&&a.nextTalon>s.tick))action.fire=false
  }
  if(a.talonBurst)action.fire=true
  if(reserved){
    action.missile=false
    if(a.arsenal?.kind==='lance'||!since(s.config.rules,7)&&(a.vent??0)>54){action.fire=false;a.talonBurst=0}
  }
  if(a.duel)return beforeFlight(s,action)
  if(a.modules?.vector.disabled){a.vectorTime=0;a.vectorBurn=0;return}

  if(a.vectorRest)a.vectorRest--
  if(action.vector&&!a.vectorTime&&!a.vectorRest&&a.boost>12&&a.engine<.55){
    a.vectorSide=Math.sign(action.vector);a.vectorMode=Math.abs(action.vector)
    a.vectorTime=56;a.vectorRest=(a.stage===3?320:409)-(hard?40:0)
    s.events.push({type:'maneuver',actor:0,target:id,tick:s.tick,detail:
      a.vectorMode===2?'滚剪反打':a.vectorMode===3?'跃升抢角':a.vectorMode===4?'矢量回咬':'矢量急转'})
  }
  if(!a.vectorTime){a.vectorBurn=0;return}
  const phase=Math.sin(Math.PI*a.vectorTime/56),flip=a.vectorMode===2
  // Available pitch moment fades when loaded or already at high incidence.
  const strength=phase*sat((287-a.speed)/97)*(1-a.engine)*(1-.45*a.tail)*
    sat((14-Math.max(0,a.normalG))/3.6)
  a.vectorBurn=strength
  const torque=strength*(hard?6.6:5.8)*(flip?1.26:1)*clamp((.62-a.alpha)*3,-1,1)
  a.pitchVelocity=clamp(a.pitchVelocity+torque/60,-2.3,2.3)
  const bankTarget=(a.vectorMode===3 ? .32 : a.vectorMode===4?1.66:1.4)
  if(flip)a.rollVelocity+=a.vectorSide!*(a.vectorTime>27?1:-1)*strength*.073
  else a.rollVelocity+=clamp(-a.bank-a.vectorSide!*bankTarget)*strength*.021
  a.vectorTime--
}

export function duelistRound(s:Raid,r:RaidRound){
  const hard=s.config.boss==='elite',a=s.p[0]
  const single=a.duel&&!hard&&s.config.team.length===1
  if(r.kind==='bolt'){
    r.remaining*=1.14
    if(!shortPass(s)||a.drive&&!talonReady(a,r.target,s.tick)){r.power=a.interceptor?(hard?6:5):hard?5:single?3:4;a.cd=3;return}
    if(!a.talonBurst){
      a.talonBurst=Math.min(a.modules?.control.disabled?3:talonCount,a.ammo+1)
      s.events.push({type:'burst',tick:s.tick,actor:0,target:r.target,detail:'鹞击短扫',weapon:'talon',value:a.talonBurst})
    }
    a.talonBurst--
    if(a.drive&&!a.talonBurst){delete a.talon;a.nextTalon=s.tick+(hard?15:24);a.drive.swept=s.tick}
    r.special='talon';r.pace=talonStride
    r.power=since(s.config.rules,8)&&s.p.length>2?(hard?11:9):a.interceptor?(hard?9:7):hard?7:a.relic?(single?4:5):single?5:6
    a.cd=a.talonBurst?2:hard?12:15
  }else{
    if(r.card==='twin'){
      r.special='frost';r.power=hard?40:31
      a.frostWindup=0;a.frostTarget=-1
    }else r.power=hard?51:single?39:44
    a.recycle=hard?140:single?183:164
  }
}
