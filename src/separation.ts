import {Quaternion,Vector3 as V} from 'three'
import {orientation,position,STEP,type Plane} from './core.ts'
import {applyWear,type Component} from './damage.ts'
import {ends,fins,ravenForeplane,tails,wings} from './planform.ts'
import {exterior} from './outerShape.ts'
import type {Airframe} from './fleet.ts'
import {MIN_SPEED} from './flight.ts'

// Keep the last event on the recording briefly for the HUD. All fields are
// immutable so scrubbing and taking over never share mutable collision state.
export type Collision=Readonly<{tick:number,x:number,y:number,z:number,parts:readonly [Component,Component],loss:readonly [number,number]}>
type Piece={part:Component,points:V[],edges:V[],normals:V[],center:V,radius:number}
type Pose={p:V,q:Quaternion}
type Pair=[Pose,Pose]
const templates=new Map<Airframe,Piece[]>()
const solid=(part:Component)=>part==='hull'||part==='engine'
const signOf=(v:V)=>Math.sign(Math.abs(v.x)>Math.abs(v.y)&&Math.abs(v.x)>Math.abs(v.z)?v.x:
  Math.abs(v.y)>Math.abs(v.z)?v.y:v.z)||1

// Airframe-only convex sections. Thin panels follow each model's outline
// and bank. Empty air between a wing, the nose and the tail stays empty.
function shape(jet:Airframe){
  const cached=templates.get(jet)
  if(cached)return cached
  const parts:Piece[]=[]
  function panel(part:Component,face:V[],half:V){
    const points=face.flatMap(v=>[v.clone().sub(half),v.clone().add(half)])
    const rim=face.map((v,i)=>v.clone().sub(face[(i+1)%face.length]).normalize())
    const edges=[...rim,half.clone().normalize()]
    const normals=[rim[0].clone().cross(rim[1]).normalize(),...rim.map(v=>v.clone().cross(half).normalize())]
    const center=face.reduce((p,v)=>p.add(v),new V()).multiplyScalar(1/face.length)
    const radius=Math.max(...points.map(p=>p.distanceTo(center)))
    parts.push({part,points,edges,normals,center,radius})
  }
  const width=jet==='wisp'?.93:jet==='orca'?1.78:1.42
  function body(part:Component,z0:number,z1:number,w0:number,w1:number,height:number){
    panel(part,[new V(-w0,0,z0),new V(w0,0,z0),new V(w1,0,z1),new V(-w1,0,z1)],new V(0,height,0))
  }
  const nose=exterior[jet].nose
  body('hull',nose,nose+2,.025,.41,.23)
  body('hull',nose+2,-5,.41,.73,.47)
  body('hull',-5,-1,.73,width,1)
  body('hull',-1,3.6,width,width,.89)
  body('engine',3.6,ends[jet],width,width*.73,.76)
  for(const sign of [-1,1]){
    const part=sign<0?'port':'starboard'
    const rows=wings[jet]
    for(let i=1;i<rows.length;i++){
      const [x,l,r,h]=rows[i-1],[X,L,R,H]=rows[i]
      panel(part,[new V(sign*x,h,l),new V(sign*X,H,L),new V(sign*X,H,R),new V(sign*x,h,r)],new V(0,.16,0))
    }
    panel('tail',tails[jet].map(([x,z])=>new V(sign*x,.18,z)),new V(0,.14,0))
    if(jet==='raven')panel('tail',ravenForeplane.map(([x,z])=>new V(sign*x,.25,z)),new V(0,.12,0))
    if(jet!=='wisp'||sign>0)panel('tail',fins[jet].map(([x,y,z])=>new V(sign*x,y,z)),new V(.14,0,0))
  }
  templates.set(jet,parts)
  return parts
}

