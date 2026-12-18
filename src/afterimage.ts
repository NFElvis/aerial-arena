import {ashCentre} from './lastLight.ts'
import {PerspectiveCamera,Vector3 as V} from 'three'
import {ahead,clamp,orientation,position,type Match,type Plane,type Slot} from './core.ts'
import {lastContact,screenMatch} from './aftermath.ts'
import {fleet} from './fleet.ts'
import {lensLift} from './finaleCamera.ts'
import {storyCamera,type Film} from './finishStory.ts'
import {ends,fins,noses,tails,wings} from './planform.ts'
import {fragmentPosition} from './wreckage.ts'
import type {Ending} from './duelEnd.ts'

const Y=new V(0,1,0)
const LOOK=.42                         // favor the survivor, never a midpoint wide
const RETURN=1.31                     // seconds within the existing hero shot
const cues=new WeakMap<Ending,Map<string,{side:number; tele:number}>>() // fixed before frame one; 0 means native
const smooth=(a:number,b:number,t:number)=>{const u=clamp((t-a)/(b-a),0,1);return u*u*(3-2*u)}
// The camera measures the same rising centre as the crew of drifting embers.
const cue=ashCentre
function points(a:Plane){
  const k=a.jet,p=position(a),q=orientation(a),s=fleet[k].distance
  const local=[new V(0,0,noses[k]),new V(0,0,ends[k])]
  for(const side of [-1,1]){
    for(const [x,f,b,h] of wings[k]) local.push(new V(x*side,h,f),new V(x*side,h,b))
    for(const [x,y,z] of fins[k]) local.push(new V(x*side,y,z))
    for(const [x,z] of tails[k]) local.push(new V(x*side,0,z))
  }
  return local.map(v=>v.multiplyScalar(s).applyQuaternion(q).add(p))
}
function toScreen(camera:PerspectiveCamera,v:V){
  const p=v.clone().applyMatrix4(camera.matrixWorldInverse)
  if(p.z>=-camera.near)return
  return p.applyMatrix4(camera.projectionMatrix)
}
function project(camera:PerspectiveCamera,pts:V[]){
  return pts.map(p=>toScreen(camera,p))
}
function maxEdge(pts:ReturnType<typeof project>){
  return Math.max(...pts.map(p=>p?Math.max(Math.abs(p.x),Math.abs(p.y)):Infinity))
}
function ready(c:PerspectiveCamera){c.updateProjectionMatrix();c.updateMatrixWorld(true)}

function sketch(c:PerspectiveCamera,s:Match,id:Slot,d:number,effect:number,side:number,tele=0){
  const a=s.p[id],l=s.p[1-id],front=position(a),wreck=position(l),smoke=cue(l,effect)
  const flat=wreck.clone().sub(front);flat.y=0
  if(flat.length()<70||Math.abs(wreck.y-front.y)>flat.length()*.55)return false
  flat.normalize()
  const lateral=new V().crossVectors(flat,Y).multiplyScalar(side)
  const cap=Math.min(1,c.aspect),scl=fleet[a.jet].distance
  const nativeEye=c.position.clone(),nativeFov=c.fov
  const nativeAim=new V(0,0,-1).applyQuaternion(c.quaternion)
    .multiplyScalar(nativeEye.distanceTo(front)).add(nativeEye)
  // Let the viewer register a true two-subject shot, then pan before
  // transferring the boom. This keeps the wreck exiting on one side.
  const travel=smooth(.46,RETURN,d),look=smooth(.26,.95,d)
  const back=(33+30*(1-cap))*scl,lane=(9+16*cap)*scl
  // Compress two *actual* depths for the opening beat. Back off the
  // boom but keep the survivor's apparent scale with the optical zoom.
  const compression=tele*(1-smooth(.22,.86,d))
  const extra=Math.min(170,wreck.distanceTo(front)*.32,back*2.65)*compression
  const artEye=front.clone().addScaledVector(flat,-(back+extra))
    .addScaledVector(lateral,lane*(1+.10*compression)).addScaledVector(Y,(10+4*compression)*scl)
  // Arc in polar space; Cartesian chords can squeeze inside the safe
  // viewing distance and cause an abrupt reversal in a narrow viewport.
  const r0=artEye.clone().sub(front),r1=nativeEye.clone().sub(front)
  const theta=Math.atan2(r0.x,r0.z),angle=Math.atan2(r1.x,r1.z)-theta
  const az=theta+Math.atan2(Math.sin(angle),Math.cos(angle))*travel
  const radius=Math.hypot(r0.x,r0.z)*(1-travel)+Math.hypot(r1.x,r1.z)*travel
  c.position.copy(front).add(new V(Math.sin(az)*radius,r0.y+(r1.y-r0.y)*travel,Math.cos(az)*radius))
  const lift=lensLift(a,c.position)
  if(lift>Math.min(5,c.position.distanceTo(front)*.09))return false
  c.position.y+=lift*(1-travel)
  const win=front.clone().sub(c.position).normalize(),far=smoke.clone().sub(c.position).normalize()
  c.up.copy(Y)
  const away=nativeAim.sub(c.position).normalize()
  c.lookAt(win.lerp(far,(LOOK*(.78+.22*cap)+compression*.09)*(1-look)).lerp(away,travel).normalize().add(c.position))
  const normal=43+37*(1-cap)**.35
  const baselineRange=Math.hypot(back,lane,10*scl)
  const range=artEye.distanceTo(front)
  const wide=2*Math.atan(Math.tan(normal*Math.PI/360)*baselineRange/range)*180/Math.PI
  c.fov=wide+(nativeFov-wide)*travel
  ready(c)
  // Fit the real planform plus margin rather than assuming a desktop crop.
  // Do not override the untouched hero class once the transition ends.
  const geometry=points(a)
  const bound=maxEdge(project(c,geometry))
  const goal=.84+.15*travel
  if(!Number.isFinite(bound))return false
  if(bound>goal){
    const need=2*Math.atan(Math.tan(c.fov*Math.PI/360)*bound/goal)*180/Math.PI
    if(need>92||travel>.92&&need>nativeFov+3)return false
    c.fov=need;ready(c)
  }
  if(Math.abs(new V(0,0,-1).applyQuaternion(c.quaternion).y)>.68)return false
  return true
}

