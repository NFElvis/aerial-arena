import {PerspectiveCamera,Vector3 as V} from 'three'
import {ahead,clamp,HZ,orientation,position,type Match,type Plane,type Slot} from './core.ts'
import {fleet} from './fleet.ts'
import {labelFor,lastContact,type FatePair} from './aftermath.ts'
import {lensLift} from './finaleCamera.ts'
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
export type Film={cut:Cut,paths?:FatePair,progress:number,follow?:number,side:number}
export function endingCaption(plan:Ending,t:number,cut:Cut){
  if(cut==='hero')return plan.deficit>=20?'逆转取胜':'胜方脱离'
  if(t>=plan.pre&&plan.paths){
    const path=plan.paths[plan.subject]
    if(plan.ignition&&plan.winner===2)return '同时击毁'
    if(plan.airburst&&t<plan.pre+.58)return '近炸'
    if(t>=plan.tear)return path.sever!==undefined?'尾段断裂':'机翼断裂'
    if(t<plan.burst)return '出局瞬间'
    if(!plan.ignition||plan.violent)return labelFor[path.kind]
    if(t<plan.flare+.28&&!plan.airburst)return '命中起火'
    return path.kind==='spiral'?'失控翻滚':'带火下坠'
  }
  if(cut==='ride')return '追随航迹'
  if(cut==='shoulder')return plan.pair?'交会':'最后追击'
  if(cut==='reverse')return '迫近'
  if(cut==='pair')return '双机同框'
  if(cut==='orbit')return '观察 · 拖动环视'
  return t>=plan.run?'最后一刻':'近景跟拍'
}

export function director(plan:Ending,elapsed:number,choice:number){
  const {timed,subject,hero,route,wide,pre,paths,defending,near,pair,winner}=plan
  const opposite:Slot=subject===0?1:0
  const victor:Slot=winner===2?opposite:winner
  let cut:Cut='detail',id=subject,progress=0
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
  }else if(winner===2&&plan.ignition&&elapsed>=plan.burst+1.18){
    cut='pair';id=opposite
  }else if(pair){
    if(elapsed<wide){cut='pair';id=opposite}
  }else if(paths?.[subject].kind==='ground'){
    // A terrain exit can take place far from the other aircraft.
    cut='detail'
  }else if(route&&elapsed>=route.first&&elapsed<wide&&!defending){
    cut='ride'
    progress=(elapsed-route.first)/route.travel
  }else if(elapsed<wide||near&&!defending&&elapsed<(plan.ignition?plan.burst:pre+.24)){
    if(defending||winner===2){cut='reverse';id=subject}
    else{cut='shoulder';id=victor}
  }
  if(cut==='hero')progress=clamp((elapsed-hero)/Math.max(.01,plan.duration-hero),0,1)
  if(cut==='shoulder'||cut==='reverse')progress=clamp(elapsed/(route?.first??((near?pre:wide)||1)),0,1)
  const film:Film={cut,progress,paths,side:plan.side,follow:route?.id}
  return {film,id,mode:cut==='orbit'?8:cut==='pair'?9:1}
}

const Y=new V(0,1,0)
function safeLook(cam:PerspectiveCamera,a:Plane,aim:V){
  const lift=lensLift(a,cam.position)
  if(lift>0)cam.position.y+=lift
  cam.up.copy(Y)
  cam.lookAt(aim)
}
function broadside(dir:V,a:Plane){
  const side=dir.clone().cross(Y)
  if(side.lengthSq()<.002)side.set(Math.cos(a.yaw),0,-Math.sin(a.yaw))
  return side.normalize()
}

// Frame the protagonist off-centre, with open space leading to the other
// aircraft. Reverse the same composition when the viewer was shot down.
function shoulder(cam:PerspectiveCamera,a:Plane,b:Plane,k:number,narrow:number,sign:number){
  const front=position(a),target=position(b),delta=target.clone().sub(front)
  const separation=delta.length(),dir=separation<1?ahead(a):delta.normalize()
  const side=broadside(dir,a).multiplyScalar(sign)
  const lens=1+.84*clamp((separation-280)/750,0,1)
  const scale=narrow*fleet[a.jet].distance
  const distance=(36-5*k)*scale*lens
  const lift=new V().crossVectors(side,dir).multiplyScalar(sign)
  cam.position.copy(front).addScaledVector(dir,-distance)
    .addScaledVector(side,14-2*k).addScaledVector(lift,7.4-2.1*k)
  cam.position.y+=lensLift(a,cam.position)
  const own=front.sub(cam.position).normalize(),other=target.sub(cam.position).normalize()
  const aim=own.clone().lerp(other,.56).normalize().add(cam.position)
  const half=Math.max(Math.atan(.428/lens),own.angleTo(other)*.57+Math.atan(9.7*scale/cam.position.distanceTo(position(a))))
  cam.fov=Math.min(106,half*360/Math.PI)
  cam.up.copy(Y);cam.lookAt(aim)
}

// Read the prop's rendered position, never extrapolate beyond the recorded
// path. Keep the camera clear of the bright exhaust and the final contact.
function travel(cam:PerspectiveCamera,s:Match,id:Slot,film:Film,narrow:number){
  const actor=s.projectiles.find(p=>p.id===film.follow)
  if(!actor)return false
  const a=s.p[id],target=position(a),p=new V(actor.x,actor.y,actor.z)
  const dir=target.clone().sub(p).normalize(),side=broadside(dir,a).multiplyScalar(film.side)
  const rise=side.clone().cross(dir).multiplyScalar(film.side)
  const u=film.progress
  cam.position.copy(p).addScaledVector(dir,-(8+u*4)*narrow)
    .addScaledVector(side,3.6-u*.96).addScaledVector(rise,1.62+u*.43)
  const anchor={...a,x:p.x,y:p.y,z:p.z}
  const lift=lensLift(anchor,cam.position)
  if(lift>3.2)return false
  cam.position.y+=lift
  const near=p.sub(cam.position).normalize(),far=target.sub(cam.position).normalize()
  cam.fov=49-8*u
  cam.up.copy(Y);cam.lookAt(near.lerp(far,.54).add(cam.position))
  return true
}

// The survivor crosses the lens, revealing the pilot's livery and wear.
// The camera sweeps past in world space, retaining a stable horizon.
function flyPast(cam:PerspectiveCamera,a:Plane,k:number,narrow:number,sign:number){
  const centre=position(a),dir=ahead(a),side=broadside(dir,a).multiplyScalar(sign)
  const crest=new V(0,1,0).applyQuaternion(orientation(a))
  const scale=fleet[a.jet].distance*narrow
  cam.position.copy(centre).addScaledVector(dir,(37-84*k)*scale)
    .addScaledVector(side,(27+7*k)*scale)
    .addScaledVector(Y,(8.5+3*k)*scale).addScaledVector(crest,5*scale)
  cam.fov=40+4*Math.sin(Math.PI*k)
  safeLook(cam,a,centre.addScaledVector(dir,2.4-3.4*k))
}
export function storyCamera(cam:PerspectiveCamera,s:Match,id:Slot,narrow:number,film:Film){
  const {cut,side,progress}=film
  if(cut==='ride')return travel(cam,s,id,film,narrow)
  if(cut==='hero')flyPast(cam,s.p[id],progress,narrow,-side)
  else if(cut==='shoulder'||cut==='reverse'){
    const other=s.p[1-id],event=cut==='reverse'?s.projectiles.find(p=>p.id===film.follow):undefined
    shoulder(cam,s.p[id],event?{...other,x:event.x,y:event.y,z:event.z}:other,progress,narrow,side)
  }
  else return false
  return true
}
