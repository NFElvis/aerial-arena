import type {Plane} from '../core.ts'
import {densityRatio,soundSpeed} from '../airdata.ts'
import {flapLabel as legacyLabel,flapTravel} from '../flaps.ts'
import {designFor,flapLift,g,liftAtZero,liftSlope,loading,pressure} from '../e2/model.ts'
import {smooth} from '../e4/limits.ts'
import {usesE5Flight} from './revision.ts'

type State=Plane & {flapTrim?:number}

// The last fifth is shallow manoeuvre camber. Schedule travel by dynamic
// pressure, with a separate compressibility stop near the speed of sound.
export function availableFlap(a:Plane){
  if(!usesE5Flight(a))return flapTravel(a.speed)
  const equivalent=3.6*a.speed*Math.sqrt(densityRatio(a.y))
  const main=.8*(1-smooth(equivalent,560,820))
  const shallow=.2*(1-smooth(equivalent,670,1050))
  return (main+shallow)*(1-smooth(a.speed/soundSpeed(a.y),.88,1))
}
export function moveFlaps(a:State,requested:boolean,dt:number){
  a.flaps=requested
  const target=requested?availableFlap(a):0
  a.flapPosition=target>a.flapPosition?Math.min(target,a.flapPosition+dt/.46):
    Math.max(target,a.flapPosition-dt/.32)
  // Auto-trim follows the actual actuator, including a cancelled extension.
  const trim=a.flapTrim??0
  a.flapTrim=trim+(flapLift(a)-trim)*(1-Math.exp(-dt/.74))
}

// The load controller used to immediately trim away all extra camber.
// Let neutral trim settle, but keep part of the lift increment on positive
// stick. This changes the elevator request only. The force solver uses the
// physical flap once and the structural and incidence stops still apply.
export function flapCommand(a:State,command:number,base:number,pitch:number,enabled:boolean){
  const f=flapLift(a)
  if(!enabled||!f||pitch<0||a.stalled)return command
  const spec=designFor(a),p=pressure(a.y,a.speed)/(loading(a)*g)
  const clean=Math.max(-.08,Math.min(spec.critical,(command/Math.max(.01,p)-liftAtZero)/spec.slope))
  const extra=p*(.12+.6*clean)
  const pulling=smooth(command-base,0,2.1)
  const extending=Math.max(0,f-(a.flapTrim??0))*smooth(Math.cos(a.bank),0,1)
  const demand=extra*(.77*pulling*f+.8*(1-pulling)*extending)
  const cap=p*(liftAtZero+.12*f+liftSlope(a)*(spec.critical-.025))
  return command+Math.max(0,Math.min(cap-command,demand))
}
export function flapLabel(a:Plane){
  if(!usesE5Flight(a)||!a.flaps)return legacyLabel(a)
  return a.flapPosition<.005&&availableFlap(a)<.005?'襟翼待放':'襟翼 '+Math.round(a.flapPosition*100)+'%'
}
