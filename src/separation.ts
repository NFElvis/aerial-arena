import {Vector3} from 'three'
import {orientation,STEP,type Plane} from './core.ts'
import {fleet} from './fleet.ts'
import {MIN_SPEED} from './flight.ts'

// A soft ellipsoid for each aircraft. A vertical pass should fit much
// closer than two level wings. Rotate the separation axis into body space.
function radius(a:Plane,axis:Vector3){
  const v=axis.clone().applyQuaternion(orientation(a).invert())
  const spec=fleet[a.jet]
  return 1/Math.hypot(v.x/spec.tip,v.y/(1.55*spec.distance),v.z/(7.6*spec.distance))
}
function displace(a:Plane,axis:Vector3,amount:number,loss:number){
  a.x+=axis.x*amount;a.y+=axis.y*amount;a.z+=axis.z*amount
  if(a.touchAge>.75){
    const ratio=Math.max(MIN_SPEED/a.speed,1-loss)
    a.speedRate+=(ratio-1)*a.speed*.12/STEP
    a.speed*=ratio;a.vx*=ratio;a.vy*=ratio;a.vz*=ratio
  }
  a.touchAge=0
}

// Sweep the relative path over a whole step. Resolve perpendicular to
// travel so even an exactly head-on pass slides apart instead of sticking.
export function separate(a:Plane,b:Plane){
  if(a.crashed||b.crashed)return
  const x=a.x-b.x,y=a.y-b.y,z=a.z-b.z
  if(x*x+y*y+z*z>36*36)return
  const side=new Vector3(x,y,z)
  const path=new Vector3(a.vx-b.vx,a.vy-b.vy,a.vz-b.vz)
  const travel=path.length()*STEP
  let crossSection=1
  if(travel>.0001){
    path.normalize()
    const along=side.dot(path)
    const distance=Math.max(0,-along,along-travel)
    const span=radius(a,path)+radius(b,path)
    if(distance>=span)return
    crossSection=Math.sqrt(1-(distance/span)**2)
    side.addScaledVector(path,-along)
  }
  const gap=side.length()
  if(gap<1e-6){
    // Choose opposite directions when swapping the two pilots. Prefer
    // vertical clearance for an exact tie, including on a horizontal pass.
    if(Math.abs(path.y)>.9)side.set(Math.sign(path.y),0,0)
    else side.set(0,Math.sign(Math.abs(path.z)>Math.abs(path.x)?path.z:path.x)||1,0)
    if(travel>.0001)side.addScaledVector(path,-side.dot(path))
  }
  side.normalize()
  const overlap=(radius(a,side)+radius(b,side))*crossSection-gap
  if(overlap<.00001)return
  const loss=.025+.045*Math.min(1,travel/(400*STEP))
  displace(a,side,overlap*.5,loss)
  displace(b,side,-overlap*.5,loss)
  return true
}
