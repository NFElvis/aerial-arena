import {since} from './rules.ts'
import {Vector3} from 'three'
import {ahead,position} from '../core.ts'
import {frameOf} from '../projectiles.ts'
import {X01_Salvo} from './aceModel01Layout.ts'
import type {World} from './physicsPilot.ts'

export type Shoulder={rounds:number,ready:number,locking?:{target:number,release:number}}
export const shoulderWarning=54

// Two independent outer dorsal rails. Use the sight record updated after
// movement; loss of contact, a damaged receiver or overshoot breaks the lock.
export function shoulderFire(s:World){
  const a=s.p[0],t=s.tick
  const pod=a.shoulder
  const modern=since(s.config.rules,9)
  const pitching=modern&&a.tactics?.mode===13
  if(!a.life||!pod||!pod.rounds||t<pod.ready||a.stage===1&&!(modern&&s.phase?.merge!==undefined))return
  if(a.modules?.radar.disabled||a.vent||a.arsenal||a.frostWindup){
    if(pod.locking){delete pod.locking;pod.ready=t+85}
    return
  }
  if(!pod.locking){
    if(a.drive&&(a.tactics?.mode??0)>=15)return
    if(t%6||a.run?.leg==='attack'||a.run?.leg==='reverse'||a.tactics?.mode===13&&!pitching)return
    // During a pitch-up the dorsal launcher sees the old flight path.
    // A real overshoot across the velocity vector still breaks its track.
    const nose=pitching?new Vector3(a.vx,a.vy,a.vz).normalize():ahead(a)
    let best=0,id=-1
    for(let i=1;i<s.p.length;i++){
      const b=s.p[i]
      const h=s.phase?.six
      if(!pitching&&h?.id===i&&h.action!=='break'&&h.action!=='slice')continue
      if(!b.life||s.tracks[i].sight?.tick!==t)continue
      const ray=position(b).sub(a),d=ray.length()
      if(d<(a.inertial?247:pitching?275:335)||d>1250)continue
      ray.normalize()
      const pursuit=-ahead(b).dot(ray),tail=-nose.dot(ray)
      if(pursuit<.78||tail<.56)continue
      if(s.projectiles.some(q=>q.owner===0&&q.target===i&&(q.special==='fence'||q.kind==='chaser'&&!q.passed)))continue
      const danger=tail+pursuit-.00055*Math.abs(d-700)
      if(danger>best){id=i;best=danger}
    }
    if(id<0)return
    pod.locking={target:id,release:t+shoulderWarning}
    s.events.push({tick:t,type:'warning',actor:0,target:id,detail:'越肩霜刃',weapon:'frost',value:shoulderWarning})
    return
  }
  const {target,release}=pod.locking,b=s.p[target]
  const axis=pitching?new Vector3(a.vx,a.vy,a.vz).normalize():ahead(a)
  if(!b.life||s.tracks[target].sight?.tick!==t||
      position(b).sub(a).normalize().dot(axis)>.14||position(b).distanceTo(position(a))<176){
    delete pod.locking;pod.ready=t+85
    return
  }
  if(t<release)return
  const index=pod.rounds%2===0?4:5,orientation=frameOf(a)
  const origin=new Vector3(...X01_Salvo[index]).applyQuaternion(orientation).add(a)
  // Cold ejection keeps the launcher's momentum. The round first moves
  // away from the pursuing pilot until the pitch motor brings it around.
  const kick=new Vector3(index===4?-.14:.14,1.13,.21).applyQuaternion(orientation)
  const v=kick.add(new Vector3(a.vx,a.vy,a.vz).multiplyScalar(1/60))
  const pace=v.length()
  v.normalize()
  s.projectiles.push({owner:0,target,id:-(t*8+7),born:t,lane:index,rail:index,
    x:origin.x,y:origin.y,z:origin.z,dx:v.x,dy:v.y,dz:v.z,
    kind:'chaser',special:'frost',overShoulder:true,card:'twin',beat:1,modern:true,
    pace,remaining:235,power:s.config.boss==='elite'?41:35,
    lured:false,steered:false,closest:origin.distanceTo(position(b))})
  s.events.push({tick:t,type:'launch',actor:0,target,detail:'越肩霜刃',weapon:'frost',value:1})
  pod.rounds--;pod.ready=t+824;delete pod.locking
  a.recycle=Math.max(a.recycle,132)
  if(a.powerUnit)a.powerUnit.ready=Math.max(a.powerUnit.ready,t+147)
}
