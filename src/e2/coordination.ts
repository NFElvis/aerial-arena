import type {Plane} from '../core.ts'
import {densityRatio,soundSpeed} from '../airdata.ts'
import {designs,engineForce,g,loading,liftAtZero,liftSlope,flapLift,massOf,pressure} from './model.ts'

type Guided=Plane & {turnSlope?:number|null}
const clip=(v:number,lo=0,hi=1)=>Math.min(hi,Math.max(lo,v))
const smooth=(v:number)=>{const x=clip(v);return x*x*(3-2*x)}

// The stick requests lateral and vertical acceleration. A pilot asking for
// a horizontal turn should not inadvertently start a dive as the jet slows.
// Keep the entry flight-path angle, not a target altitude or a preset speed.
// Only the bank and elevator demands change, never velocity or position.
export function coordinate(a:Guided,active:boolean,side:number,vertical:number,
  base:number,limit:number,nominal:number){
  const excess=vertical-base
  const level=active&&Math.abs(side)>.12&&Math.abs(excess)<.08
  const slope=a.vy/Math.max(1,a.speed)
  if(!level)a.turnSlope=null
  else a.turnSlope??=slope
  if(!active||!side||excess<-.46)return
  // Estimate available normal force at the assisted angle-of-attack stop,
  // including the component of engine thrust normal to the path.
  const pitch=designs[a.jet].critical-.009
  const lift=liftAtZero+.12*flapLift(a)+liftSlope(a)*pitch
  const prop=engineForce(a,densityRatio(a.y),a.speed/soundSpeed(a.y))/massOf(a)
  const n=Math.min(limit,(pressure(a.y,a.speed)/loading(a)*lift+Math.sin(pitch)*prop)/g)
  // The small feedback term cancels drift during roll-in. A deliberate
  // pitch input releases it. Fade out for gentle corrections and pushovers.
  const w=smooth((excess+.46)/.44)*smooth((Math.abs(side)-.04)/.6)
  const correction=clip(((a.turnSlope??slope)-slope)*a.speed/(.64*g),-.46,.50)
  const support=Math.max(0,base+correction)
  // Solve (side*k)^2 + (support + excess*k)^2 = n^2. Scale the requested
  // manoeuvre about its support load, not about zero g.
  const den=side*side+excess*excess
  const k=n<=support?0:n>=Math.hypot(side,support+excess)?1:
    (Math.sqrt(Math.max(0,n*n*den-support*support*side*side))-support*excess)/den
  const verticalAim=support+excess*k
  const target=Math.atan2(side*k,verticalAim)
  const direction=nominal+(target-nominal)*w
  // Roll takes time. Pulling the full final load while the wings are still
  // horizontal balloons upward. Lead by a fraction of the servo response.
  const predicted=Math.abs(a.bank-a.rollVelocity*.15)
  const cap=a.bank*side>0||predicted>Math.PI/2?limit:Math.max(.45,verticalAim)/Math.max(.05,Math.cos(predicted))
  return {direction,w,cap}
}