function validate(template:PerspectiveCamera,plan:Ending,last:Match,id:Slot,film:Film,side:number,ageAt:(delta:number)=>number,tele=0){
  const c=template.clone()
  let prev:V|undefined,previousNose:V|undefined,previousQ=c.quaternion.clone(),sign=0
  for(let i=0;i<=24;i++){
    const d=RETURN*i/24,effect=ageAt(d),s=screenMatch(last,film.paths!,effect),winner=s.p[id],wreck=s.p[1-id]
    storyCamera(c,s,id,Math.max(1,1.34/c.aspect),{...film,progress:d/(plan.duration-plan.hero)})
    if(i<24&&!sketch(c,s,id,d,effect,side,tele))return false
    ready(c)
    const front=position(winner),p=toScreen(c,front)
    const n=toScreen(c,front.clone().addScaledVector(ahead(winner),6))
    if(!p||!n)return false
    const nose=n.sub(p)
    if(i>0&&(prev!.distanceTo(p)>.16||previousNose!.angleTo(nose)>.48||previousQ.angleTo(c.quaternion)>.18))return false
    prev=p;previousNose=nose;previousQ.copy(c.quaternion)
    if(d<=.32){
      const smoke=cue(wreck,effect),q=orientation(wreck)
      if(lensLift({...wreck,x:smoke.x,y:smoke.y,z:smoke.z},c.position)>1)return false
      const debris=Array.from({length:4},(_,j)=>fragmentPosition(new V(),wreck,q,j,effect))
      // Use the actual visible debris anchors, never a fabricated wreck position.
      if(debris.some(v=>lensLift({...wreck,x:v.x,y:v.y,z:v.z},c.position)>1))return false
      const refs=project(c,[smoke,...debris]), plume=refs[0]
      if(!plume||maxEdge(refs)>.89||Math.abs(plume.x-p.x)<.45)return false
      // The entire solid silhouette stays away from the plume. The 0.12
      // gap also provides enough thumbnail contrast at narrow widths.
      const axis=Math.sign(plume.x-p.x)
      if(sign&&axis!==sign)return false
      sign=axis
      if(project(c,points(winner)).some(v=>!v||axis*(plume.x-v.x)<.12))return false
    }
  }
  return true
}

// Call AFTER native storyCamera. 'last' is the untouched Match, 'screen'
// is the existing visual Match. No changes to either or to Film.
// 'ageAt' must be the same mapping as endingShot (seconds since hero -> effect).
export function placeAfterimage(camera:PerspectiveCamera,plan:Ending,last:Match,screen:Match,id:Slot,
  film:Film,effect:number,ageAt:(delta:number)=>number){
  const d=film.progress*(plan.duration-plan.hero)
  if(film.cut!=='hero'||!film.paths||!(d>=0&&d<RETURN)||plan.duration-plan.hero<RETURN||
    film.paths[1-id].kind!=='breakup'||film.paths[id].kind!=='pass')return false
  const impact=lastContact(last,id===0?1:0)
  if(!impact||impact.splash||impact.owner!==id)return false
  let variants=cues.get(plan)
  if(!variants){variants=new Map();cues.set(plan,variants)}
  const key=String(camera.aspect)
  let recipe=variants.get(key)
  if(recipe===undefined){
    const first=screenMatch(last,film.paths,ageAt(0)),w=first.p[id],l=first.p[1-id]
    const native=camera.clone()
    storyCamera(native,first,id,Math.max(1,1.34/native.aspect),{...film,progress:0})
    const offset=position(l).sub(position(w)).cross(Y)
    const fallback=offset.dot(native.position.clone().sub(position(w)))<0?-1:1
    const side=[fallback,-fallback].find(sign=>validate(camera,plan,last,id,film,sign,ageAt))??0
    const tele=side?([1,.65,.35].find(amount=>validate(camera,plan,last,id,film,side,ageAt,amount))??0):0
    recipe={side,tele}
    if(variants.size>=8)variants.clear()
    variants.set(key,recipe)
  }
  const {side,tele}=recipe
  if(!side)return false
  const candidate=camera.clone()
  if(!sketch(candidate,screen,id,d,effect,side,tele))return false
  camera.position.copy(candidate.position);camera.quaternion.copy(candidate.quaternion);camera.up.copy(Y)
  camera.fov=candidate.fov
  return true
}
