import {MathUtils,Vector3,type PerspectiveCamera} from 'three'
import {clearBoom} from '../chase.ts'
import {ahead,orientation,position} from '../core.ts'
import type {Raid,RaidCamera,RaidEvent} from './types.ts'
import type {Projection} from './tape.ts'

export type ClipKind='cobra'|'shoulder'|'surge'|'hook'
export type Clip={kind:ClipKind,tick:number,seat:number,inPoint:number}
type Shot=Clip&{forward:Vector3,side:Vector3,up:Vector3}
export type ReplayLens=RaidCamera&{counter?:Shot[]}
export const clipName={cobra:'眼镜蛇反咬',shoulder:'越肩霜刃',surge:'斜掠突进',hook:'矢量回锋'}

export function counterCuts(events:readonly RaidEvent[]):Clip[]{
  const clips:Clip[]=[]
  for(const e of events){
    if(e.actor!==0||e.target<1)continue
    if(e.type==='maneuver'&&(e.detail===clipName.surge||e.detail===clipName.hook)){
      clips.push({kind:e.detail===clipName.surge?'surge':'hook',tick:e.tick,seat:e.target,inPoint:Math.max(0,e.tick-139)})
    }
    if(e.type==='maneuver'&&e.detail===clipName.cobra){
      clips.push({kind:'cobra',tick:e.tick,seat:e.target,inPoint:Math.max(0,e.tick-216)})
    }
    // Count an actual cold launch only. The receiver can lose the lock
    // during the preceding warning, in which case there is no shot to show.
    if(e.type==='launch'&&e.detail===clipName.shoulder&&e.weapon==='frost'){
      clips.push({kind:'shoulder',tick:e.tick,seat:e.target,inPoint:Math.max(0,e.tick-237)})
    }
  }
  return clips
}

// Prefer a connected sequence on the same pursuer. No camera instruction
// is inserted into the tape, and the pilot remains the takeover seat.
function followUp(clips:Clip[],start:Clip){
  return start.kind==='cobra'?clips.find(c=>c.kind==='shoulder'&&c.seat===start.seat&&
    c.tick>start.tick+140&&c.tick<=start.tick+390):undefined
}
export function selectCut(clips:Clip[],kind:ClipKind|'counter'){
  if(kind!=='counter')return clips.find(c=>c.kind===kind)
  return clips.find(c=>followUp(clips,c))??clips.find(c=>c.kind==='cobra')??clips[0]
}
export function coverage(film:Projection,first:Clip){
  const next=followUp(counterCuts(film.events),first)
  return (next?[first,next]:[first]).map(c=>{
    // Stabilise the operator in the original flight plane instead of
    // rotating a camera with an aircraft pitching past the vertical.
    const s=film.seek(c.tick),a=s.p[0]
    const forward=new Vector3(a.vx,a.vy,a.vz).normalize()
    if(forward.lengthSq()<.5)forward.copy(ahead(a))
    const side=forward.clone().cross(new Vector3(0,1,0))
    if(side.lengthSq()<.015)side.set(Math.cos(a.yaw),0,-Math.sin(a.yaw))
    side.normalize()
    const up=side.clone().cross(forward).normalize()
    if(c.kind==='hook'||c.kind==='surge'){
      // Establish a stationary frame from the real turn plane. A camera
      // bolted to the fuselage would hide the nose crossing the airflow.
      const later=film.seek(Math.min(c.tick+69,film.tape.ticks)).p[0]
      const velocity=new Vector3(later.vx,later.vy,later.vz).normalize()
      const bend=velocity.addScaledVector(forward,-forward.dot(velocity))
      if(bend.lengthSq()>.035){
        side.copy(bend.normalize())
        up.crossVectors(side,forward).normalize()
        if(up.y<0)up.negate()
      }
    }
    if(c.kind==='shoulder'){
      const q=s.projectiles.find(x=>x.born===c.tick&&x.overShoulder&&x.target===c.seat)
      const port=new Vector3(q?.lane===4?-1:1,.51,0).applyQuaternion(orientation(a))
      if(port.dot(side)<0)side.negate()
    }
    return {...c,forward,side,up}
  })
}

// The regular paired shot establishes the pursuing pilot for three seconds.
// Only the explicitly selected replay gets an insert. The missile insert
// widens from the real ejection port as the actual round pitches over.
export function counterLens(s:Raid,opt:ReplayLens,cam:PerspectiveCamera,narrow:number){
  const a=s.p[0]
  if(!opt.counter||opt.mode!=='track'||!a.life||!s.p[opt.focus]?.life)return false
  const shot=opt.counter.find(c=>c.seat===opt.focus&&s.tick>=c.tick-(c.kind==='cobra'?28:34)&&
    s.tick<=c.tick+(c.kind==='cobra'?162:c.kind==='hook'?218:c.kind==='surge'?116:58))
  if(!shot)return false
  const {forward,side,up}=shot,dt=s.tick-shot.tick
  const aim=position(a)
  cam.up.copy(up)
  if(shot.kind==='hook'||shot.kind==='surge'){
    const burst=shot.kind==='surge'
    const f=MathUtils.smoothstep(dt,-34,burst?116:218)
    const span=(burst?79+40*f:82+22*Math.sin(f*Math.PI))*narrow
    cam.position.copy(aim).addScaledVector(up,span*(burst?.41:.83))
      .addScaledVector(side,-span*(burst?1.06:.56)).addScaledVector(forward,span*(f-.62))
    cam.up.copy(up).addScaledVector(side,.55).normalize()
    aim.addScaledVector(forward,burst?4:1-f*5).addScaledVector(side,4)
    cam.fov=43
  }else if(shot.kind==='cobra'){
    const f=MathUtils.smoothstep(dt,-28,162)
    const span=(64+5*f)*narrow
    cam.position.copy(aim).addScaledVector(side,span).addScaledVector(up,span*(.36-.21*f))
      .addScaledVector(forward,span*(.16-.83*f))
    // Frame the plume above the subtitle safe area at maximum incidence.
    aim.addScaledVector(up,.82).addScaledVector(forward,3.2-5*f)
    cam.fov=42
  }else{
    const q=s.projectiles.find(v=>v.born===shot.tick&&v.overShoulder&&v.target===shot.seat)
    if(dt>0&&!q)return false
    const spread=q?aim.distanceTo(q):0
    if(q)aim.lerp(new Vector3(q.x,q.y,q.z),.42)
    const u=MathUtils.smoothstep(dt,-34,57)
    const span=(48+1.29*spread)*narrow
    cam.position.copy(aim).addScaledVector(side,span).addScaledVector(up,span*(.51-.38*u))
      .addScaledVector(forward,span*(.13-.37*u))
    cam.fov=43
  }
  clearBoom(cam,a,6)
  cam.lookAt(aim)
  return true
}
