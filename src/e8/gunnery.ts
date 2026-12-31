import {Quaternion,Vector3} from 'three'
import {ahead,angle,clamp,relative,HZ,BRAIN,type Action,type Plane,type VisibleObservation} from '../core.ts'
import {podDirection} from '../projectiles.ts'
import {strideOf,residualRun} from './rounds.ts'
import {hasPod} from '../payload.ts'
import {muzzle} from '../gunMount.ts'
import {guns} from './weapons.ts'

// Only the two most recent consecutive visible readings can estimate a
// bend. Lag is the wait before release. The shell then flies independently.
export function aimPoint(o:VisibleObservation,lag:number,gun=o.self.gun,lane=-1){
  const {self:a,other:b,target:r}=o
  const sample=a.track&&Math.abs(o.time-a.track.time-BRAIN/HZ)<.001?a.track:undefined
  const k=HZ/BRAIN
  const ax=sample?clamp((b.vx-sample.vx)*k,-98,98):0
  const ay=sample?clamp((b.vy-sample.vy)*k,-98,98):0
  const az=sample?clamp((b.vz-sample.vz)*k,-98,98):0
  const moving='inertial' in a&&a.inertial
  const speed=gun==='laser'?Infinity:strideOf(a,gun)*HZ-(moving?150:0)
  const origin=muzzle(a,lane,gun)
  const dx=b.x-origin.x-a.vx*lag,dy=b.y-origin.y-a.vy*lag,dz=b.z-origin.z-a.vz*lag
  let dt=r.range/speed,x=dx,y=dy,z=dz
  for(let i=0;i<3;i++){
    const t=dt+lag,h=.45*t*t/(1+.45*t*t)
    x=dx+b.vx*t+ax*h-(moving?a.vx*dt:0)
    y=dy+b.vy*t+ay*h-(moving?a.vy*dt:0)
    z=dz+b.vz*t+az*h-(moving?a.vz*dt:0)
    dt=Math.hypot(x,y,z)/speed
  }
  if(gun==='pod'){
    // Express this barrel's error in nose coordinates. The fixed toe-in
    // reverses the two marks beyond convergence, also in a bank.
    const turn=new Quaternion().setFromUnitVectors(podDirection(a,lane),ahead(a))
    const offset=new Vector3(x,y,z).applyQuaternion(turn)
    return relative(a,offset.add(a))
  }
  return relative(a,{x:a.x+x,y:a.y+y,z:a.z+z})
}

// Timers expire BEFORE fire on each tick. Existing pod bursts complete
// on their own. A held trigger cannot start another until the pause ends.
function mainWait(a:Plane){
  if(a.gun==='laser')return Math.max(1,a.overheat)
  if(!a.ammo&&!a.reload)return Infinity
  return Math.max(1,a.cd,a.overheat,a.reload)
}
function podWait(a:Plane){
  if(!hasPod(a.pack)||a.podBurst||!a.spareAmmo&&!a.spareReload)return Infinity
  return Math.max(1,a.podCd??0,a.spareReload??0)
}

export function trackingPoint(o:VisibleObservation,lag:number){
  const a=o.self
  // Hold the pair's midpoint through its pause when it will be ready
  // before the primary. Allow time to bring the nose back as the main recovers.
  const main=mainWait(a)
  if(o.target.range<=guns.pod.range&&main>Math.ceil(lag*HZ)&&
      (a.podBurst||podWait(a)<main)){
    const left=aimPoint(o,lag,'pod',-1),right=aimPoint(o,lag,'pod',-2)
    return {right:angle(left.right+.5*angle(right.right-left.right)),
      up:(left.up+right.up)*.5,range:(left.range+right.range)*.5}
  }
  return aimPoint(o,lag)
}

export function gunnery(o:VisibleObservation,skill:'hunter'|'ace',command:Action):Action{
  if(!o.visible)return command
  const {self:a,other:b,target:r}=o
  const g=guns[a.gun],d=r.range
  const result={...command,fire:false,pod:false,reload:false}
  if(a.gun!=='laser'&&!a.reload&&a.ammo<g.clip*.35&&d>g.range+520){
    const closing=((a.vx-b.vx)*(b.x-a.x)+(a.vy-b.vy)*(b.y-a.y)+(a.vz-b.vz)*(b.z-a.z))/d
    result.reload=d-g.range>closing*g.reload/HZ
  }
  const axis=Math.cos(a.pitch)
  if(d>Math.max(g.range,guns.pod.range)||Math.hypot(r.right*axis,r.up)>.42)return result
  const tight=skill==='ace'?.82:1
  const near=Math.min(.06,7/Math.max(1,d))
  const ready=mainWait(a)
  // One command is held for the next BRAIN ticks. If the main can fire
  // anywhere in this interval, the pods cannot override its discipline.
  if(ready<=BRAIN){
    if(d>g.range)return result
    const shot=aimPoint(o,ready/HZ)
    const error=Math.hypot(shot.right*axis,shot.up)
    const hot=clamp((a.heat-58)/32,0,1)
    const width=a.gun==='laser'?.059-.047*hot:a.gun==='stream'?.102-.086*hot:
      a.gun==='heavy'?.058:.082
    if(shot.range>g.range||error>width*tight+near)return result
    // Ease off at long range when the mount has walked off the sight.
    // A close shot or a brief crossing is worth taking immediately.
    if(a.gun==='classic'&&shot.range>650&&error>.012&&
      residualRun(a,Math.round(o.time*HZ)+ready)>=7)return result
    result.fire=true
  }
  const wait=podWait(a)
  if(d<=guns.pod.range&&wait<=BRAIN){
    for(const lane of [-1,-2]){
      const shot=aimPoint(o,wait/HZ,'pod',lane)
      if(shot.range<=guns.pod.range&&Math.hypot(shot.right*axis,shot.up)<.032*tight+near){
        result.pod=result.fire=true
        break
      }
    }
  }
  return result
}
