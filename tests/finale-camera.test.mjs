import test from 'node:test'
import assert from 'node:assert/strict'
import {MeshBasicMaterial,PerspectiveCamera,Scene,Vector3 as V} from 'three'
import {create,position,orientation} from '../src/core.ts'
import {pairView} from '../src/chase.ts'
import {endingPlan,endingShot} from '../src/duelEnd.ts'
import {framing,lensLift,placeClose} from '../src/finaleCamera.ts'
import {Wreckage,splitAt} from '../src/wreckage.ts'
import {Jet,haloMap} from '../src/jet.ts'
import {jetIds} from '../src/fleet.ts'
import {Effects} from '../src/effects.ts'
import {buildings} from '../src/regions.ts'
import {ground,obstacle} from '../src/terrain.ts'
import {arenas} from '../src/catalog.ts'

function project(camera,plane){
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return position(plane).project(camera)
}

test('双机镜头用长焦放大远机，保留真实间距和前景尺度',()=>{
  const [a,b]=create().p,camera=new PerspectiveCamera(45,16/9,.3,28000)
  Object.assign(a,{x:0,y:2200,z:0})
  Object.assign(b,{x:0,y:2200,z:-2000})
  pairView(camera,a,b,1)
  const ay=project(camera,a),by=project(camera,b)
  const size=p=>position(p).add(new V(0,1,0)).project(camera).y-project(camera,p).y
  assert.ok(camera.fov<18)
  assert.ok(size(b)>2.5/(2000*Math.tan(23*Math.PI/180)))
  assert.ok(size(a)>.04&&size(a)<.085)
  assert.ok(ay.distanceTo(by)>.39)
})

test('终场镜头检查镜臂中间的遮挡，极端翻滚和倒飞保留机翼轮廓',()=>{
  const s=create(false,0,{map:'city'}),[a,b]=s.p
  const tower=buildings().find(b=>b.h>120)
  Object.assign(a,{x:tower.x-60,y:tower.h-32,z:tower.z})
  const eye=position(a).add(new V(120,0,0))
  assert.ok(lensLift(a,eye)>=64)
  const camera=new PerspectiveCamera(45,16/9,.3,18000)
  a.y=1500
  for(const bank of [-Math.PI/2,Math.PI/2,Math.PI,0]){
    a.bank=bank
    const cut={...framing(s,0),pan:0,after:0}
    placeClose(camera,a,b,1,cut)
    const facing=camera.position.clone().sub(position(a)).normalize()
    const up=new V(0,1,0).applyQuaternion(orientation(a))
    assert.ok(Math.abs(up.dot(facing))>.42)
    assert.ok(Math.abs(project(camera,a).y)<.2)
  }
  // Low passes on each height field. Check the sweep as well as the
  // final frame, including a possible building behind the camera arm.
  const sample=x=>Math.sin(x*545)*.5+.5
  for(const map of Object.keys(arenas)){
    const scene=create(false,0,{map}),[plane,other]=scene.p
    for(let i=0;i<350;i++){
      const x=sample(i+2)*7500-3750,z=sample(i+801)*7500-3750
      const g=ground(x,z,map),y=g+3+55*sample(i+43)
      if(g<10&&map!=='city'||obstacle(x,y,z,map))continue
      Object.assign(plane,{x,y,z,pitch:1.41*(sample(i+16)-.5),bank:sample(i+412)*Math.PI*2,yaw:sample(i+35)*Math.PI*2})
      const cut=framing(scene,0)
      for(const after of [-.3,0,.8,1.83]){
        placeClose(camera,plane,other,1,{...cut,pan:after,after})
        const eye=camera.position
        assert.ok(!obstacle(eye.x,eye.y,eye.z,map),map+' '+i)
        assert.ok(lensLift(plane,eye)<5,map+' '+i)
        assert.ok(eye.distanceTo(position(plane))<155,map+' '+i)
      }
    }
  }
})

