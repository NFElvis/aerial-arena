import {missiles} from './catalog.ts'
import {angle,clamp,MAX_DECOYS,type Observation,type Pilot,type VisibleObservation} from './core.ts'

export type EvasionPlan={
  active:boolean
  right:number
  up:number
  boost:boolean
  cold:boolean
}
const idle:EvasionPlan={active:false,right:0,up:0,boost:false,cold:false}

// Purely observable maneuver intensity, matching projectiles.ts flare criteria.
function maneuverLevel(o:Observation){
  const a=o.self
  return a.realistic
    ?Math.min(1,Math.max(a.load,Math.abs(a.normalG-1)/2.8))
    :Math.min(1,Math.max(a.load,Math.hypot(a.turn,a.lift)))
}

// Launch timing tailored per missile type and pilot tier. Reads only Observation.
export function missileLaunch(o:VisibleObservation,skill:Pilot):boolean{
  const a=o.self,b=o.other,r=o.target,m=missiles[a.missile]
  if(!o.locked||a.rockets<m.cost)return false
  const invR=1/Math.max(1,r.range)
  const tx=(b.x-a.x)*invR,ty=(b.y-a.y)*invR,tz=(b.z-a.z)*invR
  const bSpd=Math.max(1,b.speed)
  // +1 = tail chase (target moving away), 0 = 90° beam, -1 = head-on
  const rearAspect=(tx*b.vx+ty*b.vy+tz*b.vz)/bSpd
  const closing=(a.vx-b.vx)*tx+(a.vy-b.vy)*ty+(a.vz-b.vz)*tz
  const rolling=Math.abs(b.bank)
  const steady=rolling<.62||(Math.abs(o.observed.recent)>.32&&rolling<.85)
  const slowTarget=b.speed<172
  const offAxis=Math.hypot(r.right,r.up)
  const speedBonus=Math.max(0,(a.speed-185)*2.2)

  if(skill==='rookie'){
    if(o.time<7||a.rockets<=1)return false
    if(a.missile==='horizon')return r.range>=1050&&r.range<=4300&&Math.sin(o.time*1.1)>.08
    if(a.missile==='swift')return r.range>=260&&r.range<=1550&&Math.sin(o.time*1.25)>-.1
    return r.range>=520&&r.range<=2200&&Math.sin(o.time*1.2)>.45
  }

  const ace=skill==='ace'
  // Hunter has slightly slower reaction cadence on marginal shots; Ace shoots immediately in good windows.
  const hunterGate=ace||o.time>4&&(rearAspect>.35||r.range<1150||Math.sin(o.time*1.55+a.style*4)>-.18)
  if(!hunterGate)return false

  if(a.missile==='swift'){
    // Close-range dogfight: wide capture, lethal inside 1.5 km, avoid max-range tail chases
    if(r.range<250||r.range>1660+speedBonus*.35)return false
    if(rearAspect>.48&&closing<-25&&r.range>1350+speedBonus*.3)return false
    if(r.range<1320)return offAxis<.54
    return rearAspect>.15||closing>40||steady||slowTarget
  }

  if(a.missile==='horizon'){
    // Long-range standoff: viable from 1.02 km to 4.6 km, strongest against approaching/mid-BVR targets,
    // avoid wasting at extreme range when opponent is already running cold.
    if(r.range<1020||r.range>4600+speedBonus*.5)return false
    if(rearAspect>.48&&closing<-35&&r.range>3350)return false
    if(closing>15)return r.range<4550+speedBonus*.4&&offAxis<.3
    if(rearAspect<.25)return r.range<3900+speedBonus*.4
    return r.range<3150+speedBonus*.4&&(steady||slowTarget||ace)
  }

  if(a.missile==='comet'){
    // Heavy high-damage punisher: slow lock & weak turn, wait for vulnerable windows
    if(r.range<420||r.range>2750+speedBonus*.6)return false
    if(rearAspect>.38&&r.range<2450+speedBonus*.5)return offAxis<.28
    if((slowTarget||steady)&&r.range<2250+speedBonus*.45)return offAxis<.25
    if(rearAspect<-.45&&r.range>850&&r.range<2550+speedBonus*.4)return offAxis<.19
    return r.range<1450&&rolling<.78&&offAxis<.24
  }

  // Standard (青隼): balanced IR — reliable rear-aspect, solid post-turn/head-on,
  // avoid wasting on high-speed long-range 90° beam shots.
  const maxStd=2550+speedBonus*.55
  if(r.range<340||r.range>maxStd+(closing>120?300:0))return false
  if(rearAspect>.32)return r.range<maxStd&&offAxis<.32
  if(rearAspect<-.4)return r.range>700&&r.range<2450+speedBonus*.45&&offAxis<.25
  if(r.range<1420)return offAxis<.32
  return r.range<2100+speedBonus*.35&&(steady||slowTarget)&&offAxis<.26
}

