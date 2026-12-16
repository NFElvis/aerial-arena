import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Triangle,Mesh,Raycaster,Vector3,Euler,Matrix3,Matrix4} from 'three'
import {display,auxiliary,instruments,stickPivot,visibleMonitor,canopyRail,panelMount,
  pedalMount,pedalFace,pedalMotion} from '../src/cabinDimensions.ts'
import {canopyInteriorGeometry} from '../src/realismGlass.ts'
import {cockpitAssembly} from '../tools/cabinMesh.mjs'
import {create} from '../src/core.ts'
import {flyTour} from '../src/tour.ts'
import {jetIds} from '../src/fleet.ts'
import {stickAssembly} from '../tools/cabinStick.mjs'
import {pedalAssembly} from '../tools/cabinPedals.mjs'
import {trimAssembly} from '../tools/cabinTrim.mjs'
import {fitStick,positionStick} from '../src/cockpit.ts'
import {gaugeValue} from '../src/cabinDial.ts'
import {cabinGeometry,pedalGeometry,stickGeometry,trimGeometry} from '../src/cabinMetal.ts'
import {panelGeometry} from '../src/cabinDisplays.ts'

const shell=new Mesh(cabinGeometry(cockpitAssembly().build()))
const glass=new Mesh(canopyInteriorGeometry(canopyRail))

test('座舱盖、表框和侧台不遮挡五块仪表的读数',()=>{
  const ray=new Raycaster()
  // Check the real packed geometry, including the two opposite extremes
  // of the inertial offset. Leave the outer gasket out of the read area.
  for(const d of [0,1,-1]){
    const eye=new Vector3(.013*d,.009*d,.024*d)
    for(const [name,p] of Object.entries(display)){
      const span=name==='horizon'?.62:.94
      for(const u of [-span,0,span])for(const v of [-span,0,span]){
        const delta=new Vector3(p.width*u/2,p.height*v/2,0).applyMatrix4(panelMount(p)).sub(eye)
        ray.far=delta.length()-.0001
        ray.set(eye,delta.normalize())
        const where=name+' '+[d,u,v]
        assert.equal(ray.intersectObject(glass).length,0,'玻璃遮挡 '+where)
        assert.equal(ray.intersectObject(shell).length,0,'外壳遮挡 '+where)
      }
    }
  }
})

test('所有按键字面均位于键帽前方一毫米以内',()=>{
  const {position,panel}=panelGeometry().attributes
  const ray=new Raycaster()
  let count=0
  for(let i=0;i<position.count;i++){
    if(panel.getZ(i)!==1)continue
    const center=new Vector3()
    for(let j=0;j<4;j++)center.add(new Vector3().fromBufferAttribute(position,i+j))
    center.multiplyScalar(.25)
    const distance=center.length()
    ray.ray.direction.copy(center).normalize()
    const hit=ray.intersectObject(shell)[0]
    assert.ok(hit&&hit.distance>distance&&hit.distance-distance<.001,'按键 '+count)
    count++
    i+=3
  }
  assert.equal(count,25)
})

const column=stickGeometry(stickAssembly().build())
const pivot=new Vector3(...stickPivot)
const poses=[[0,0],[1,0],[-1,0],[0,1],[0,-1],[-1,1],[-1,-1],[1,1],[1,-1]]

// Use the same packed mesh and joint bands as the vertex shader. Raycasts
// otherwise see the pedals at rest even at full deflection.
const pedals=pedalGeometry(pedalAssembly())
function pedalAt(m){
  const mesh=new Mesh(pedals.clone())
  const {position:p,joint}=mesh.geometry.attributes
  const {y,front,rear,length}=pedalMount
  const c=1-m.y/length
  for(let i=0;i<p.count;i++){
    const side=Math.sign(p.getX(i)),band=joint.getY(i)
    if(band===1){
      p.setXYZ(i,p.getX(i),p.getY(i)+m.y,p.getZ(i)+side*m.z)
    }else{
      const z=band<.5?front:rear,s=-side*m.x
      const dy=p.getY(i)-y,dz=p.getZ(i)-z
      p.setXYZ(i,p.getX(i),y+c*dy-s*dz,z+s*dy+c*dz)
    }
  }
  mesh.geometry.computeBoundingSphere()
  return mesh
}