export function nearPair(a:Plane,b:Plane):Pair|undefined{
  if((a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2>48**2)return
  return [{p:position(a),q:orientation(a)},{p:position(b),q:orientation(b)}]
}
function rotated(jet:Airframe,q:Quaternion){
  const turn=(v:V)=>v.clone().applyQuaternion(q)
  return shape(jet).map(p=>({...p,center:turn(p.center),points:p.points.map(turn),
    normals:p.normals.map(turn),edges:p.edges.map(turn)}))
}
type Hit={t:number,closing:number,normal:V,depth:number,left:Component,right:Component}
// Swept separating axes. Intersect the time intervals during which the two
// projections overlap. A thin wing can cross another between whole frames.
function sweep(a:Piece,b:Piece,start:V,path:V):Hit|undefined{
  const center=start.clone().add(a.center).sub(b.center)
  const u=Math.max(0,Math.min(1,-center.dot(path)/(path.lengthSq()||1)))
  if(center.clone().addScaledVector(path,u).lengthSq()>(a.radius+b.radius)**2)return
  let enter=0,exit=1,depth=Infinity,closing=0
  const normal=new V()
  function overlap(n:V){
    let lo=Infinity,hi=-Infinity,min=Infinity,max=-Infinity
    for(const p of a.points){const d=p.dot(n);lo=Math.min(lo,d);hi=Math.max(hi,d)}
    for(const p of b.points){const d=p.dot(n);min=Math.min(min,d);max=Math.max(max,d)}
    const origin=start.dot(n),delta=path.dot(n)
    const lower=min-hi-origin,upper=max-lo-origin
    if(Math.abs(delta)<1e-9){
      if(lower>=0||upper<=0)return false
    }else{
      const first=(delta>0?lower:upper)/delta,last=(delta>0?upper:lower)/delta
      if(first>enter){enter=first;closing=Math.abs(delta)/STEP}
      exit=Math.min(exit,last)
      if(enter>=exit-1e-9)return false
    }
    const pen=Math.min(delta-lower,upper-delta)
    if(pen<depth){
      depth=pen
      const side=2*delta-upper-lower
      normal.copy(n).multiplyScalar(Math.abs(side)>1e-8?Math.sign(side):signOf(n)*signOf(start))
    }
    return true
  }
  for(const n of a.normals)if(!overlap(n))return
  for(const n of b.normals)if(!overlap(n))return
  const axis=new V()
  for(const l of a.edges)for(const r of b.edges){
    axis.crossVectors(l,r)
    if(axis.lengthSq()>1e-9&&!overlap(axis.normalize()))return
  }
  return {t:enter,closing,normal,depth,left:a.part,right:b.part}
}
function changeSpeed(a:Plane,speed:number){
  const ratio=speed/Math.max(.001,a.speed)
  a.speedRate+=(speed-a.speed)*.12/STEP
  a.speed=speed;a.vx*=ratio;a.vy*=ratio;a.vz*=ratio
}
function wear(a:Plane,part:Component,severity:number,hardContact:boolean){
  // Gameplay tuning. A grazing panel tears locally. A head-on fuselage
  // collision is decisive, but a slow overtake can leave both flying.
  const own=solid(part),both=own&&hardContact
  const cap=both?100:own?52:hardContact?68:34
  const scale=both?175:own?290:hardContact?235:380
  const points=Math.min(a.life,Math.round(2+(cap-2)*Math.min(1,severity/scale)**1.14))
  applyWear(a,{[part]:points})
  if(!a.realistic)a.wing=Math.min(1,a.port+a.starboard)
  a.hitAge=0;a.impact=points>=30?2:1
  const ratio=Math.max(Math.min(1,MIN_SPEED/Math.max(a.speed,1)),1-Math.min(.17,.018+points*.002))
  changeSpeed(a,a.speed*ratio)
  return points
}
function shift(a:Plane,v:V,f:number){a.x+=v.x*f;a.y+=v.y*f;a.z+=v.z*f}

export function separate(a:Plane,b:Plane,prior:Pair,tick:number){
  if(a.crashed||b.crashed||!a.life||!b.life)return
  // Identical mirror passes can have several simultaneous contact pairs.
  // Evaluate them in spatial order, independent of which seat is blue.
  const [p,q]=prior
  const start=p.p.clone().sub(q.p)
  if(signOf(start)<0){
    const contact=resolve(b,a,q,p,start.negate(),tick)
    const hit=contact?.event
    if(hit)contact.event={...hit,parts:[hit.parts[1],hit.parts[0]],loss:[hit.loss[1],hit.loss[0]]}
    return contact
  }
  return resolve(a,b,p,q,start,tick)
}
// Place the small visual spark near the common surface at entry, before
// separation. This approximation never feeds back into the contact test.
function sparkPoint(l:Piece,r:Piece,a:V,b:V){
  const point=l.center.clone().add(a).lerp(r.center.clone().add(b),.5)
  for(let i=0;i<5;i++)for(const part of [l,r]){
    const center=part===l?a:b
    for(const axis of part.normals){
      let min=Infinity,max=-Infinity
      for(const p of part.points){
        const d=p.dot(axis)
        min=Math.min(min,d);max=Math.max(max,d)
      }
      const depth=point.dot(axis)-center.dot(axis)
      point.addScaledVector(axis,Math.max(min,Math.min(depth,max))-depth)
    }
  }
  return {x:point.x,y:point.y,z:point.z}
}
function resolve(a:Plane,b:Plane,p:Pose,q:Pose,start:V,tick:number){
  const da=position(a).sub(p.p),db=position(b).sub(q.p)
  const path=da.clone().sub(db)
  if(start.length()>27+path.length())return
  // Use the mid-step attitude and both recorded positions, including the
  // realistic flight model's velocity change during the step.
  const left=rotated(a.jet,p.q.clone().slerp(orientation(a),.5))
  const right=rotated(b.jet,q.q.clone().slerp(orientation(b),.5))
  let first:Hit|undefined
  let hitLeft=left[0],hitRight=right[0]
  let reciprocal=false
  for(const l of left)for(const r of right){
    const hit=sweep(l,r,start,path)
    if(!hit)continue
    if(!first||hit.t<first.t-1e-7){first=hit;hitLeft=l;hitRight=r;reciprocal=false;continue}
    if(Math.abs(hit.t-first.t)<1e-7&&solid(first.left)!==solid(first.right)&&
        solid(first.left)===solid(hit.right)&&solid(first.right)===solid(hit.left)){
      // Two wing-to-body touches at once: both wings take the hit.
      if(!solid(hit.left))first.left=hit.left
      if(!solid(hit.right))first.right=hit.right
      reciprocal=true
    }
  }
  if(!first)return
  const fresh=Math.min(a.touchAge,b.touchAge)>.75
  a.touchAge=b.touchAge=0
  const {t,normal,depth,closing}=first
  const speed=path.length()/STEP
  const severity=.38*speed+.62*(t?closing:Math.abs(normal.dot(path))/STEP)
  const event:Collision|undefined=fresh?{tick,
    ...sparkPoint(hitLeft,hitRight,p.p.clone().addScaledVector(da,t),q.p.clone().addScaledVector(db,t)),
    parts:[first.left,first.right],loss:[
    wear(a,first.left,severity,reciprocal||solid(first.right)),
    wear(b,first.right,severity,reciprocal||solid(first.left))]}:undefined
  const rear=fresh&&solid(first.left)&&solid(first.right)&&da.dot(db)>.93*da.length()*db.length()
  if(rear&&a.life&&b.life){
    // Transfer speed in a same-direction bump. Otherwise the rear pilot
    // can push the slower plane around forever with both noses glued.
    const behind=start.dot(da)<0?a:b,front=behind===a?b:a
    if(behind.speed>front.speed){
      const mean=(behind.speed+front.speed)*.5
      const rebound=Math.min(6,(behind.speed-front.speed)*.35)
      changeSpeed(behind,mean-rebound);changeSpeed(front,mean+rebound)
    }
  }
  if(!a.life||!b.life||rear){
    // Stop the last recorded pose at contact instead of showing penetration.
    shift(a,da,t-1);shift(b,db,t-1)
  }else if(depth>0){
    const move=Math.min(1.4,(depth+.04)*.5)
    shift(a,normal,move);shift(b,normal,-move)
  }
  return {event}
}
