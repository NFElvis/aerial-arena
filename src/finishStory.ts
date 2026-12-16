import {PerspectiveCamera,Vector3 as V} from 'three'
import {clamp,HZ,orientation,position,type Match,type Plane,type Slot} from './core.ts'
import {fleet} from './fleet.ts'
import {lastContact,type FatePair} from './aftermath.ts'
import {placeClose,type CloseUp} from './finaleCamera.ts'
import {compose,headingBetween,onClearLine,openBoom,smooth,vertical} from './finaleLens.ts'
import type {Ending} from './duelEnd.ts'
import {sun} from './weather.ts'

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
type Junction=NonNullable<Ending['junction']>
type MatchCut={junction:Junction,outgoing:{heading:number,portraitLane:number,side:number},local:CloseUp}
export type Film={cut:Cut,paths?:FatePair,progress:number,follow?:number,side:number,airframe?:boolean,heading?:number,portraitLane?:number,pass?:Plane,passSide?:number,collision?:CloseUp,matchCut?:MatchCut}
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
  const matchCut=choice===10&&cut==='detail'&&plan.junction&&elapsed>=pre+.24?{
    junction:plan.junction,
    outgoing:{heading:plan.opening[victor],portraitLane:plan.depth[victor],side:plan.side},
    local:{heading:plan.heading,side:plan.side,tilt:plan.tilt,pair:false,at:plan.at,
      pan:clamp(elapsed-pre,-pre,2.1),after:elapsed-plan.burst,falling:!plan.violent}
  }:undefined
  const film:Film={cut,progress,paths,matchCut,side:plan.side,follow:route?.id,airframe,heading:plan.opening[id],portraitLane:choice===10?plan.depth[id]:undefined,pass:plan.pass,passSide:plan.passSide,collision}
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
type Lane=Pick<CloseUp,'heading'|'tilt'>
const matchedLanes=new WeakMap<Junction,Map<string,Lane|null>>()

// An editorial match on look-direction, not a camera move between world
// positions. Evaluate the receiving camera once against the saved handoff
// frame and adjacent aftermath poses. Keep unconvincing alternatives out.
export function matchLane(cam:PerspectiveCamera,id:Slot,narrow:number,m:MatchCut,calm:boolean){
  const {junction,local}=m, key=cam.aspect.toFixed(4)+':'+narrow.toFixed(4)+':'+calm
  let cache=matchedLanes.get(junction)
  if(!cache){cache=new Map();matchedLanes.set(junction,cache)}
  const prior=cache.get(key)
  if(prior!==undefined)return prior
  const temp=new PerspectiveCamera(cam.fov,cam.aspect,cam.near,cam.far)
  const subjects=junction.onCut.p,a=subjects[id],other=subjects[1-id]
  shoulder(temp,other,a,1,narrow,{cut:'shoulder',progress:1,...m.outgoing},calm)
  const look=temp.getWorldDirection(new V()),right=new V(1,0,0).applyQuaternion(temp.quaternion)
  const track=new V(a.vx,a.vy,a.vz).normalize(),trackSide=track.dot(right)
  const ray=Math.atan2(-look.x,-look.z),tilt=clamp(-look.y/Math.hypot(look.x,look.z),-.3,.83)
  const light=look.dot(sun),top=vertical.clone().applyQuaternion(orientation(a)),p=position(a)
  const onCut={...local,pan:.24,after:junction.after}
  placeClose(temp,a,other,narrow,onCut,calm)
  const original=temp.getWorldDirection(new V())
  const originalJump=original.angleTo(look),originalLight=Math.abs(original.dot(sun)-light)
  let best:Lane|null=null,bestScore=-Infinity
  if(originalJump>.84&&originalLight>.34){
    const e=junction.exit
    let closing:{view:V,angle:number,solar:number,pose:CloseUp}|undefined
    if(e){
      // Match both sides of the close-up. A quieter entry is not progress
      // if the same axis/lighting jump resurfaces at the victor's fly-by.
      const pose={...onCut,pan:e.pan,after:e.after}
      flyPast(temp,e.frame.p[e.winner],narrow,{
        cut:'hero',side:local.side,passSide:e.side,pass:e.pass,progress:0
      },calm)
      const view=temp.getWorldDirection(new V())
      placeClose(temp,e.frame.p[id],e.frame.p[1-id],narrow,pose,calm)
      const was=temp.getWorldDirection(new V())
      closing={view,pose,angle:was.angleTo(view),solar:Math.abs(was.dot(sun)-view.dot(sun))}
    }
    for(const shift of [0,.16,-.16,.29,-.29,.43,-.43]){
      for(const rise of [0,.16,-.16,.32]){
        const lane={heading:ray+shift,tilt:clamp(tilt+rise,-.3,.88)}
        const shot={...onCut,...lane}
        placeClose(temp,a,other,narrow,shot,calm)
        const camera=temp.getWorldDirection(new V()),angle=camera.angleTo(look),lightJump=Math.abs(camera.dot(sun)-light)
        const boom=temp.position.clone().sub(p),size=Math.abs(boom.normalize().dot(top))
        if(angle>.56||lightJump>.34||size<.38||!onClearLine(a,temp.position))continue
        const direction=track.dot(new V(1,0,0).applyQuaternion(temp.quaternion))
        if(Math.abs(trackSide)>.21&&direction*trackSide<-.018)continue
        let score=2.02*size-1.06*angle-1.22*lightJump
        if(e&&closing){
          placeClose(temp,e.frame.p[id],e.frame.p[1-id],narrow,{...closing.pose,...lane},calm)
          const from=temp.getWorldDirection(new V()),turn=from.angleTo(closing.view)
          const solar=Math.abs(from.dot(sun)-closing.view.dot(sun))
          if(turn>closing.angle+.2||solar>closing.solar+.12)continue
          if(angle+turn>originalJump+closing.angle-.18||lightJump+solar>originalLight+closing.solar-.12)continue
          score-=.22*turn+.32*solar
        }
        if(score<=bestScore)continue
        let blocked=false
        for(const [i,frame] of junction.follow.entries()){
          const subject=frame.p[id]
          placeClose(temp,subject,frame.p[1-id],narrow,{...shot,pan:i===0?.55:1.08,after:junction.after+(i===0?.31:.84)},calm)
          if(!onClearLine(subject,temp.position)){blocked=true;break}
        }
        if(!blocked){best=lane;bestScore=score}
      }
    }
  }
  if(cache.size>=12)cache.clear()
  cache.set(key,best)
  return best
}

export function storyCamera(cam:PerspectiveCamera,s:Match,id:Slot,narrow:number,film:Film,calm=false){
  const {cut}=film
  if(cut==='detail'&&film.matchCut){
    const lane=matchLane(cam,id,narrow,film.matchCut,calm)
    if(!lane)return false
    placeClose(cam,s.p[id],s.p[1-id],narrow,{...film.matchCut.local,...lane},calm)
    return true
  }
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
