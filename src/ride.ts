import type {Plane} from './core.ts'
import {fleet} from './fleet.ts'

// Only the visual mount reads these springs. Store both position and rate in
// each fixed-step frame, so seeking, slow motion and takeover are repeatable.
export const mountRest={
  cameraBank:0,bankRate:0,cameraPush:0,pushRate:0,
  camLift:0,liftRate:0,camSlide:0,slideRate:0,camImpulse:0,camThrust:0,camForce:0,flowDistance:0
}
export type Mount=typeof mountRest
const clamp=(x:number,m=1)=>Math.max(-m,Math.min(x,m))
function spring(p:number,v:number,target:number,w:number,damping:number){
  // Backward Euler, w is the natural frequency times the fixed time step.
  return (v+w*w*(target-p))/(1+2*damping*w+w*w)
}

// With a simple sine the view tilts *further* into the old turn while
// unrolling through 90 degrees. Flatten that crest, then let the load
// come off the mount as the real roll brings the wings back to level.
function falconBank(a:Plane,tilt:number,cosine:number){
  const unwind=Math.max(0,tilt*a.rollVelocity)
  const lead=.085*Math.max(0,cosine)*Math.abs(a.rollVelocity)*clamp(unwind*3)
  const amount=clamp(Math.max(0,Math.abs(tilt)-lead-.045)/.94)
  const eased=amount*amount*(3-2*amount)
  const loaded=.63+.37*clamp(a.load)
  return Math.sign(tilt)*eased*.72*loaded*(1-.16*clamp(unwind/1.6))*(1-a.axialRoll)
}

export function moveMount(a:Plane,side:number,vertical:number,previousSpeed:number,dt:number){
  const spec=fleet[a.jet],weight=clamp((a.speed-115)/194)
  const response=dt*(8.9+5.1*(spec.response-1))*(1-.11*weight)
  // Keep the horizon quiet for small corrections. A shorter, well-damped
  // spring follows the real wing back through level on a reversal. Never
  // anticipate a turn from the cursor or rotate a full turn with the jet.
  const falcon=a.realistic&&a.jet==='falcon'
  const tilt=Math.sin(a.bank-a.horizon),cosine=Math.cos(a.bank-a.horizon)
  const follow=a.realistic?(.55+.24*Math.abs(tilt))*(1-a.axialRoll):1
  const bank=a.manual?0:(.405+.057*weight)*(falcon?falconBank(a,tilt,cosine):tilt*follow)
  const returning=a.realistic&&Math.abs(bank)<Math.abs(a.cameraBank)
  const rate=response*(returning?(falcon?2.34:1.96):a.realistic?1.42:1)
  a.bankRate=clamp(spring(a.cameraBank,a.bankRate,bank,rate,a.realistic?.88:.81),.027)
  a.cameraBank+=a.bankRate
  // Velocity can lag the fuselage when the pilot reverses, including in
  // keyboard loops. Project onto the continuous horizon, never world up.
  const sway=a.realistic?.32+.54*Math.abs(tilt):1
  // A sudden pull displaces the mount against the actual acceleration.
  // Constant load settles, and unloading gives a shorter opposite motion.
  const pressure=falcon?clamp((a.normalG-1)/8):0
  a.camForce+=(pressure-a.camForce)*(1-Math.exp(-dt*4.2))
  const impulse=(pressure-a.camForce)*(.67+.35*weight)*(1-a.axialRoll)
  const lateral=clamp(-side*(6.6+5.8*weight+1.2*Math.max(0,weight)**3)*sway+tilt*impulse,2.07)
  const heave=clamp(-vertical*(4.6+3.4*weight)-cosine*impulse,1.53)
  a.slideRate=spring(a.camSlide,a.slideRate,lateral,response*1.28,.72)
  a.liftRate=spring(a.camLift,a.liftRate,heave,response*1.31,.76)
  a.camSlide+=a.slideRate
  a.camLift+=a.liftRate
  // Separate the onset of acceleration from continuous high speed. On
  // reaching the speed cap the initial camera kick settles, even on boost.
  a.flowDistance+=a.speed*dt
  const force=clamp((a.speed-previousSpeed)/(86*dt))
  a.camImpulse+=(force-a.camImpulse)*(1-Math.exp(-dt*8.7))
  a.camThrust+=(a.surge-a.camThrust)*(1-Math.exp(-dt*5.4))
  const target=.89*clamp((a.speed-185)/152)+.38*a.camThrust+.55*a.camImpulse+.21*a.load+.32*impulse
  a.pushRate=spring(a.cameraPush,a.pushRate,target,response*.92,.723)
  a.cameraPush+=a.pushRate
}

export function pace(speed:number){
  const u=Math.max(0,Math.min(1,(speed-121)/252))
  return u*u*(3-2*u)
}

// Three non-harmonic frequencies sampled at render time. Inputs are read
// from the current frame, not the mouse cursor or a random number generator.
export function buffet(t:number,load:number,speed:number,boost:number,inside:number,low:number){
  const fast=pace(speed),hard=Math.max(0,load-.56)
  const chop=(.28*boost+.59*hard*hard+.21*inside+.17*low)*fast
  const ripple=.49*Math.sin(t*44.1)+.31*Math.sin(t*62.8+.82)+.2*Math.sin(t*93.71+1.63)
  return ripple*chop
}
