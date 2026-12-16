import {PerspectiveCamera,Vector3 as V} from 'three'
import {clamp,HZ,orientation,position,type Match,type Plane,type Slot} from './core.ts'
import {fleet} from './fleet.ts'
import {lastContact,type FatePair} from './aftermath.ts'
import {placeClose,type CloseUp} from './finaleCamera.ts'
import {compose,headingBetween,onClearLine,openBoom,smooth,vertical} from './finaleLens.ts'
import type {Ending} from './duelEnd.ts'

// A camera travels only with a continuously recorded object. If the
// recording begins too late, or a sample is missing, use the duel cut.
export function filmedFlight(last:Match,frames:Match[]|undefined,subject:Slot,from:number){
  if(!frames||last.winner===2||last.reason==='时间结束')return
  const mark=lastContact(last,subject)
  if(!mark||mark.kind!=='chaser'||mark.splash)return
  const tick=last.tick,prior=frames[tick-1]?.projectiles.find(p=>p.id===mark.id&&p.owner===mark.owner)
  if(!prior)return
  const born=prior.born,length=tick-born
  if(length<20||length>3*HZ||born-from<18)return
  for(let i=born;i<tick;i++){
    if(!frames[i]?.projectiles.some(p=>p.id===mark.id&&p.owner===mark.owner&&p.born===born))return
  }
  const start=Math.max(from,born-37),entry=born+Math.min(6,Math.floor(length*.18))
  const tail=Math.min(13,Math.max(7,Math.floor(length*.21)))
  const first=(entry-start)/(HZ*.59)
  const travel=clamp((tick-tail-entry)/(HZ*.67),.72,1.62)
  return {id:mark.id,born,start,entry,tail,first,travel,release:first*(born-start)/(entry-start)}
}
export type Track=NonNullable<ReturnType<typeof filmedFlight>>
export type Cut='shoulder'|'reverse'|'ride'|'hero'|'detail'|'pair'|'orbit'|'score'
export type Film={cut:Cut,paths?:FatePair,progress:number,follow?:number,side:number,airframe?:boolean,heading?:number,portraitLane?:number,pass?:Plane,passSide?:number,collision?:CloseUp}
// Lock the survivor-side decision to the planned midpoint, not the
// current model roll. Prefer the top/canopy, but never pick the rock face
// over a clear side just to hit that angle.
export function passSide(p:Plane,preferred:number){
  const dir=headingVector(Math.atan2(p.vx,p.vz)),across=dir.clone().cross(vertical)
  const crest=vertical.clone().applyQuaternion(orientation(p)),centre=position(p)
  const weight=(sign:number)=>{
    const angle=across.clone().multiplyScalar(sign).addScaledVector(vertical,.4).normalize()
    const eye=centre.clone().addScaledVector(angle,66).addScaledVector(dir,13)
    return (onClearLine(p,eye)?1.4:0)+crest.dot(angle)+(sign===preferred?.24:0)
  }
  return weight(preferred)>=weight(-preferred)?preferred:-preferred
}
export function director(plan:Ending,elapsed:number,choice:number){
  const {timed,subject,hero,route,wide,pre,paths,defending,near,pair,winner}=plan
  const opposite:Slot=subject===0?1:0
  const victor:Slot=winner===2?opposite:winner
  let cut:Cut='detail',id=subject,progress=0,airframe=false
  if(timed)cut='score'
  else if(choice===8)cut='orbit'
  else if(choice===9){cut='pair';id=opposite}
  else if(choice===11)cut='detail'
  else if(choice===14&&winner!==2){
    if(elapsed<pre-.25)cut='reverse'
  }
  else if(choice===13&&route){
    const begin=route.release+.035,finish=pre-.14
    if(elapsed<begin){cut='shoulder';id=victor}
    else if(elapsed<finish){
      cut='ride'
      progress=clamp((elapsed-begin)/(finish-begin),0,1)
    }
  }
  else if(choice===12&&winner!==2){
    id=victor
    cut=elapsed<hero?'shoulder':'hero'
  }else if(elapsed>=hero&&winner!==2){
    cut='hero';id=victor
  }else if(pair){
    if(elapsed<wide){cut='pair';id=opposite}
  }else if(paths?.[subject].kind==='ground'){
    // A terrain exit can take place far from the other aircraft.
    cut='detail'
  }else if(route&&elapsed>=route.first&&elapsed<wide&&!defending){
    // Default edit stays with the established airframe when the action
    // leaves the foreground. The separate manual ride keeps its own lens.
    cut='ride';id=victor;airframe=true
    progress=(elapsed-route.first)/route.travel
  }else if(elapsed<wide||near&&!defending&&elapsed<pre+.24){
    if(defending||winner===2){cut='reverse';id=subject}
    else{cut='shoulder';id=victor}
  }
  if(cut==='hero')progress=clamp((elapsed-hero)/Math.max(.01,plan.duration-hero),0,1)
  if(cut==='shoulder'||cut==='reverse')progress=clamp(elapsed/(route?.first??((near?pre:wide)||1)),0,1)
  const collision=choice===10&&cut==='pair'?{
    heading:plan.heading,side:plan.side,tilt:plan.tilt,pair:true,at:plan.at,after:0,
    pan:elapsed-pre
  }:undefined
  const film:Film={cut,progress,paths,side:plan.side,follow:route?.id,airframe,heading:plan.opening[id],portraitLane:choice===10?plan.depth[id]:undefined,pass:plan.pass,passSide:plan.passSide,collision}
  return {film,id,mode:cut==='orbit'?8:cut==='pair'?9:1}
}

