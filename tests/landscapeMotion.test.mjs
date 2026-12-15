import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {bridgeStayOpacity,bridgeTraffic} from '../src/landscapeMotion.ts'
import {crossing,obstacle} from '../src/terrain.ts'
import {scenery} from '../src/scenery.ts'
import {Weather} from '../src/weather.ts'
import {Atmosphere} from '../src/atmosphere.ts'

const snapshot=mesh=>({
  transforms:Array.from(mesh.instanceMatrix.array.slice(0,16*mesh.count)),
  colors:Array.from(mesh.instanceColor.array.slice(0,3*mesh.count))
})

test('云岬桥索：低空补线不变，沿桥远离、高空或入云时不再透出',()=>{
  const weather=new Weather()
  weather.update('coast',0)
  const eye=new T.Vector3(0,125,crossing.z+370)
  assert.equal(bridgeStayOpacity(eye,weather),.55)
  eye.x=crossing.right+3000
  assert.equal(bridgeStayOpacity(eye,weather),0)
  eye.set(0,2200,crossing.z)
  assert.equal(bridgeStayOpacity(eye,weather),0)
  eye.y=1150
  weather.pixels.fill(0)
  const clear=bridgeStayOpacity(eye,weather)
  assert.ok(clear>0&&clear<.55)
  weather.pixels.fill(255)
  assert.equal(bridgeStayOpacity(eye,weather),0)
})

test('云岬车流：一批绘制，往返拖动一致，车身不越出已有桥面碰撞体',()=>{
  const span=new T.Group(),camera=new T.PerspectiveCamera()
  camera.position.set(0,125,crossing.z+370)
  const draw=bridgeTraffic(span,new T.MeshPhongMaterial())
  assert.equal(span.children.length,1)
  const mesh=span.children[0],mat=new T.Matrix4()
  assert.ok(mesh.isInstancedMesh&&mesh.count>60&&mesh.count<=360)
  const box=new T.Box3(),cube=new T.Box3().setFromBufferAttribute(mesh.geometry.attributes.position)
  draw(42,camera)
  const replay=snapshot(mesh)
  for(const t of [0,7.11,75.7,215,482.32,1473,16000]){
    draw(t,camera)
    assert.equal(mesh.visible,true)
    assert.notDeepEqual(snapshot(mesh).transforms,replay.transforms)
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,mat)
      box.copy(cube).applyMatrix4(mat)
      assert.ok(box.min.y>=crossing.deck&&box.max.y<crossing.deck+7)
      assert.ok(box.min.z>=-crossing.half&&box.max.z<=crossing.half)
      for(const corner of [box.min,box.max]){
        assert.equal(obstacle(corner.x,corner.y,corner.z+crossing.z),'跨海桥')
      }
    }
  }
  draw(42,camera)
  assert.deepEqual(snapshot(mesh),replay)
  draw(42,new T.OrthographicCamera())
  assert.equal(mesh.visible,false)
  camera.position.z+=6800
  draw(42,camera)
  assert.equal(mesh.visible,false)
})

test('熔火烟柱：随回放排序、低画质减量、俯视隐藏；离开地图不释放共享噪声',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(70,16/9,.35,48000)
  const field=new T.Texture(),weather=new Weather()
  const bad=()=>{throw new Error('unexpected geometry')}
  const feature=scenery('caldera',scene,{value:0},{value:0},field,weather,bad,bad)
  const group=scene.children[0],plume=group.children[0]
  assert.equal(group.children.length,1)
  assert.ok(plume.isInstancedMesh&&plume.layers.isEnabled(1))
  const disposed=[]
  for(const obj of [plume,plume.geometry,plume.material,field,weather.shape])
    obj.addEventListener('dispose',()=>disposed.push(obj))
  camera.position.set(0,670,3900)
  camera.lookAt(0,720,-780);camera.updateMatrixWorld()
  const frustum=new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  function draw(t,quality=2,top=false){
    weather.update('caldera',t)
    feature.update(t,top,camera,quality,frustum)
  }
  draw(9.72)
  const first=snapshot(plume),count=plume.count
  assert.ok(count>5&&count<=64)
  const center=new T.Vector3(),matrix=new T.Matrix4()
  let last=-Infinity
  for(let i=0;i<count;i++){
    plume.getMatrixAt(i,matrix)
    center.setFromMatrixPosition(matrix).applyMatrix4(camera.matrixWorldInverse)
    assert.ok(center.z>=last-.001&&center.z<0)
    last=center.z
  }
  draw(9.72,0)
  assert.ok(plume.count<count&&plume.count<=32)
  draw(158)
  assert.notDeepEqual(snapshot(plume),first)
  draw(9.72,2,true)
  assert.equal(plume.visible,false)
  draw(9.72)
  assert.equal(plume.visible,true)
  assert.deepEqual(snapshot(plume),first)
  feature.dispose()
  assert.equal(scene.children.length,0)
  assert.deepEqual(new Set(disposed),new Set([plume,plume.geometry,plume.material]))
})

test('机头视角没有尾焰也能显示桥索和烟雾，离开后不多画前景',()=>{
  const scene=new T.Scene(),lens=new T.PerspectiveCamera(),weather=new Weather()
  const sky=new Atmosphere(weather),passes=[]
  const renderer={autoClear:true,setRenderTarget(){},render(object,cam){
    if(object===scene)passes.push([cam.layers.mask,this.autoClear])
  }}
  for(const enabled of [true,false,true]){
    scene.userData.scenicOverlay=enabled
    passes.length=0
    sky.draw(renderer,scene,lens,[],{},7,false)
    assert.deepEqual(passes,enabled?[[1,true],[2,false]]:[[1,true]])
    assert.equal(lens.layers.mask,1)
    assert.equal(renderer.autoClear,true)
  }
})