test('空中相撞的终场在接触前后围绕两机共同取景',()=>{
  const s=create(),[a,b]=s.p
  s.reason='空中相撞';s.winner=2
  Object.assign(a,{x:-5,y:2200,z:0,vx:185,life:0})
  Object.assign(b,{x:5,y:2200,z:0,vx:-185,life:0})
  const plan=endingPlan(s,0,null),shot=endingShot(plan,[s],0)
  assert.equal(shot.close.pair,true)
  assert.match(plan.detail,/空中相撞/)
  for(const aspect of [16/9,.54])for(const distance of [5,48,160]){
    a.x=-distance;b.x=distance
    const camera=new PerspectiveCamera(45,aspect,.3,20000)
    placeClose(camera,a,b,Math.max(1,1.34/aspect),shot.close)
    for(const plane of s.p){
      const {x,y,z}=project(camera,plane)
      assert.ok(Math.abs(x)<.8&&Math.abs(y)<.8&&z<1&&z>-1)
    }
  }
})

test('五种机体均从原网格拆分，第一帧无位移，反复拖动还原相同残片姿态',()=>{
  // Stub only the canvas paint operations, retaining the actual 3D meshes.
  const noop=()=>{},gradient=()=>({addColorStop:noop})
  globalThis.Path2D=class{moveTo(){}lineTo(){}}
  globalThis.document={createElement(){
    const canvas={},ctx=new Proxy({canvas,createLinearGradient:gradient,createRadialGradient:gradient},
      {get:(obj,k)=>obj[k]??noop})
    canvas.getContext=()=>ctx
    return canvas
  }}
  const glow=haloMap()
  for(const id of jetIds){
    const a=create().p[0],jet=new Jet(0,glow,id)
    Object.assign(a,{jet:id,bank:.81,pitch:.4,life:0,vz:-170})
    jet.update(a,1)
    const original=jet.skinPanels.filter(o=>!(o.mesh.material instanceof MeshBasicMaterial))
    const indices=original.map(o=>o.full.index.array.slice())
    const wreck=new Wreckage(jet)
    const sample=t=>{
      wreck.pose(a,t);wreck.updateMatrixWorld()
      return wreck.parts.map(p=>p.matrixWorld.toArray())
    }
    sample(splitAt)
    const panels=wreck.parts.flatMap(p=>p.children)
    assert.equal(panels.reduce((n,o)=>n+o.geometry.index.count,0),indices.reduce((n,i)=>n+i.length,0))
    assert.ok(wreck.parts.every(p=>p.children.length))
    for(const panel of panels){
      const g=panel.geometry,v=new V().fromBufferAttribute(g.attributes.position,g.index.getX(0))
      const expected=v.clone().applyQuaternion(orientation(a)).add(position(a))
      assert.ok(v.applyMatrix4(panel.matrixWorld).distanceTo(expected)<1e-7)
    }
    const later=sample(.86)
    assert.notDeepEqual(later,sample(.35))
    assert.deepEqual(later,sample(.86))
    sample(0)
    assert.equal(wreck.visible,false)
    for(const [i,o] of original.entries())assert.deepEqual(o.full.index.array,indices[i])
  }
})

test('双机余波中的火星与烟迹可以回拨，不污染原始记录和下次正常绘制',()=>{
  const s=create(),fx=new Effects(new Scene()),cam=new PerspectiveCamera()
  for(const p of s.p)p.life=0
  const saved=structuredClone(s)
  function sample(t){
    fx.draw(s,[s],cam,720,t)
    return [fx.embers.instanceMatrix.array.slice(0,fx.embers.count*16),
      fx.fog.xyz.slice(0,fx.fog.geom.drawRange.count*3)]
  }
  const shot=sample(.33)
  assert.equal(fx.embers.count,176)
  assert.ok(shot[0].every(Number.isFinite)&&shot[1].every(Number.isFinite))
  sample(.92)
  assert.deepEqual(sample(.33),shot)
  sample(0)
  assert.equal(fx.embers.visible,false)
  assert.equal(fx.embers.count,0)
  assert.deepEqual(s,saved)
})
