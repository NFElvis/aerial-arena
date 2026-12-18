import type {Airframe} from './fleet.ts'
import type {Triplet} from './rigidBody.ts'

// Fictional airframes. SI units, no claim of matching any real aircraft.
// Inertia (kg m²) and control moments (N m) are independent. Changing
// distribution of mass must change the response at identical control force.
export type AirframePhysics={
  roll:number,pitch:number,drag:number,quickReversal?:boolean,
  // Positive load at cruise and the fraction lost under continuous pull.
  // Both are filtered by the same measured normal acceleration history.
  baseLoad:number,loadFade:number,
  mass:number,area:number,inertia:Triplet,moments:Triplet,
  thrust:number,boostThrust:number,extraLoad:number,pullDrag:number
}
// One set for the game, headless simulator, replays and takeovers. The
// old kinematic model still reads its own multipliers from fleet.ts.
export const flightRevision='0.35.0-C1'
export const airframes:Record<Airframe,AirframePhysics>={
  falcon:{mass:9000,area:40,inertia:[28500,91500,111000],moments:[910000,1480000,1410000],
    baseLoad:9.3,loadFade:.17,thrust:104400,boostThrust:94500,extraLoad:0,pullDrag:0,roll:1,pitch:1,drag:1,quickReversal:true},
  wisp:{mass:6670,area:35,inertia:[18000,54500,66000],moments:[725000,1140000,1080000],
    baseLoad:8.85,loadFade:.255,thrust:66550,boostThrust:60200,extraLoad:0,pullDrag:0,roll:1.22,pitch:1.11,drag:2.25},
  volt:{mass:10820,area:46,inertia:[36400,125000,151000],moments:[1010000,1800000,1710000],
    baseLoad:9.65,loadFade:.159,thrust:176000,boostThrust:152200,extraLoad:1.84,pullDrag:.085,roll:1.37,pitch:1.015,drag:1.6},
  orca:{mass:13230,area:62,inertia:[65000,192000,243000],moments:[1530000,2370000,2310000],
    baseLoad:9.1,loadFade:.131,thrust:142700,boostThrust:109700,extraLoad:0,pullDrag:0,roll:.818,pitch:1.01,drag:.37},
  raven:{mass:8770,area:39.5,inertia:[26400,83800,102800],moments:[1600000,1610000,1530000],
    baseLoad:10.55,loadFade:.305,thrust:104800,boostThrust:99500,extraLoad:.48,pullDrag:0,roll:1.58,pitch:1.16,drag:1.75,quickReversal:true}
}

const referenceTemperature=288.15
const temperature=(height:number)=>referenceTemperature-.0065*Math.max(0,Math.min(height,11000))
export function densityRatio(height:number){
  const kelvin=temperature(height)
  const ratio=(kelvin/referenceTemperature)**4.25588
  return height<=11000?ratio:ratio*Math.exp(-(height-11000)*9.80665/(287.05*kelvin))
}
export const soundSpeed=(height:number)=>Math.sqrt(1.4*287.05*temperature(height))

// Rate control with aerodynamic damping and bounded surface travel.
// As pressure builds, smaller deflections are needed to get the same
// torque. Below that regime full travel may still miss the requested rate.
export function surfaceMoment(w:number,demand:number,budget:number,travel:number,pressure:number,
  stability:number):[number,number]{
  const opposing=.22*w+stability
  const authority=Math.max(0,Math.min(1.5,pressure/7450))
  const gain=Math.min(1,authority)
  const deflection=Math.max(-1,Math.min(1,((demand-w)*gain/Math.max(.001,authority)+opposing)/travel))
  return [budget*authority*(deflection-opposing/travel),deflection]
}
