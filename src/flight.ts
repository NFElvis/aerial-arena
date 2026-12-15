import {fleet} from './fleet.ts'
import {stallSpeed} from './aero.ts'
import type {Plane} from './core.ts'

const unit=(v:number)=>Math.max(0,Math.min(1,v))
export const MIN_SPEED=48
export const EASE_LIMIT=.8
export const loadScale=(speed:number)=>.71+speed*.00175
// At 80% input the load is one quarter of the way into the high-drag
// range. The extra cost reaches full strength at 89%, before the stop.
export const hardPull=(a:Plane)=>unit((a.load/loadScale(a.speed)-.77)/.12)

// Small inputs retain the existing response. As the pilot pulls harder,
// bend the control curve smoothly towards the available turn rate. Yaw and
// pitch share the same budget; a pure roll consumes none of it.
export function turningPower(a:Plane,turn:number,lift=a.lift){
  const low=a.speed+fleet[a.jet].low
  const response=Math.max(.32,unit((low-40)/105))*Math.max(.6,Math.min(1.1,1.05-(a.speed-178)*.0026))
  const limit=.955*Math.min(1,Math.max(.53,(low-64)/92),(180/a.speed)**1.1)
  const authority=response*(1-a.wing*.13)*(1-.68*a.stall)
  const input=Math.hypot(turn,lift,.68*a.rudder)
  if(input<=.3)return authority
  const span=Math.min(1,limit/response)-.3
  const pull=Math.min(input,1)-.3
  const applied=.3+pull*span/(span+pull*(1-span/.7))
  return authority*applied/input
}

// Hard turns draw disproportionately more energy. Use the filtered load
// from the previous tick, not key duration. Relaxing the controls reduces
// drag, but rapidly tapping a direction cannot reset the cost.
export function turnDrag(a:Plane,weight:number){
  const spec=fleet[a.jet]
  const base=(15+8*weight)*spec.drag
  const hard=hardPull(a)
  // Use a common low-speed reference for every input. Using the current
  // load here made a partial release increase drag near the stall speed.
  const cornerFloor=liftLimit(a,loadScale(a.speed))+Math.max(0,1-spec.drag)*20
  const air=unit((a.speed-cornerFloor+2)/19)
  const flow=air*air*(3-2*air)
  const extra=(54+8*weight)*hard*a.sustained**2*flow
  return (base*(.75+.25*flow)+extra)*a.load*a.load
}

// Fictional flight envelope in m/s. A sustained pull needs more airspeed
// than unloaded flight. Smooth both ends so the onset is reversible.
export function liftLimit(a:Plane,load=a.load){
  if(a.realistic)return stallSpeed(a)*Math.sqrt(Math.max(1,Math.abs(a.normalG)))
  return 112-fleet[a.jet].low+15*unit(load)**2+6*a.wing
}
export function liftLoss(a:Plane){
  const t=unit((liftLimit(a)-a.speed)/44)
  return t*t*(3-2*t)
}

// Give the pilot a warning before control starts to fade. Do not predict
// from an instantaneous mouse movement or the requested throttle setting.
export function lowSpeed(a:Plane){
  if(a.realistic)return a.stalled||a.speed<stallSpeed(a)*1.23||Math.abs(a.alpha)>.25&&a.speedRate<0
  return a.speed-liftLimit(a)<Math.max(0,Math.min(21,-a.speedRate*.72))
}

// A single explanation by the speed tape. Keep the centre free for
// urgent warnings and don't leave a permanent damage message in the sky.
export function handlingHint(a:Plane){
  if(!a.realistic||a.jet!=='falcon'||a.lowAssist||a.returnTurn||a.returnDive||lowSpeed(a))return ''
  const rolling=Math.abs(a.rollInput)>.48||Math.abs(a.rollVelocity)>.92
  const pulling=a.load>.46
  if((rolling||pulling)&&Math.max(a.port,a.starboard)>=.42){
    if(Math.abs(a.port-a.starboard)<.12)return '双翼受损 · 滚转变慢'
    return (a.port>a.starboard?'左翼':'右翼')+'受损 · 滚转变慢'
  }
  if(a.tail>.43&&(Math.abs(a.rudder)>.46||Math.abs(a.lift)>.48))return '尾翼受损 · 操纵变慢'
  if(a.engine>.5&&a.throttle>.7&&a.speedRate< -2.5&&a.speed<180)return '动力受损 · 推力不足'
  if(a.lowEnergy&&Math.abs(a.alpha)>.16&&a.speedRate<0)return '低速 · 放缓转向'
  if(a.speed>260&&a.load>.8&&a.sustained>.13&&Math.abs(Math.sin(a.bank))>.62)return '高速 · 转弯半径大'
  return ''
}

// In normal flight use the commanded slope. As the wings lose lift,
// transfer gravity to the actual path so a sinking plane can regain speed
// even while its nose still points up.
export function climbRatio(a:Plane){
  const nose=Math.sin(a.pitch)
  if(!a.stall||!(a.vx||a.vy||a.vz))return nose
  return nose+(Math.max(-1,Math.min(1,a.vy/a.speed))-nose)*a.stall
}

// Apply after rotating the aircraft, in world coordinates. Inverted aircraft
// sink the same way. Never force a dive through the downward vertical.
export function settleNose(a:Plane,dt:number){
  a.pitch-=a.stall*.54*unit((a.pitch+.72)/.42)*dt
}
export function pathPitch(a:Plane){
  return Math.max(-Math.PI/2,a.pitch-a.stall*.29)
}