const headingVector=(heading:number)=>new V(Math.sin(heading),0,Math.cos(heading))

// An airborne camera platform picks its lane at the beginning of the
// shot. The actors can overtake one another without snapping the rig
// through 180° or crossing the edit's screen direction.
function shoulder(cam:PerspectiveCamera,a:Plane,b:Plane,k:number,narrow:number,film:Film,calm:boolean,glide=0){
  const front=position(a),target=position(b),delta=target.clone().sub(front)
  const separation=delta.length(),velocity=new V(a.vx,a.vy,a.vz)
  const lane=film.heading??headingBetween(front,front.clone().add(velocity),a.yaw+Math.PI)
  const close=calm?0:smooth(k), sign=film.side
  const trim=headingBetween(front,front.clone().add(velocity),lane)
  const dir=headingVector(lane).lerp(headingVector(trim),.25).normalize()
  const depth=film.portraitLane===undefined?dir:headingVector(film.portraitLane)
  // A narrow portrait makes a side-by-side camera unnecessarily wide.
  // Shoot farther down the recorded depth axis; mild altitude separation
  // stacks the two real planes diagonally without rolling the horizon.
  const alignment=smooth((dir.dot(depth)+.55)/.85)
  const portrait=film.portraitLane===undefined?0:smooth((.66-cam.aspect)/.2)*alignment*
    smooth((separation-28)/43)*(1-smooth((separation-450)/250))
  const place=(stack:number)=>{
    const diagonal=dir.clone().lerp(depth,.86*stack).normalize()
    const side=diagonal.clone().cross(vertical).multiplyScalar(sign)
    const crop=Math.min(1.65,Math.sqrt(narrow)),scale=fleet[a.jet].distance*(crop+(1-crop)*stack*.72)
    const offset=(45-12*close+9*glide-stack*22)*scale,span=(59-9*close-6*glide-stack*8)*scale
    cam.position.copy(front).addScaledVector(diagonal,-span).addScaledVector(side,offset)
      .addScaledVector(vertical,(12-2*close+stack*15)*scale-clamp(a.vy*.085,-18,18))
    openBoom(a,cam.position)
    const own=front.clone().sub(cam.position).normalize(),other=target.clone().sub(cam.position).normalize()
    const angle=own.angleTo(other)
    const include=(1-smooth((angle-.36)/.8))*smooth((separation-9)/25)
    const lean=.41*include
    const aim=own.lerp(other,lean).normalize().multiplyScalar(cam.position.distanceTo(front)).add(cam.position)
      .addScaledVector(vertical,1.8)
    compose(cam,aim,front,8.8*fleet[a.jet].distance,27-3*close,target,6.7,include)
  }
  place(0)
  // Do not restage a narrow shot that already frames both aircraft
  // comfortably. Only an otherwise wide lens merits this alternative.
  const initialFov=cam.fov
  const stacked=portrait*smooth((initialFov-58)/12)
  if(stacked>0){
    place(stacked)
    // Some crossovers look tighter already from the original shoulder.
    // Blend back continuously rather than changing rigs on a threshold.
    const improvement=smooth((initialFov-cam.fov)/5)
    if(improvement<1)place(stacked*improvement)
  }
}

