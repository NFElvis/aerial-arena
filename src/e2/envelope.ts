import {densityRatio,soundSpeed} from '../airdata.ts'
import type {Plane} from '../core.ts'
import {designFor,dragParts,engineForce,g,loadEnvelope,massOf,pressure,wing,wingArea} from './model.ts'

// Quasi-steady, coordinated horizontal turn. Use the same force law as
// the game, no side slip or roll transient. Resolve thrust along BOTH
// axes: the lift direction is normal to velocity, not to the fuselage.
function bound(lo:number,hi:number,valid:(alpha:number)=>boolean){
  if(valid(hi))return hi
  for(let i=0;i<30;i++){
    const mid=(lo+hi)*.5
    if(valid(mid))lo=mid
    else hi=mid
  }
  return lo
}
export function performanceAt(a:Plane,boost=false){
  const v=a.speed,weight=g*massOf(a),qS=pressure(a.y,v)*wingArea(a)
  const mach=v/soundSpeed(a.y),density=densityRatio(a.y)
  const {limit}=loadEnvelope(a)
  const max=engineForce({...a,throttle:1,surge:boost?1:0},density,mach)
  const sample=(alpha:number)=>{
    const {lift:cl,separation}=wing(a,alpha,0)
    const lift=qS*cl,drag=qS*dragParts(a,mach,cl,0,separation).total
    const ca=Math.cos(alpha),sa=Math.sin(alpha)
    return {lift,drag,alpha,required:drag/ca,bodyG:(lift*ca+drag*sa)/weight,
      normal:(lift+max*sa)/weight,ps:v*(max*ca-drag)/weight}
  }
  // Body-normal load is what the accelerometer and the limiter see.
  const critical=designFor(a).critical-.009
  const cap=bound(-.07,critical,x=>sample(x).bodyG<=limit)
  const peak=sample(cap)
  if(peak.normal<1)return null
  const horizon=sample(bound(-.07,cap,x=>sample(x).normal<=1))
  const turn=(alpha:number,hold:boolean)=>{
    const p=sample(alpha)
    const thrust=hold?p.required:max
    const n=(p.lift+thrust*Math.sin(alpha))/weight
    const lateral=g*Math.sqrt(Math.max(0,n*n-1))
    return {alpha,normal:n,bodyG:p.bodyG,rate:lateral/v*180/Math.PI,
      radius:lateral>0?v*v/lateral:Infinity,ps:hold?0:p.ps,thrust,drag:p.drag}
  }
  // At the bottom of the chart the upward component of full thrust may
  // briefly support the aircraft. Reducing thrust to hold speed removes
  // part of that support. A level turn requires at least 1 g AFTER trimming.
  const held=turn(bound(horizon.alpha,cap,x=>sample(x).required<=max),true)
  const steady=horizon.ps<0||held.normal<1?null:held
  return {v,mach,thrust:max,levelPs:horizon.ps,instant:turn(cap,false),steady}
}

// A 5 km/h grid. A null sustained rate means even level flight cannot
// maintain the requested speed. Do not draw it as a zero-rate turn.
export function envelopeFor(a:Plane){
  const sample={...a}
  const points=[]
  let peak={speed:0,rate:0},best={speed:0,rate:0},top=0
  for(let speed=150;speed<=1500;speed+=5){
    sample.speed=speed/3.6
    const p=performanceAt(sample)
    if(!p)continue
    const {instant,steady,levelPs}=p
    if(instant.rate>peak.rate)peak={speed,rate:instant.rate}
    if(steady&&steady.rate>best.rate)best={speed,rate:steady.rate}
    if(levelPs>=0)top=speed
    points.push({speed,instant:instant.rate,steady:steady?.rate??null,ps:instant.ps,levelPs})
  }
  return {peak,best,top,points}
}
