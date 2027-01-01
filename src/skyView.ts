import {Vector3 as V,Quaternion,type PerspectiveCamera} from 'three'
import {ahead,clamp,orientation,position,type Plane} from './core.ts'
import {clearBoom} from './chase.ts'
import {label,stroke,amber,skyBlue,type Context,type Layout} from './hudCanvas.ts'
import {sightScale,steering} from './flightInstruments.ts'
import {orbital,continuousAim} from './skyDirection.ts'
import {motion13} from './skyEdition.ts'
import type {SkyCursor} from './steering.ts'

// Camera mount only, never used by the physics step. Translate around the
// selected jet in chase view; in the seat, rotate the head at the eye point.
// The centre stays fixed during fine aiming. Outside that region the lens
// follows progressively, leaving some separation between ring and nose.
export function followSky(cam:PerspectiveCamera,a:Plane,cursor:SkyCursor|null|undefined,first:boolean){
  if(!orbital(cursor,a))return
  const cap=Math.atan(.405*Math.min(cam.aspect,1)*Math.tan(cam.fov*Math.PI/360))
  let swing:Quaternion
  if(cursor.continuous){
    swing=cursor.viewFrame(a,cursor.direction,cap).multiply(orientation(a,a.horizon).invert())
  }else{
    const nose=ahead(a),d=cursor.direction,axis=nose.clone().cross(d)
    const arc=Math.atan2(axis.length(),nose.dot(d))
    const rim=.55*cap
    swing=cursor.sightRotation(nose,d)
    if(arc<=rim&&Math.abs(swing.w)>1-1e-11)return
    // R12.1 applies this residual in the original camera frame.
    const edge=Math.PI-arc
    const residual=arc<=rim?arc:(rim+(cap-rim)*Math.tanh((arc-rim)/(cap-rim)))*Math.sin(Math.min(Math.PI/2,edge*.76))
    if(axis.lengthSq()>1e-15)swing.multiply(new Quaternion().setFromAxisAngle(axis.normalize(),-residual))
  }
  if(Math.abs(swing.w)>1-1e-11)return
  if(!first){
    const pivot=position(a)
    cam.position.sub(pivot).applyQuaternion(swing).add(pivot)
    clearBoom(cam,a,3.4)
  }
  const original=cam.quaternion.clone()
  cam.quaternion.premultiply(swing)
  // Counter-rotate the cockpit as the player's head turns.
  return cam.quaternion.clone().invert().multiply(original)
}

export type SkyMark={x:number,y:number,back:false,arc:number,dir:number,auto:boolean}
export function skyMark(cam:PerspectiveCamera,a:Plane,cursor:SkyCursor|null|undefined,w:number,h:number):SkyMark|undefined{
  if(!orbital(cursor,a))return
  const d=cursor.direction,nose=ahead(a)
  // Project a direction at infinity. A camera retraction against a cliff
  // or a free-flight respawn can move the eye without moving this target.
  const inv=cam.quaternion.clone().invert()
  const point=d.clone().applyQuaternion(inv)
  if(point.z>=0)return
  point.applyMatrix4(cam.projectionMatrix)
  const from=nose.clone().addScaledVector(d,-nose.dot(d)).applyQuaternion(inv)
  return {x:clamp((1+point.x)*w/2,19,w-19),y:clamp((1-point.y)*h/2,20,h-24),back:false,
    arc:Math.acos(clamp(nose.dot(d))),dir:Math.atan2(-from.y,from.x),auto:cursor.automatic}
}

// The white ring always means the requested direction. The nose mark and
// gunsight stay with the physical aircraft, even when it is out of frame.
export function drawSky(c:Context,m:SkyMark,nose:{x:number,y:number,back:boolean},layout:Layout){
  const {x,y,arc,dir}=m,{w,h}=layout,u=sightScale(layout)
  const r=Math.hypot(nose.x-x,nose.y-y)
  const visible=!nose.back&&nose.x>12&&nose.x<w-12&&nose.y>12&&nose.y<h-12
  c.save()
  if(visible&&r>45*u){
    const dx=(nose.x-x)/r,dy=(nose.y-y)/r
    c.setLineDash([3,6]);c.beginPath();c.moveTo(x+dx*17*u,y+dy*17*u)
    c.lineTo(nose.x-dx*24*u,nose.y-dy*24*u)
    stroke(c,'#eaf5ff9c',1,1);c.setLineDash([])
  }
  if(m.auto)c.globalAlpha=.54
  steering(c,x,y,layout)
  if(arc>.42||m.auto||!visible){
    const aft=arc>Math.PI/2,ink=aft?amber:skyBlue
    const size=Math.max(11,12*u)
    c.save();c.translate(x,y);c.rotate(dir);c.scale(u,u)
    c.beginPath();c.moveTo(18,-4.5);c.lineTo(25,0);c.lineTo(18,4.5)
    stroke(c,ink,1.8,1.8);c.restore()
    if(motion13&&!m.auto){c.restore();return}
    const words=m.auto?'返航中':(aft?'后半球  ':continuousAim?'':'机头  ')+Math.round(arc*180/Math.PI)+'°'
    const dy=y>h*.59?-1:1
    const textY=clamp(y+dy*36*u,24,h-24)
    c.font='600 '+size+'px "Microsoft YaHei UI", sans-serif'
    const half=c.measureText(words).width/2+8
    const textX=clamp(x,half+5,w-half-5)
    c.fillStyle='#061222bd';c.beginPath();c.roundRect(textX-half,textY-size*.8,2*half,1.65*size,4);c.fill()
    label(c,words,textX,textY,size,ink)
  }
  c.restore()
}
