// Fictional airframes. SI throughout: kg, m², N, m/s, radians. Wing area,
// span and the rigid-body moments belong to the existing airframes. The
// following are design estimates, not performance data for actual aircraft.
import {airframes,densityRatio} from '../airdata.ts'
import {fleet,type Airframe} from '../fleet.ts'
import {thrustFraction} from '../damage.ts'
import {rating as previousRating,commandLimit} from '../e4/limits.ts'
import {ratings,highSpeedLimit} from '../e5/limits.ts'
import {usesE5Flight} from '../e5/revision.ts'
import type {Plane} from '../core.ts'

export const revision='E2'
export const g=9.80665
const rad=Math.PI/180
const unit=(x:number)=>Math.max(0,Math.min(1,x))
const smooth=(x:number)=>{const f=unit(x);return f*f*(3-2*f)}
type Design={
  basic:number, dry:number, wet:number, positive:number, negative:number,
  slope:number, critical:number, efficiency:number, cd0:number, rise:number, wave:number
}
// Basic mass includes the engine, gun, fuel and pilot. Wet thrust is the
// total with afterburner, not an increment. The last three columns specify
// zero-lift drag, unloaded drag-rise Mach and the transonic increment.
export const designs:Record<Airframe,Design>={
  falcon:{basic:11500,dry:101000,wet:153000,positive:9,negative:-3.8,
    slope:4.58,critical:16.2*rad,efficiency:.79,cd0:.0217,rise:.835,wave:.026},
  wisp:{basic:8100,dry:64600,wet:102000,positive:8.4,negative:-3.5,
    slope:4.68,critical:17.3*rad,efficiency:.83,cd0:.0227,rise:.79,wave:.032},
  volt:{basic:13750,dry:139500,wet:200000,positive:9.3,negative:-3.6,
    slope:4.28,critical:17.25*rad,efficiency:.75,cd0:.0196,rise:.885,wave:.021},
  orca:{basic:18000,dry:141500,wet:217000,positive:8.05,negative:-3,
    slope:4.7,critical:15.7*rad,efficiency:.82,cd0:.0228,rise:.81,wave:.030},
  raven:{basic:11000,dry:93500,wet:141000,positive:9.4,negative:-4.4,
    slope:4.53,critical:17.5*rad,efficiency:.64,cd0:.0246,rise:.80,wave:.029}
}

type Loadout=Pick<Plane,'jet'|'gun'|'missile'|'rockets'|'stock'>
// Per occupied bay. R and P use two cells, D carries two separate rounds.
// Area is equivalent flat-plate drag area in m². An empty rail is already
// in the clean profile. Pods stay aboard after ammunition is spent.
const stores:Record<string,readonly [number,number]>={
  M:[92,.008],S:[70,.006],L:[142,.012],N:[101,.009],D:[87,.008],
  R:[175,.02],P:[132,.041],B:[100,.008],F:[39,.004]
}
// Per occupied slot. A paired pod stays mounted even when disabled.
// E5 uses the same inventory and departure rules as the cup.
const trialStores:typeof stores={
  ...stores,P:[152,.048],F:[55,.006],R:[159,.017]
}
const storeKey:Record<string,string>={standard:'M',swift:'S',horizon:'L',nova:'N',twin:'D',comet:'R'}
export function payload(a:Loadout){
  const table=usesE5Flight(a)?trialStores:stores
  let mass=0,area=0
  if(a.stock!==undefined){
    for(let i=0;i<a.stock.length;i++){
      const item=table[a.stock[i]]
      if(item){mass+=item[0];area+=item[1]}
    }
  }else{
    const unit=table[storeKey[a.missile]]
    const count=a.rockets*(a.missile==='comet'?2:1)
    if(unit){mass+=unit[0]*count;area+=unit[1]*count}
    if(a.gun==='pod'){mass+=2*table.P[0];area+=2*table.P[1]}
  }
  return {mass,area}
}
export const massOf=(a:Loadout)=>designs[a.jet].basic+payload(a).mass
// Preserve each model's radii of gyration at the new combat mass.
export function inertiaOf(a:Plane):readonly [number,number,number]{
  const spec=airframes[a.jet],ratio=massOf(a)/spec.mass
  const [i,j,k]=spec.inertia
  return [i*ratio,j*ratio,k*ratio]
}
export const wingArea=(a:Plane)=>airframes[a.jet].area*(1-.31*a.wing)
export const loading=(a:Plane)=>massOf(a)/wingArea(a)
export const flapLift=(a:Plane)=>a.flapPosition*(1-.64*a.wing)
export const liftAtZero=.12
export const liftSlope=(a:Plane)=>designs[a.jet].slope+.6*flapLift(a)
export const maxLift=(a:Plane)=>liftAtZero+.12*flapLift(a)+liftSlope(a)*designs[a.jet].critical
export const pressure=(height:number,speed:number)=>.6125*densityRatio(height)*speed*speed
export function stallSpeed(a:Plane){
  return Math.sqrt(g*loading(a)/(.6125*densityRatio(a.y)*maxLift(a)))
}
export function trimAngle(a:Plane,v:number){
  return Math.max(-.08,Math.min(designs[a.jet].critical,
    (g/Math.max(1,pressure(a.y,v)/loading(a))-liftAtZero-.12*flapLift(a))/liftSlope(a)))
}
export const rating=(a:Plane)=>usesE5Flight(a)?ratings[a.jet]:previousRating(a)
export function loadEnvelope(a:Plane){
  // A structural ceiling. At low q the attainable lift is lower, even with
  // full stick. Holding the stick does not change this ceiling over time.
  const p=designs[a.jet],health=(1-.32*a.wing)*(1-.22*a.tail)*(1-.28*a.hull)
  const rated=rating(a)
  let limit=p.positive
  if(rated){
    const mass=massOf(a)
    const available=pressure(a.y,a.speed)*wingArea(a)*(liftAtZero+p.slope*p.critical)/(mass*g)
    limit=usesE5Flight(a)?highSpeedLimit(limit,rated,available,mass,p.basic,pressure(a.y,a.speed)):
      commandLimit(limit,rated,available,mass,p.basic)
  }
  return {limit:limit*health,negative:p.negative*health}
}
export const aspectRatio=(jet:Airframe)=>(2*fleet[jet].tip)**2/airframes[jet].area
export const inducedFactor=(jet:Airframe)=>1/(Math.PI*designs[jet].efficiency*aspectRatio(jet))