test('悬挂脚蹬等量反向，前后吊臂等长，踩面不翻转且下方留空',()=>{
  const {length,travel}=pedalMount
  for(const u of [-1,-.5,0,.5,1]){
    const m=pedalMotion(u,new Vector3()),mesh=pedalAt(m)
    assert.ok(Math.abs(Math.hypot(length-m.y,m.z)-length)<1e-8)
    assert.ok(Math.abs(m.z+u*travel)<1e-8&&m.y>=0&&m.y<.013)
    for(const side of [-1,1]){
      const x=side*pedalFace.x
      const centre=new Vector3(x,pedalFace.y+m.y,pedalFace.z+side*m.z)
      const normal=new Vector3(0,-Math.sin(pedalFace.pitch),Math.cos(pedalFace.pitch))
      // The sole must encounter the pad first, across its width, including
      // near the toe. No support may cut through the space below its lip.
      for(const dx of [-.04,0,.04]){
        for(const dy of [-.025,.03]){
          const origin=centre.clone().add(new Vector3(dx,dy,0))
          origin.z=-.4
          const ray=new Raycaster(origin,new Vector3(0,0,-1))
          const hit=ray.intersectObjects([shell,mesh])[0]
          assert.ok(hit?.object===mesh,'踏面前方受阻 '+[side,u,dx,dy])
          const d=hit.point.clone().sub(centre).dot(normal)
          assert.ok(d>.003&&d<.019,'踏面偏转或穿透 '+[side,u,dx,dy,d])
        }
        const gap=new Raycaster(new Vector3(x+dx,-.798,-.4),new Vector3(0,0,-1),0,.39)
        assert.equal(gap.intersectObjects([shell,mesh]).length,0)
      }
    }
    for(const p of Object.values(display))readingVisible(mesh,p,'脚蹬遮挡仪表 '+u,[0,1,-1])
  }
})

test('五套内饰和固定外壳都给脚跟及鞋尖留出空间',()=>{
  const tri=new Triangle()
  const parts=[['shell',shell.geometry],...jetIds.map(jet=>[jet,trimGeometry(jet,trimAssembly(jet).build())])]
  for(const side of [-1,1]){
    const x=pedalFace.x*side
    const lane=new Box3(new Vector3(x-.06,-.82,-.79),new Vector3(x+.06,-.55,-.39))
    for(const [name,{index,attributes:{position:p}}] of parts){
      for(let i=0;i<index.count;i+=3){
        tri.a.fromBufferAttribute(p,index.getX(i))
        tri.b.fromBufferAttribute(p,index.getX(i+1))
        tri.c.fromBufferAttribute(p,index.getX(i+2))
        if(lane.intersectsTriangle(tri))assert.fail(name+' 侵入脚部空间 '+[side,i])
      }
    }
  }
})

test('五机脚蹬回放使用本机偏航状态，左右满行程之间会回中',()=>{
  for(const jet of jetIds)for(const physics of [undefined,'realistic']){
    const {frames}=flyTour('pedals',{blue:{jet},physics,map:'coast'})
    assert.equal(frames[0].p[0].jet,jet)
    for(const [tick,expected] of [[0,0],[115,-1],[198,0],[265,1],[480,0]])
      assert.ok(Math.abs(frames[tick].p[0].rudder-expected)<.002,[jet,physics,tick].join(' '))
  }
})

test('驾驶杆跟随本帧操作，回放跳帧、换机和回正没有残留',()=>{
  const a=create(true,5,{map:'coast',physics:'realistic'}).p[0]
  const pose=new Matrix3()
  const tip=(lift,rollInput)=>new Vector3(0,1,0).applyMatrix3(positionStick({...a,lift,rollInput},pose))
  const before=tip(.45,.76)
  assert.ok(tip(1,0).z>0&&tip(-1,0).z<0)
  assert.ok(tip(0,1).x>0&&tip(0,-1).x<0)
  for(const [x,y] of poses){
    const v=tip(x,y)
    assert.ok(Math.abs(v.length()-1)<1e-7&&v.y>.97)
  }
  assert.deepEqual(tip(0,0),new Vector3(0,1,0))
  assert.deepEqual(tip(.45,.76),before)
  const manual={...a,lift:0,manual:true,realistic:false,turn:1,rollInput:0}
  assert.ok(new Vector3(0,1,0).applyMatrix3(positionStick(manual,pose)).x>0)
  const {position,joint}=column.attributes
  let pleats=0
  for(let i=0;i<position.count;i++){
    const y=position.getY(i)-pivot.y,w=joint.getX(i)
    if(y<.008)assert.equal(w,1/255)
    else if(y>.096)assert.equal(w,1)
    else if(w>1/255&&w<1)pleats++
  }
  assert.ok(pleats>100)
})

