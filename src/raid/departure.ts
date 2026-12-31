import {Vector3} from 'three'
import type {Plane} from '../core.ts'
import type {RaidPlane,RaidRound} from './types.ts'
import {frameOf} from '../projectiles.ts'

// Aircraft velocities are metres/second. Projectiles store metres/step.
// Compose in world space once, at separation. No later turns of the
// launching aircraft may affect the result.
function writeVelocity(q:RaidRound,v:Vector3){
  q.pace=Math.max(.001,v.length())
  v.normalize();q.dx=v.x;q.dy=v.y;q.dz=v.z
}
const motion=(a:Plane)=>new Vector3(a.vx,a.vy,a.vz).multiplyScalar(1/60)
export function inherit(q:RaidRound,a:RaidPlane){
  if(!a.inertial)return
  if(q.kind==='bolt'){
    const relative=q.pace-2.5
    const time=q.remaining/relative
    writeVelocity(q,motion(a).addScaledVector(new Vector3(q.dx,q.dy,q.dz),relative))
    q.remaining=q.pace*time
  }else{
    // E6 already applies the full aircraft vector and a 41.4 m/s rail
    // impulse. Retain that vector, trim just 12 m/s from the impulse.
    const v=motion(a),world=new Vector3(q.dx,q.dy,q.dz).multiplyScalar(q.pace)
    writeVelocity(q,v.addScaledVector(world.clone().sub(v),29.4/41.4))
  }
}

// Six cartridges fan out, brake under drag, then light in sequence.
// The first interval has no seeker or translation discontinuity.
export function eject(q:RaidRound,a:Plane,hard:boolean){
  const lane=q.rail!,side=lane%2?1:-1
  const spread=new Vector3(side*[1.03,.79,1.11][lane>>1],[.66,1.06,.21][lane>>1],-.25)
  // On the rail store the initial intercept direction once. During the
  // unpowered interval the seeker cannot see a new turn or correct it.
  q.divertAxis=[q.dx,q.dy,q.dz];q.engineOn=false
  writeVelocity(q,motion(a).add(spread.multiplyScalar(1.38).applyQuaternion(frameOf(a))))
  q.ignite=(hard?21:29)+(lane%3)*3
  q.remaining+=q.ignite
}
export function coast(q:RaidRound,from:Vector3,dir:Vector3,age:number){
  // After clearing the racks the divert thruster points into the
  // intercept. At full speed only the weaker main guidance remains.
  if(age>6&&!q.passed&&q.divertAxis){
    const aim=new Vector3(...q.divertAxis)
    const axis=new Vector3().crossVectors(dir,aim)
    const rate=Math.min(.078,.113/Math.max(.6,q.pace))
    if(axis.lengthSq()>1e-10)dir.applyAxisAngle(axis.normalize(),Math.min(dir.angleTo(aim),rate))
  }
  const v=dir.multiplyScalar(q.pace*.951)
  v.y-=9.80665/3600
  const to=from.clone().add(v)
  writeVelocity(q,v)
  return to
}