// A simple attached-flow polar. The lift curve rolls off past the break.
// Keep coefficient and force distinct: D_i = k L²/(q S). The wave term
// accounts for compressibility and moves earlier under load.
export function wing(a:Plane,alpha:number,beta:number){
  const {critical}=designs[a.jet]
  const abs=Math.abs(alpha),separation=smooth((abs-critical)/(13*rad))
  const attached=liftAtZero+.12*flapLift(a)+liftSlope(a)*Math.max(-critical,Math.min(critical,alpha))
  return {lift:attached*(1-.74*separation)*unit((Math.PI*.5-abs)/.8)*Math.cos(beta)**2,separation}
}
export function waveDrag(jet:Airframe,mach:number,cl:number){
  const {rise,wave}=designs[jet]
  const start=rise-.095*Math.min(1.5,Math.abs(cl))
  return wave*(smooth((mach-start)/(1.075-start))-.33*smooth((mach-1.075)/.42))
}
export function engineForce(a:Plane,density:number,mach:number){
  const p=designs[a.jet],power=unit((a.throttle+1)*.5)
  // A broad minimum at subsonic speed; ram recovery at higher Mach.
  // Bound the fit outside the flying range, never clamp actual airspeed.
  const m=Math.min(mach,1.5)
  const lapse=density**.78*(1-.19*m+.165*m*m)
  // A boost command advances the effective lever toward military power.
  // Surge is the existing spool-up / spool-down state. Releasing boost
  // restores the pilot's saved lever setting instead of latching max power.
  const burner=a.engine>=1?0:unit(a.surge)
  const lever=power+(1-power)*burner
  return lapse*thrustFraction(a.engine)*(p.dry+(p.wet-p.dry)*burner)*lever**2.26
}
export function dragParts(a:Plane,mach:number,cl:number,beta:number,separation:number){
  const spec=designs[a.jet],area=wingArea(a)
  const induced=inducedFactor(a.jet)*cl*cl
  const wave=waveDrag(a.jet,mach,cl)
  const profile=(spec.cd0+.013*(1.6*a.wing+.45*a.engine+.7*a.tail+1.9*a.hull))*
    airframes[a.jet].area/area
  const stores=payload(a).area/area
  const controls=a.flapPosition*(.024+.021*cl*cl)+.002*a.rollInput**2
  const unsteady=.41*separation+.74*Math.sin(beta)**2
  return {induced,wave,profile,stores,controls,unsteady,total:profile+induced+wave+stores+controls+unsteady}
}
export function acceleration(a:Plane,q:number,v:number,density:number,mach:number,
  cl:number,beta:number,separation:number,pedal:number,yawTrim:number){
  const mass=massOf(a)
  const thrust=engineForce(a,density,mach)/mass
  const cd=dragParts(a,mach,cl,beta,separation).total
  // Return-to-arena airbrake is a game safety assist outside normal flight.
  const brake=(a.returnTurn||a.returnDive)?.14*smooth((v-164)/112):0
  const resistance=q*wingArea(a)/mass*(cd+brake+pedal*pedal+.065*yawTrim*yawTrim)
  return {thrust,resistance}
}