// This is a replay of a recorded prop, not a simulation of its motion. Keep
// a wide sightline from slightly above; never orbit a velocity vector
// that may be near vertical. If terrain interrupts the actor, continue
// the same phase from a usable shoulder rather than jumping to an impact pose.
function travel(cam:PerspectiveCamera,s:Match,id:Slot,film:Film,narrow:number,calm:boolean){
  const actor=s.projectiles.find(p=>p.id===film.follow)
  if(!actor)return false
  const a=s.p[id],target=position(a),p=new V(actor.x,actor.y,actor.z)
  const delta=target.clone().sub(p),length=delta.length(),lane=film.heading??a.yaw
  const dir=length>4?delta.normalize():headingVector(lane)
  const side=headingVector(lane).cross(vertical).multiplyScalar(film.side)
  const k=calm?0:smooth(film.progress),crop=Math.min(1.55,Math.sqrt(narrow))
  cam.position.copy(p).addScaledVector(dir,-(16+k*4)*crop)
    .addScaledVector(side,(10-3*k)*crop).addScaledVector(vertical,6+2*k)
  const anchor={...a,x:p.x,y:p.y,z:p.z}
  if(!onClearLine(anchor,cam.position))openBoom(anchor,cam.position,10)
  const near=p.clone().sub(cam.position).normalize(),far=target.clone().sub(cam.position).normalize()
  const include=1-smooth((near.angleTo(far)-.28)/.74)
  const aim=near.lerp(far,.52*include).normalize().add(cam.position)
  compose(cam,aim,p,1.4,41-10*k,target,4,include)
  return true
}

// A passing aircraft is filmed from a camera parked abeam of its recorded
// path. Keep the optical axis following it; do not attach the camera to
// its roll, nor fake the path to make the fly-past work.
function flyPast(cam:PerspectiveCamera,a:Plane,narrow:number,film:Film,calm:boolean){
  const centre=position(a),p=film.pass??a,pivot=position(p),scale=fleet[a.jet].distance*Math.min(1.45,Math.sqrt(narrow))
  const lane=Math.atan2(p.vx,p.vz),dir=headingVector(lane)
  const side=dir.clone().cross(vertical).multiplyScalar(film.passSide??-film.side)
  const k=smooth(film.progress)
  // A touch of parallel travel reduces the angular peak of the pan,
  // while still letting the subject cross the lens almost at a standstill.
  cam.position.copy(pivot).lerp(centre,calm?.72:.37).addScaledVector(side,(calm?79:53)*scale)
    .addScaledVector(vertical,(calm?22:21)*scale).addScaledVector(dir,13*scale)
  openBoom(a,cam.position)
  const aim=centre.clone().addScaledVector(dir,(calm?1.5:4.7)*(1-k))
    .addScaledVector(vertical,2.5)
  compose(cam,aim,centre,8.2*fleet[a.jet].distance,calm?30:26)
}
export function storyCamera(cam:PerspectiveCamera,s:Match,id:Slot,narrow:number,film:Film,calm=false){
  const {cut}=film
  if(cut==='ride'){
    // Match the preceding shoulder exactly on its outgoing frame, then
    // glide only a few metres. Keeping the entire nearer aircraft visible
    // also keeps the bottom transport controls out of its silhouette.
    if(film.airframe){
      shoulder(cam,s.p[id],s.p[1-id],1,narrow,film,calm,calm?0:smooth(film.progress))
      return true
    }
    if(travel(cam,s,id,film,narrow,calm))return true
    shoulder(cam,s.p[id],s.p[1-id],film.progress,narrow,film,calm)
  }else if(cut==='hero')flyPast(cam,s.p[id],narrow,film,calm)
  else if(cut==='shoulder'||cut==='reverse')shoulder(cam,s.p[id],s.p[1-id],film.progress,narrow,film,calm)
  else if(cut==='pair'&&film.collision){
    placeClose(cam,s.p[1-id],s.p[id],narrow,film.collision,calm)
  }else return false
  return true
}
