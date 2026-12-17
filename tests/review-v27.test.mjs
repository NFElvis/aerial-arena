import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {position,create} from '../src/core.ts'
import {pairView} from '../src/chase.ts'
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