function readingVisible(mesh,p,caption,eyes){
  const round=p.round||p===display.horizon
  const span=round?.815:p.reading?.88:.92
  const ray=new Raycaster(),mount=panelMount(p)
  for(const u of [-1,0,1])for(const v of [-1,0,1]){
    if(round&&u&&v)continue
    const point=new Vector3(p.width*u*span/2,p.height*v*span/2,0).applyMatrix4(mount)
    for(const d of eyes){
      const eye=new Vector3(.013*d,.009*d,.024*d)
      const delta=point.clone().sub(eye)
      ray.far=delta.length()-.0001
      ray.set(eye,delta.normalize())
      assert.equal(ray.intersectObject(mesh).length,0,caption+' '+[d,u,v])
    }
  }
}

test('五机仪表套件与驾驶杆在满行程内不挡住显示区',()=>{
  const deformed=new Mesh(column.clone())
  const position=deformed.geometry.attributes.position
  const rest=column.attributes.position,joint=column.attributes.joint
  const v=new Vector3(),bent=new Vector3()
  for(const jet of jetIds){
    const kit=new Mesh(trimGeometry(jet,trimAssembly(jet).build()))
    const panels=[...Object.values(instruments(jet)),...auxiliary[jet]]
    for(const p of panels){
      readingVisible(kit,p,jet+' 仪表外壳',[0,1,-1])
      if(p.reading)readingVisible(shell,p,jet+' 辅助表体',[0,1,-1])
    }
    fitStick(deformed,jet);deformed.updateMatrixWorld()
    for(const [lift,rollInput] of poses){
      const pose=positionStick({lift,rollInput,realistic:true},new Matrix3())
      for(let i=0;i<position.count;i++){
        v.fromBufferAttribute(rest,i)
        bent.copy(v).sub(pivot).applyMatrix3(pose).add(pivot)
        v.lerp(bent,(joint.getX(i)*255-1)/254)
        position.setXYZ(i,v.x,v.y,v.z)
      }
      deformed.geometry.computeBoundingSphere()
      for(const p of panels)readingVisible(deformed,p,jet+' 驾驶杆 '+[lift,rollInput],[0])
    }
  }
})

test('肩部显示区随视线两侧独立切换，窄屏、变焦与回放栏保留读数',()=>{
  function visible(w,h,turn=0,pitch=0,fov=66,bottom=h){
    const matrix=new Matrix4().makeRotationFromEuler(new Euler(pitch,turn,0,'XYZ'))
    const focal=h*.5/Math.tan(fov*Math.PI/360)
    return ['nav','systems'].map(id=>!!visibleMonitor(id,matrix,focal,w,h,bottom))
  }
  assert.deepEqual(visible(1280,720),[true,true])
  assert.deepEqual(visible(1280,720,0,.57),[true,true])
  assert.deepEqual(visible(1280,720,.75,.57),[false,true])
  assert.deepEqual(visible(1280,720,-.75,.57),[true,false])
  assert.deepEqual(visible(1280,720,Math.PI),[false,false])
  assert.deepEqual(visible(1280,720,0,0,32),[false,false])
  assert.deepEqual(visible(1280,720,0,0,66,500),[false,false])
  assert.deepEqual(visible(571,714),[false,false])
  assert.deepEqual(visible(1024,768,0,0,77),[true,true])
})

test('附加仪表显示当前速度、高度、升降率与过载，越界时只限制指针',()=>{
  const plane={speed:210,y:1720,vy:-63,realistic:true,normalG:3.74}
  for(const [k,v] of Object.entries({speed:'756',altitude:'1720',climb:'-63',load:'3.7'})){
    const {value,u}=gaugeValue(plane,k)
    assert.equal(value,v)
    assert.ok(u>0&&u<1)
  }
  assert.deepEqual(gaugeValue({...plane,normalG:15},'load'),{code:'G',value:'15.0',u:1})
  assert.equal(gaugeValue({...plane,realistic:false,load:.27},'load').value,'27%')
})
