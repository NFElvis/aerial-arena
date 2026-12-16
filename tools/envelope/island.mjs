import {Vector3 as V} from 'three'
import {create,HZ,step,angle} from '../../src/core.ts'
import {trimStart,aimRequest} from '../../src/aero.ts'
import {applyTriggers} from '../../src/gamepad.ts'
import {ground} from '../../src/terrain.ts'

// Local practice only. The closed island layout uses the old 12 legs,
// now sampled against this build's coast in the game's native coordinates.
function island(){
  const route=Array.from({length:12},(_,i)=>{
    const t=i*Math.PI/6
    return new V(3400*Math.sin(t),450+300*Math.sin(3*t)+150*Math.cos(5*t),-2600*Math.cos(t))
  })
  for(let i=0;i<12;i++){
    const a=route[i],b=route[(i+1)%12]
    let height=0
    for(let j=0;j<=30;j++){
      const p=a.clone().lerp(b,j/30)
      height=Math.max(height,ground(p.x,p.z))
      for(let q=0;q<8;q++){
        const t=q*Math.PI/4
        height=Math.max(height,ground(p.x+180*Math.cos(t),p.z+180*Math.sin(t)))
      }
    }
    a.y=Math.max(a.y,height+140);b.y=Math.max(b.y,height+140)
  }
  for(let pass=0;pass<12;pass++)for(let i=0;i<12;i++){
    const a=route[i],b=route[(i+1)%12],step=.2*Math.hypot(a.x-b.x,a.z-b.z)
    a.y=Math.max(a.y,b.y-step);b.y=Math.max(b.y,a.y-step)
  }
  route.push(route[0].clone())
  return route.map((center,i)=>({center,normal:route[Math.min(12,i+1)].clone()
    .sub(route[Math.max(0,i-1)]).normalize(),radius:70}))
}
export const gates=island()
const pos=p=>new V(p.x,p.y,p.z)
export function cross(a,b,g){
  const da=g.normal.dot(a.clone().sub(g.center)),db=g.normal.dot(b.clone().sub(g.center))
  if(da>=0||db<0)return null
  const fraction=-da/(db-da)
  return {fraction,inside:a.clone().lerp(b,fraction).distanceTo(g.center)<=g.radius}
}

function enter(a){
  const aim=gates[0].center,from=aim.clone()
  const line=gates[0].normal.clone().setY(0).normalize()
  for(const d of [1600,1200,900,600,400]){
    from.copy(aim).addScaledVector(line,-d)
    let floor=0
    for(let i=0;i<=40;i++){
      const p=from.clone().lerp(aim,i/40)
      floor=Math.max(floor,ground(p.x,p.z))
    }
    if(floor+130<=aim.y)break
    if(d===400)from.y=Math.max(aim.y,floor+140)
  }
  const dir=aim.clone().sub(from).normalize()
  const slope=Math.asin(dir.y)
  Object.assign(a,{x:from.x,y:from.y,z:from.z,yaw:Math.atan2(-dir.x,-dir.z),
    speed:210,throttle:.2,lever:.2})
  trimStart(a)
  a.pitch+=slope
  a.vx=dir.x*a.speed;a.vy=dir.y*a.speed;a.vz=dir.z*a.speed
  return a
}
// Course, start and gate tracking adapted from 5c94de1 (codex/volt-time-trial).
// The clock runs between the first and last intersections, including substeps.
export function race(jet,mode='full'){
  if(!['reference','full','shift'].includes(mode))throw Error('Unknown throttle mode '+mode)
  const s=create(true,1237,{physics:'realistic',map:'coast',blue:{jet}})
  const a=enter(s.p[0]),splits=[]
  let started
  while(s.tick<140*HZ&&splits.length<gates.length){
    const g=gates[splits.length],p=pos(a),d=g.center.clone().sub(p)
    const dx=angle(a.yaw-Math.atan2(-d.x,-d.z)),dy=Math.atan2(d.y,Math.hypot(d.x,d.z))-a.pitch
    const action={...aimRequest(a,dx,dy,true),lever:mode==='full'?1:.2}
    if(mode==='shift')applyTriggers(action,1,a.throttle)
    step(s,[action,{}])
    if(a.respawned||a.returnDive||a.returnTurn||a.lowAssist)throw Error('Intervention '+jet)
    const crossing=cross(p,pos(a),g)
    if(!crossing)continue
    if(!crossing.inside)throw Error('Missed gate '+(splits.length+1)+' '+jet)
    const tick=s.tick-1+crossing.fraction
    started??=tick
    splits.push(+((tick-started)/HZ).toFixed(5))
  }
  if(splits.length!==gates.length)throw Error('Timed out '+jet)
  return splits
}
