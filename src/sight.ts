import {HZ,openView,type Match,type Plane,type Slot} from './core.ts'
import {cloudClarity} from './weather.ts'

// Shared game rule. View angle, zoom, frame rate and drawing
// quality never decide what a participant can know.
export const sightRange=8000
export const memorySeconds=4
type Motion=Pick<Plane,'x'|'y'|'z'|'vx'|'vy'|'vz'>
type Track=Motion&{arc:number,recent:number,straight:number}
export type Sighting={tick:number,since:number,closeTicks:number,p:[Track,Track]}

export function inSight(a:Plane,b:Plane){
  return (b.x-a.x)**2+(b.y-a.y)**2+(b.z-a.z)**2<=sightRange*sightRange&&openView(a,b)
}

// Estimate curvature from consecutive *visible* velocity samples. Never
// read an opponent's control inputs, pilot style or internal turn history.
function sample(p:Plane,prev?:Track):Track{
  const {x,y,z,vx,vy,vz}=p
  const track={x,y,z,vx,vy,vz,arc:0,recent:0,straight:0}
  if(!prev||!p.realistic||Math.hypot(vx,vz)<.5*p.speed)return track
  const turn=Math.atan2(prev.vx*vz-prev.vz*vx,prev.vx*vx+prev.vz*vz)
  track.recent=prev.recent*Math.exp(-1/HZ/10)+turn
  if(Math.abs(turn)>.12/HZ){
    track.arc=Math.max(-2*Math.PI,Math.min(2*Math.PI,prev.arc+turn))
  }else if(prev.arc!==0&&prev.straight+1/HZ<=5){
    track.arc=prev.arc
    track.straight=prev.straight+1/HZ
  }
  return track
}

// Both seats share the same unobstructed segment. Capture once in the
// simulation, including in headless matches. Merely asking for an
// observation must never advance history.
export function recordSight(s:Match){
  if(s.free)return
  const [a,b]=s.p
  // Preserve the original rules of classic replays and their takeovers.
  s.clarity=a.realistic?cloudClarity(a.map,a,b,s.tick/HZ,sightRange):1
  a.clouded=b.clouded=s.clarity<(a.clouded?.12:.02)
  if(!inSight(a,b)){
    if(s.sight&&s.tick-s.sight.tick>memorySeconds*HZ)s.sight=null
    return
  }
  const prev=s.sight?.tick===s.tick-1?s.sight:null
  const p:[Track,Track]=[sample(a,prev?.p[0]),sample(b,prev?.p[1])]
  if(!prev&&s.sight){
    // Reuse only what was seen *before* a short interruption. Never
    // infer a turn from the difference across a gap in observations.
    const gap=(s.tick-s.sight.tick)/HZ
    if(gap>0&&gap<=memorySeconds){
      const fade=Math.exp(-gap/7)
      for(const i of [0,1] as const){
        p[i].recent=s.sight.p[i].recent*fade
        p[i].arc=s.sight.p[i].arc*fade
      }
    }
  }
  // A short interruption resets the continuous close-flight interval,
  // even if a prior heading is still remembered.
  const near=(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2<=800**2
  const closeTicks=near?Math.min(60*HZ,(prev?.closeTicks??0)+1):0
  s.sight={tick:s.tick,since:prev?.since??s.tick,closeTicks,p}
}
export function cloneSight(s:Sighting|null):Sighting|null{
  return s?{...s,p:[{...s.p[0]},{...s.p[1]}]}:null
}
export function lastContact(s:Match,id:Slot){
  if(!s.sight||s.free)return null
  const age=(s.tick-s.sight.tick)/HZ
  if(age<=0||age>memorySeconds)return null
  const {x,y,z,vx,vy,vz}=s.sight.p[1-id]
  return {x,y,z,vx,vy,vz,age}
}

// The equipment chosen before the match and the public score survive
// loss of sight. Motion fields explicitly become null, including at an
// occluded opening where a pilot has never seen the other aircraft.
export function observeRival(s:Match,id:Slot){
  const b=s.p[1-id]
  const {map,jet,gun,missile,realistic,life,hitAge}=b
  const score={map,jet,gun,missile,realistic,life,hitAge}
  // Only the public starting board is disclosed on visual contact.
  if(s.free||!inSight(s.p[0],s.p[1])){
    return {visible:false as const,lastSeen:lastContact(s,id),closeTime:0,observed:{arc:0,recent:0},
      other:{...score,gun:b.initialGun??gun,missile:b.initialType??missile,x:null,y:null,z:null,vx:null,vy:null,vz:null,speed:null,
        yaw:null,pitch:null,bank:null,channel:null,rockets:null}}
  }
  const {x,y,z,vx,vy,vz,speed,yaw,pitch,bank,channel,rockets}=b
  const record=s.sight?.tick===s.tick?s.sight.p[1-id]:null
  return {visible:true as const,lastSeen:null,closeTime:record?(s.sight?.closeTicks??0)/HZ:0,
    observed:{arc:record?.arc??0,recent:record?.recent??0},
    other:{...score,...(b.pack?{pack:b.pack}:{}),x,y,z,vx,vy,vz,speed,yaw,pitch,bank,channel,rockets}}
}
