import {Vector3 as V,type PerspectiveCamera} from 'three'
import {ahead,clamp,position,type Match,type Plane} from './core.ts'
import type {Shot} from './broadcast.ts'
import {lensLift} from './finaleCamera.ts'
import {fleet} from './fleet.ts'

const Y=new V(0,1,0)
const lateral=(axis:V,a:Plane)=>{
  const v=axis.clone().cross(Y)
  return v.lengthSq()>.001?v.normalize():v.set(Math.cos(a.yaw),0,-Math.sin(a.yaw))
}
function aim(cam:PerspectiveCamera,a:Plane,point:V,size:number){
  cam.position.y+=lensLift(a,cam.position)
  cam.up.copy(Y)
  cam.fov=Math.atan2(size,Math.max(1,point.distanceTo(cam.position)))*360/Math.PI
  cam.lookAt(point)
}

// A stable, subject-relative long lens. The rig travels along the recorded
// flight path, using a fixed world bearing across the middle of the pass.
export function airCamera(cam:PerspectiveCamera,s:Match,frames:Match[],cut:Shot,narrow:number,tick:number){
  const a=s.p[cut.focus],p=position(a),forward=ahead(a)
  const k=cut.progress??clamp((tick-cut.start)/Math.max(1,cut.stop-cut.start),0,1)
  const sign=cut.flip?-1:1
  const scale=fleet[a.jet].distance*narrow
  if(cut.lens==='reveal'){
    const side=lateral(forward,a)
    cam.position.copy(p).addScaledVector(forward,(31-47*k)*scale)
      .addScaledVector(side,sign*(26-6*k)*scale).addScaledVector(Y,(4+9*k)*scale)
    aim(cam,a,p.addScaledVector(forward,1.1),13.8*scale)
  }else if(cut.lens==='flyby'){
    const anchor=frames[Math.floor((cut.start+cut.stop-1)/2)]?.p[cut.focus]??a
    const axis=ahead(anchor)
    cam.position.copy(p).addScaledVector(lateral(axis,anchor),sign*112*scale)
      .addScaledVector(axis,(160-318*k)*scale).addScaledVector(Y,(-18+43*k)*scale)
    aim(cam,a,p.addScaledVector(forward,2.6),scale*(17-4*Math.sin(k*Math.PI)))
  }else if(cut.lens==='incoming'){
    // Use the same physical missile even during overlapping salvos. Lock
    // the incoming bearing before closest approach so a miss cannot whip
    // the camera back through 180 degrees.
    const frame=frames[Math.min(s.tick,Math.max(cut.start,cut.stop-30))]??s
    const missile=frame.projectiles.find(m=>m.id===cut.missile)
    if(!missile)return false
    const axis=new V(missile.x,missile.y,missile.z).sub(position(frame.p[cut.focus])).normalize()
    cam.position.copy(p).addScaledVector(axis,-42*scale)
      .addScaledVector(lateral(axis,a),14*sign*scale).addScaledVector(Y,6*scale)
    cam.position.y+=lensLift(a,cam.position)
    const near=p.sub(cam.position).normalize()
    const prop=s.projectiles.find(m=>m.id===cut.missile)
    const far=prop?new V(prop.x,prop.y,prop.z).sub(cam.position).normalize():axis
    const target=far.dot(axis)>.55?far:axis
    const half=near.angleTo(target)*.49+Math.atan(12*scale/cam.position.distanceTo(position(a)))
    cam.fov=Math.min(90,Math.max(36,half*360/Math.PI))
    cam.up.copy(Y);cam.lookAt(near.lerp(target,.41).add(cam.position))
  }else if(cut.lens==='replay'){
    const side=lateral(forward,a)
    cam.position.copy(p).addScaledVector(side,sign*(44-17*k)*scale)
      .addScaledVector(forward,(26-39*k)*scale).addScaledVector(Y,(7+4*k)*scale)
    aim(cam,a,p.addScaledVector(forward,1.6),scale*(16-4*k))
  }else if(cut.lens==='winner'){
    const side=lateral(forward,a)
    const portrait=cam.aspect<1.12
    const axis=cam.position.copy(p).addScaledVector(forward,(28-36*k)*scale)
      .addScaledVector(side,-(36+10*k)*scale).addScaledVector(Y,(10+4*k)*scale)
    axis.y+=lensLift(a,axis)
    const direction=p.sub(axis),distance=direction.length()
    cam.up.copy(Y)
    const height=(portrait?22:Math.max(18.8,32/cam.aspect))*scale
    cam.fov=Math.atan2(height,distance)*360/Math.PI
    const right=lateral(direction,a),up=right.clone().cross(direction).normalize()
    // Reserve the left side for the decision, or the top for the aircraft
    // in portrait. The hero still comes from a real recorded 3D pose.
    if(portrait)direction.addScaledVector(up,-11.6*scale)
    else direction.addScaledVector(right,-Math.min(.46*cam.aspect*height,22*scale)).addScaledVector(up,-.065*height)
    cam.lookAt(axis.clone().add(direction))
  }else return false
  return true
}
