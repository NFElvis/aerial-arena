import {bridgeStayOpacity,bridgeTraffic} from './landscapeMotion.ts'
import type {Weather} from './weather.ts'
import {waterBeacon} from './realismWater.ts'
import * as T from 'three'
import {beacon,crossing} from './terrain.ts'
import {haloMap} from './jet.ts'

type Point=[number,number,number]
const V=T.Vector3
const axis=new V(0,1,0)
const oxide=0xb43722,red=0xe04927,dark=0x772b25,stone=0xb4aca0,slate=0x35414b
// Sweep the two main cables and repeat steel sections with instancing. Even
// at deck height all of the latticework uses one draw call for the span.
export function landmarks(scene:T.Object3D,weather:Weather){
  const metal=new T.MeshPhongMaterial({shininess:17,specular:0x262327})
  const map=haloMap()
  const part=new T.Object3D()
  const units:{m:T.Matrix4,color:number}[]=[]
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,c:number)=>{
    part.position.set(x,y,z);part.scale.set(w,h,d);part.rotation.set(0,0,0)
    part.updateMatrix();units.push({m:part.matrix.clone(),color:c})
  }
  const beam=(from:Point,to:Point,w:number,d:number,c:number)=>{
    const a=new V(...from),b=new V(...to)
    part.position.lerpVectors(a,b,.5)
    part.scale.set(w,b.distanceTo(a)+.16,d)
    part.quaternion.setFromUnitVectors(axis,b.sub(a).normalize())
    part.updateMatrix();units.push({m:part.matrix.clone(),color:c})
  }
  const store=(root:T.Group)=>{
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),metal,units.length)
    units.forEach(({m,color},i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(color))})
    root.add(mesh);scene.add(root);units.length=0
  }
  const lamps:T.Sprite[]=[]
  function light(root:T.Group,p:Point,size:number,color:number){
    const sprite=new T.Sprite(new T.SpriteMaterial({map,color,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false}))
    sprite.position.set(...p);sprite.scale.setScalar(size);root.add(sprite);lamps.push(sprite)
    return sprite
  }
  const {deck:y,z,left,right,top,towers}=crossing
  const span=new T.Group()
  const suspenders:number[]=[]
  span.position.z=z
  const length=right-left,center=(left+right)/2
  box(center,y-1.2,0,length,2.4,32,slate)
  box(center,y+.34,0,length,.87,.9,stone)
  for(const s of [-1,1]){
    box(center,y-.65,15.78*s,length,3.4,.78,oxide)
    box(center,y-8.7,14*s,length,1.2,1.7,dark)
    box(center,y+1.45,15.8*s,length,.26,.38,stone)
    box(center,y+.06,14.15*s,length,.12,.28,0xf7f1da)
    for(let x=left;x<right-10;x+=12){
      box(x,y+.065,7.3*s,6,.14,.22,0xfff4dc)
      box(x,y+.94,15.8*s,.24,1.12,.24,slate)
    }
    for(let x=left;x<right-14;x+=15){
      beam([x,y-2,s*14],[x+7.5,y-9,s*14],.83,.9,oxide)
      beam([x+7.5,y-9,s*14],[x+15,y-2,s*14],.83,.9,oxide)
      if(s===1)box(x+7.5,y-8,0,1.3,1,28,oxide)
    }
    const sections=[[-1360,towers[0],y+8,top-8,54],[towers[0],towers[1],top-8,top-8,147],[towers[1],1090,top-8,y+8,49]]
    for(const [a,b,lo,hi,sag] of sections){
      let prev:Point=[a,lo,s*17]
      const count=Math.ceil((b-a)/24)
      for(let i=1;i<=count;i++){
        const f=i/count,x=a+f*(b-a),h=lo+(hi-lo)*f-4*sag*f*(1-f)
        const end:Point=[x,h,17*s]
        beam(prev,end,2.8,2.85,red)
        if(i!==count&&h>y+2){
          beam([x,y-2,15.85*s],end,.91,.91,oxide)
          suspenders.push(x,y-2,15.85*s,...end)
          box(x,h,17*s,1.8,3.7,3.7,dark)
        }
        prev=end
      }
    }
  }
  for(const x of [-996,887,...towers]){
    const tall=towers.includes(x)
    box(x,7,0,tall?41:28,22,tall?64:42,0x777575)
    box(x,17,0,tall?44:30,4,tall?67:45,stone)
    if(!tall){
      for(const s of [-1,1])box(x,61,11*s,12,86,9,stone)
      box(x,y-13,0,20,8,37,stone)
      continue
    }
    for(const s of [-1,1]){
      box(x,57,19*s,16,78,12,oxide)
      box(x,193,19*s,14,202,10,red)
      box(x,top-4,19*s,17,9,13,oxide)
      box(x,top+1,19*s,12,1.4,11,stone)
      for(const j of [-1,1])box(x+6.4*j,156,24*s,1.6,266,.78,oxide)
      for(let h=37;h<288;h+=32)box(x,h,19*s,14.5,1.5,11,oxide)
      light(span,[x,top+3,19*s],19,0xff3517)
    }
    for(const h of [29,64,98,177,228,278]){
      box(x,h,0,13,8,42,oxide)
      box(x,h+4,0,14,1.2,40,red)
      if(h!==98&&h!==278)for(const s of [-1,1]){
        beam([x,h+4,0],[x,h+22,s*17],4.4,4.4,oxide)
      }
    }
  }
  store(span)
  // At low resolution the narrow rods otherwise strobe into disconnected
  // dashes as the camera banks. A single translucent hairline batch fills
  // the coverage gaps; the near view retains the shaded steel geometry.
  const lines=new T.BufferGeometry()
  lines.setAttribute('position',new T.Float32BufferAttribute(suspenders,3))
  const stays=new T.LineSegments(lines,new T.LineBasicMaterial({
    color:dark,transparent:true,depthWrite:false,opacity:.58
  }))
  // Draw after cloud reconstruction, which otherwise cannot distinguish
  // the sky behind a sub-pixel strand from the sky in front of the bridge.
  stays.layers.set(1)
  span.add(stays)
  const traffic=bridgeTraffic(span,metal)
  const tower=new T.Group()
  tower.position.set(beacon.x,beacon.y,beacon.z)
  const ring=(lo:number,h:number,base:number,tip:number,color:number)=>{
    const g=new T.CylinderGeometry(tip,base,h,24)
    const p=new T.Mesh(g,waterBeacon(color,lo+h*.5))
    p.position.y=lo+h*.5;tower.add(p)
  }
  ring(-14,16,14,12,stone)
  ring(2,3,10,10,slate)
  for(let i=0;i<5;i++)ring(5+7*i,7,8-i*.68,8-(i+1)*.68,i%2?red:0xfff3db)
  ring(40,2,4.6,7,slate);ring(42,1,7,7,0xfff3db)
  ring(43,6,4.9,4.9,0x3d616c);ring(49,4,6,.5,oxide)
  box(0,54,0,.45,4,.45,slate)
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8,b=(i+1)*Math.PI/8
    const x=Math.cos(a),z=Math.sin(a)
    box(x*6.7,44,z*6.7,.18,2,.18,slate)
    beam([x*6.7,45,z*6.7],[Math.cos(b)*6.7,45,Math.sin(b)*6.7],.2,.2,slate)
    if(i%2===0)box(x*4.9,46,z*4.9,.37,6,.37,slate)
  }
  for(let i=0;i<4;i++)box(7.7-i*.72,9+8*i,0,.43,2.5,1.34,slate)
  const beamLight=light(tower,[4.9,46,2],34,0xffe4a1)
  store(tower)
  return (t:number,cam:T.Camera)=>{
    const p=cam.position
    const above=cam instanceof T.OrthographicCamera
    span.visible=above||Math.abs(p.z-z)<10400
    stays.material.opacity=above?0:bridgeStayOpacity(p,weather)
    stays.visible=stays.material.opacity>.003
    traffic(t,cam)
    tower.visible=above||p.distanceToSquared(tower.position)<35000000
    for(const lamp of lamps)lamp.material.opacity=.4+Math.pow(Math.max(0,Math.cos(t*4.7)),9)*.59
    const phi=1.7*t-2.4
    beamLight.position.set(5.5*Math.cos(phi),46,5.5*Math.sin(phi))
    const gain=Math.max(0,Math.cos(phi-Math.atan2(p.z-beacon.z,p.x-beacon.x)))**12
    beamLight.material.opacity=.53+gain*.46
    beamLight.scale.setScalar(16+gain*44)
    return stays.visible
  }
}