// Coordinated orthogonal/vertical break turn + flare timing when a missile is inbound.
export function missileEvasion(o:Observation,skill:Pilot):{plan:EvasionPlan,flare:boolean}{
  if(!o.incoming||o.incomingRange===null)return {plan:idle,flare:false}
  const a=o.self,d=o.incomingRange,threat=o.other.missile
  const room=Math.min(o.clearance,a.y-o.terrainAhead)
  const sink=Math.max(0,-a.vy)
  // General terrain-rise margin: how much higher terrain ahead is than directly below.
  const rising=Math.max(0,o.clearance-(a.y-o.terrainAhead))
  const minRoom=340+Math.min(240,rising*.65)+sink*1.4
  if(room<minRoom||o.obstacleAhead||(rising>180&&(a.lowEnergy||a.speed<145)))return {plan:idle,flare:false}
  const maneuver=maneuverLevel(o)

  if(skill==='rookie'){
    // Rookie reacts late and mildly, only when clear of terrain and stall speed.
    const trigger=threat==='horizon'?1350:860
    const safeRoom=460+Math.min(260,rising*.75)+sink*1.6
    const late=d<trigger&&room>safeRoom&&a.speed>158
    const side=Math.abs(a.bank)>.4?-Math.sign(a.bank):(a.style>.5?1:-1)
    const flare=a.flares===MAX_DECOYS&&a.flareCD===0&&d<720&&((a.style+.37*Math.floor(o.time/2))%1)>.62
    return {
      plan:late?{active:true,right:side*.52,up:.22,boost:false,cold:false}:idle,
      flare
    }
  }

  const ace=skill==='ace'
  // Counter long-range Horizon by turning cold and opening distance with afterburner.
  // Cover full 4.8 km lock band so opening head-on BVR shots are actively defeated instead of face-tanked.
  const coldMin=ace?3050:3200
  if(threat==='horizon'&&d>coldMin&&d<4750&&o.visible&&o.edge>1650&&room>580){
    const away=angle(o.target.right+Math.PI)
    const aligned=Math.abs(away)<1.05
    return {
      plan:{
        active:true,
        right:clamp(away*2.1,-1,1),
        up:clamp((-.04-a.pitch)*1.3,-.25,.38),
        boost:aligned&&a.boost>18&&a.speed<295,
        cold:true
      },
      flare:false
    }
  }

  // Terminal threat window: give fast head-on Horizon enough distance (~0.9s closing time) to roll, pull G, and flare.
  const trigger=threat==='horizon'?(ace?1580:1420):threat==='swift'?(ace?1140:920):(ace?1280:980)
  if(d>trigger)return {plan:idle,flare:false}

  // Hunter sometimes stays on offense instead of immediately breaking every missile,
  // except against high-speed incoming Horizon where ignoring costs a 44-dmg face-tank.
  const cadence=(a.style+.41*(o.other.rockets??0))%1
  const hunterCommit=!ace&&threat!=='horizon'&&d>720&&cadence<.38
  if(hunterCommit)return {plan:idle,flare:false}

  // Prefer keeping current turn direction to build G immediately instead of rolling 180°.
  let side=Math.abs(a.turn)>.35?Math.sign(a.turn):Math.abs(a.bank)>.45?-Math.sign(a.bank):0
  if(!side){
    if(o.edge<2200){
      const home=angle(a.yaw-Math.atan2(a.x,a.z))
      side=home>=0?1:-1
    }else if(o.visible){
      side=o.target.right>=0?-1:1
    }else{
      side=a.style>.5?1:-1
    }
  }

  const steep=rising>160
  const canClimb=steep?(a.y<2050&&a.speed>172&&a.engine<.45&&room>660):(a.y<2350&&a.speed>148&&a.engine<.65)
  const canDive=a.y>2000&&room>950
  const up=canClimb?(ace?.74:.34):canDive?(ace?-.38:-.2):.32
  const pull=ace?1:.72
  const boost=ace&&a.speed<182&&a.boost>15

  // The pilots still pair a flare with a turn even when a tap would suffice.
  const flareMin=260
  const flareMax=threat==='horizon'?1180:ace?(threat==='comet'?760:880):900
  // Spend the first decoy readily, then follow the normal conservation rule.
  const hunterFlareOk=ace||(threat==='horizon'&&a.flares===MAX_DECOYS)||Math.cos(o.time*.95+a.style*3)>.2
  const flare=hunterFlareOk&&a.flares>0&&a.flareCD===0&&d>=flareMin&&d<=flareMax&&maneuver>=(ace?.52:.54)

  return {
    plan:{active:true,right:side*pull,up,boost,cold:false},
    flare
  }
}
