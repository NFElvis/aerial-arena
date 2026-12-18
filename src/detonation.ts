import {Vector3 as V} from 'three'
import {type Plane,orientation,position} from './core.ts'
import type {Contact} from './projectiles.ts'
import type {EndInk} from './endInk.ts'
import {contactPoint} from './contactArt.ts'

type Canvas=Pick<EndInk,'camera'|'px'|'height'|'smoke'|'light'>
const unit=(v:number)=>Math.min(1,Math.max(0,v))
const random=(n:number)=>{const a=Math.sin(n*132.937+.097)*3571.1;return a-Math.floor(a)}

// Additional direct-hit layer. The impact point is shared with the last
// visible nose. Hot gas detaches and decelerates while the aircraft flies on.
// All wisps and fragments are sampled by event id and age, never wall time.
export function detonation(hit:Contact,a:Plane,age:number,art:Canvas,quiet:boolean,terminal=false){
  if(!hit.part||hit.splash||hit.kind!=='chaser'||!(age>=0&&age<.56))return
  const start=contactPoint(hit,a),q=orientation(a)
  const ray=new V(hit.x-hit.fromX,hit.y-hit.fromY,hit.z-hit.fromZ).normalize()
  const out=start.clone().sub(position(a)).normalize()
  if(out.lengthSq()<.1)out.copy(ray).negate()
  const axis=new V(0,1,0).applyQuaternion(q)
  if(Math.abs(axis.dot(out))>.94)axis.set(1,0,0).applyQuaternion(q)
  const right=axis.cross(out).normalize(),up=new V().crossVectors(out,right)
  const v=new V(a.vx,a.vy,a.vz),pixel=Math.max(.001,start.distanceTo(art.camera.position)/art.px)
  const energy=hit.card==='comet'?1.25:hit.card==='twin'||hit.card==='swift'?.84:1
  const scale=energy*(terminal?1:.92)*Math.min(2.5,1+pixel*1.85)
  const cap=pixel*art.height*(quiet?.15:.38)
  const origin=start.addScaledVector(v,terminal?0:(1-Math.exp(-age*14))/14)
  const s=age,heat=1-unit((s-.038)/.256),grow=1-Math.exp(-18*s)
  const point=new V(),dir=new V(),tip=new V()
  const angle=(v:V)=>{
    const p=point.clone().project(art.camera),e=tip.copy(point).add(v).project(art.camera)
    const m=art.camera.projectionMatrix.elements
    return Math.atan2(p.y-e.y,(e.x-p.x)*m[5]/m[0])
  }
  // An irregular, expanding collar of smoke around a brief hot centre.
  // Do not let a single near-camera sprite cover the whole silhouette.
  if(!quiet&&s<.145){
    const flash=(1-s/.145)**2
    art.light(origin,Math.min(cap,scale*(7+10*grow)),1,.47,.11,.57*flash,8,0)
    art.light(origin,Math.min(cap*.54,scale*(2.6+5*grow)),1,.93,.64,1.2*flash,8,0)
    // Gas reaches back over the shattered seeker. A single flat flash
    // at skin depth leaves an opaque nose-shaped hole in a head-on shot.
    if(s<.10){
      point.copy(origin).addScaledVector(ray,-scale*(1.28+grow*.34))
      art.light(point,Math.min(cap*.38,scale*(2.65+grow*3)),1,.82,.58,1.52*(1-s/.10),8,0)
    }
  }
  for(let i=0;i<16;i++){
    const k=hit.id*427+i*37,r=random(k),phase=2.39996*i+r*.57
    const u=(s-.039*random(k+1))/(.32+.2*r)
    if(u<0||u>=1)continue
    dir.copy(right).multiplyScalar(Math.cos(phase)).addScaledVector(up,Math.sin(phase))
      .addScaledVector(out,random(k+2)*1.68-.5).addScaledVector(ray,.4).normalize()
    const radial=scale*(.28+(.95+random(k+3)*3.4)*(1-Math.exp(-u*4.7)))
    point.copy(origin).addScaledVector(dir,radial)
    point.y+=s*s*(6+10*r)
    const theta=angle(dir),width=Math.min(cap*.72,scale*(1.55+3*r+4.4*u))
    const soot=unit(u*6)*(1-u)**1.3
    const grey=.083+r*.105
    art.smoke(point,width*1.28,grey,grey*.83,grey*.79,soot*.86,5.02+.88*r,theta)
    if(heat>0&&i%3!==1){
      const flame=unit(u*20+.18)*heat*(quiet?.35:.87)
      art.smoke(point,width,1,.21+.34*r,.051,flame,3.04+.39*r,theta)
      if(!quiet)art.light(point,width*.95,1,.27+.27*r,.048,flame*.31,8,theta)
    }
  }
  if(quiet||s>=.385)return
  // Needle-like pieces of incandescent skin. Their axes are projected
  // from the expanding 3D debris fan, not arranged on a flat ring.
  for(let j=0;j<37;j++){
    const k=hit.id*19+j*59,r=random(k),phase=j*2.39996+.52*r
    const t=s/(.142+.235*random(k+1))
    if(t>=1)continue
    dir.copy(up).multiplyScalar(Math.sin(phase)).addScaledVector(right,Math.cos(phase))
      .addScaledVector(out,.9-r*1.36).addScaledVector(ray,.4).normalize()
    const d=scale*(.18+(2.5+8.5*random(k+4))*(1-Math.exp(-2.85*t)))
    point.copy(origin).addScaledVector(dir,d);point.y-=s*s*15
    const width=Math.min(cap*.43,scale*(.45+2.4*r)*(1-t*.67))
    art.light(point,width,1,.42+.48*r,.13+.37*r,Math.min(1,(1-t)*1.5),7.25,angle(dir))
  }
}
