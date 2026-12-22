// Keep input interpretation (including mouse gestures) in the original
// instructor. The Rust kernel takes over from the force command onwards.
import {advanceFlight as original,instructor,controlTravel} from '../../src/aero.ts'
import {moveFlaps} from '../../src/flaps.ts'
import {airframes,densityRatio,soundSpeed} from '../../src/airdata.ts'
import {fleet} from '../../src/fleet.ts'
import {thrustFraction,wingBias} from '../../src/damage.ts'
import {hasPod,heavyCount} from '../../src/payload.ts'
import {kernel} from './runtime.mjs'

export {aeroRest,trimStart} from '../../src/aero.ts'

// See engine/src/flight.rs. Reuse one buffer per worker. No arrays or
// plane objects are retained by the native code between half steps.
export function advanceFlight(a,c,dt){
  if(!kernel)return original(a,c,dt)
  moveFlaps(a,c.flaps===true,dt)
  const command=instructor(a,c,dt)
  const s=airframes[a.jet],p=kernel.pad
  p[1]=a.x;p[2]=a.y;p[3]=a.z
  p[4]=a.vx;p[5]=a.vy;p[6]=a.vz
  p[7]=a.pitch;p[8]=a.yaw;p[9]=a.bank
  p[10]=a.rollVelocity;p[11]=a.pitchVelocity;p[12]=a.yawVelocity
  // 13..18 and 30 are output only.
  p[19]=a.speed;p[20]=a.horizon;p[21]=a.speedRate
  p[22]=a.load;p[23]=a.sustained;p[24]=a.recentTurn
  p[25]=a.turnArc;p[26]=a.straightTime;p[27]=a.postBreakArc??NaN
  p[28]=+a.lowEnergy;p[29]=+a.stalled
  p[31]=dt;p[32]=command.normal;p[33]=command.rollRate;p[34]=+command.direct
  p[35]=a.wing;p[36]=a.tail;p[37]=a.axialRoll;p[38]=a.flapPosition
  p[39]=a.pedal;p[40]=a.rudder;p[41]=a.rollInput
  p[42]=s.mass/(s.area*(1-.31*a.wing))
  p[43]=1.6*a.wing+.45*a.engine+.7*a.tail+1.9*a.hull
  p[44]=.72+.28*s.drag
  const heavy=a.stock ? .001*heavyCount(a.stock) : a.missile==='comet' ? .00055*a.rockets : 0
  p[45]=((a.gun==='pod'||hasPod(a.pack))?.0024:0)+heavy
  p[46]=+(a.jet==='falcon');p[47]=s.pullDrag;p[48]=+(!!a.returnTurn||a.returnDive)
  p[49]=fleet[a.jet].top;p[50]=s.pitch;p[51]=controlTravel(a);p[52]=wingBias(a)
  p[53]=s.inertia[0];p[54]=s.inertia[1];p[55]=s.inertia[2]
  p[56]=s.moments[0];p[57]=s.moments[1];p[58]=s.moments[2]
  // Node on Windows can use a different pow than the system CRT. Supply
  // all powers via the original host, at each half step's actual height.
  const power=Math.max(0,Math.min(1,(a.throttle+1)*.5))
  const thrust=s.thrust*power**2.46+s.boostThrust*a.surge
  const remaining=thrustFraction(a.engine)
  for(let half=1;half<=2;half++){
    p[0]=half
    const density=densityRatio(p[2])
    p[59]=density;p[60]=soundSpeed(p[2])
    p[61]=thrust*density**.74*remaining/s.mass
    kernel.run(p)
  }
  a.x=p[1];a.y=p[2];a.z=p[3]
  a.vx=p[4];a.vy=p[5];a.vz=p[6]
  a.pitch=p[7];a.yaw=p[8];a.bank=p[9];a.spin=0
  a.rollVelocity=p[10];a.pitchVelocity=p[11];a.yawVelocity=p[12]
  a.surfaceRoll=p[13];a.surfacePitch=p[14];a.surfaceYaw=p[15]
  a.normalG=p[16];a.alpha=p[17];a.beta=p[18]
  a.speed=p[19];a.horizon=p[20];a.speedRate=p[21]
  a.load=p[22];a.sustained=p[23];a.recentTurn=p[24]
  a.turnArc=p[25];a.straightTime=p[26];a.postBreakArc=Number.isNaN(p[27])?null:p[27]
  a.lowEnergy=!!p[28];a.stalled=!!p[29];a.stall=p[30]
}
