import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {position,create} from '../src/core.ts'
import {chase,observerView,pairView} from '../src/chase.ts'
import {cameraChoices,linkedView,endCameras,views} from '../src/replayTools.ts'
import {ReviewLook} from '../src/reviewLook.ts'

test('视角直选保留旧链接，单机隐藏双机镜头，终场镜头独立',()=>{
  assert.equal(linkedView('cockpit',false),6)
  assert.equal(linkedView('observe',true),8)
  assert.equal(linkedView('pair',true),undefined)
  assert.equal(linkedView('director',false),undefined)
  assert.equal(linkedView('trail',false),15)
  assert.equal(linkedView('trail',true),undefined)
  assert.deepEqual(cameraChoices(false).map(id=>views[id]),
    ['追尾','观察','座舱','机首','伴飞','追弹','电影','同框','俯视','左翼下','右翼下'])
  assert.deepEqual(cameraChoices(true),cameraChoices(false).filter(id=>![9,2,15].includes(id)))
  assert.deepEqual(endCameras.map(id=>views[id]),['导播','特写','观察','同框'])
})

test('观察拖动后松手保持，缩放限位、往返回放、单击复位与座舱独立',()=>{
  const look=new ReviewLook(true),seat=new ReviewLook()
  assert.ok(look.start(1,300,200))
  assert.ok(!look.move(2,410,310,720))
  assert.ok(look.move(1,450,280,720))
  look.end(1)
  const saved=look.pose
  assert.ok(saved[0]<0&&saved[1]>0)
  assert.equal(look.step(.25),false)
  assert.deepEqual(look.pose,saved)
  for(const sign of [1,-1]){
    for(let i=0;i<10;i++){look.zoom(sign*800);look.step(.6)}
    assert.equal(look.pose.distance,sign>0?2.6:.62)
  }
  const pose=look.pose
  look.reset();look.restore(pose)
  assert.deepEqual(look.pose,pose)
  look.start(4,1,1);look.end(4);look.step(2)
  assert.deepEqual(look.pose,new ReviewLook(true).pose)
  seat.zoom(-120);seat.step(1)
  assert.deepEqual(seat.pose,[0,0])
})

test('观战滚轮实际推拉镜头，远景同步缩放，环视和复位不动战机或回放',()=>{
  const a=create(false,12,{map:'coast'}).p[0],look=new ReviewLook(true)
  Object.assign(a,{x:-1148,y:2400,z:2736,pitch:.52,yaw:-.2,bank:1.4,horizon:.38,zoom:1})
  const saved=structuredClone(a)
  for(const aspect of [16/9,4/3,21/9])for(const angles of [[0,0],[1.68,-.5],[-2.1,1.3]]){
    const cam=new PerspectiveCamera(56,aspect,.35,48000),narrow=Math.max(1,1.34/aspect)
    const pivot=position(a)
    look.reset();look.angles=angles
    const pose=()=>{
      observerView(cam,a,1,narrow,look.pose,720,1)
      cam.updateProjectionMatrix();cam.updateMatrixWorld()
      return {eye:cam.position.clone(),range:cam.position.distanceTo(pivot),
        at:pivot.clone().project(cam),fov:cam.fov,rotation:cam.quaternion.clone()}
    }
    const base=pose()
    const farPoint=new Vector3(550,0,-3000).applyQuaternion(base.rotation).add(base.eye)
    const subjectWidth=()=>Math.abs(farPoint.clone().project(cam).x)
    const normal=subjectWidth()
    for(let i=0;i<2;i++)look.zoom(-200)
    look.step(1)
    const near=pose(),closeWidth=subjectWidth()
    for(let i=0;i<5;i++)look.zoom(200)
    look.step(1)
    const far=pose(),wideWidth=subjectWidth()
    assert.ok(near.range<base.range&&far.range>base.range&&far.eye.distanceTo(near.eye)>20)
    assert.ok(closeWidth>normal*1.08&&wideWidth<normal*.9)
    for(const p of [near,far]){
      assert.ok(Math.hypot(p.at.x-base.at.x,p.at.y-base.at.y)<1e-8)
    }
    look.start(5,40,50);look.end(5);look.step(2)
    const reset=pose()
    chase(cam,{...a,zoom:0},1,narrow,true,false,false,0,0,720,1)
    assert.ok(reset.eye.distanceTo(cam.position)<1e-7&&reset.rotation.angleTo(cam.quaternion)<1e-6)
    assert.equal(reset.fov,cam.fov)
  }
  assert.deepEqual(a,saved)
})

test('双机同框在不同画幅、交会和远近距离下均保留两机中心，不改飞机记录',()=>{
  const [a,b]=create().p
  Object.assign(a,{x:0,y:3600,z:0})
  for(const aspect of [16/9,4/3,.56])for(const [x,y,z] of [[50,1,60],[0,900,0],[480,-350,1800],[0,0,0]]){
    Object.assign(b,{x,y:y+a.y,z})
    const saved=structuredClone([a,b]),camera=new PerspectiveCamera(45,aspect,.1,20000)
    pairView(camera,a,b,Math.max(1,1.34/aspect))
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    for(const plane of [a,b]){
      const p=position(plane).project(camera)
      assert.ok(Math.abs(p.x)<.9&&Math.abs(p.y)<.9&&p.z<1&&p.z>-1)
    }
    assert.deepEqual([a,b],saved)
  }
})
