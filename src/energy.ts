import type {Airframe} from './fleet.ts'

// Trial flights only. Stored scores and blind guesses use their own revision.
// Values are positive load in g and additional drag coefficient respectively.
// Falcon and Volt already pay for a loaded turn in the original integrator.
export const energyRevision='E1'
const tuning:Record<Airframe,{pull:number,drag:number}>={
  falcon:{pull:1.20,drag:0},
  wisp:  {pull:1.30,drag:.035},
  volt:  {pull:1.85,drag:0},
  orca:  {pull:1.45,drag:.035},
  raven: {pull:1.65,drag:.038}
}

function ramp(value:number,start:number,end:number){
  const x=Math.min(1,Math.max(0,(value-start)/(end-start)))
  return x*x*(3-2*x)
}

// Airspeed in m/s. Use the existing, measured load history from the frame.
// No new timer, stick latch or state outside the replay. Unloading gives
// authority back gradually. Wing damage and fatigue still limit the result.
export function briefPull(jet:Airframe,speed:number,sustained:number){
  return tuning[jet].pull*ramp(speed,203,278)*(1-sustained)
}

// At each half step use the actual wing force, not the pilot's intention.
// The integrator multiplies this by local dynamic pressure per unit mass.
export function loadedDrag(jet:Airframe,speed:number,normalG:number){
  return tuning[jet].drag*ramp(speed,185,228)*ramp(Math.abs(normalG),4.5,9)
}
