import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {create,step,bot,sense,openView,touchesRock} from '../src/core.ts'
import {ground,hill,landscapes,obstructionAhead} from '../src/terrain.ts'
import {peaks,peakSteps,peakHeight} from '../src/pillars.ts'
import {surfaceGrid} from '../src/world.ts'
import {clearBoom} from '../src/chase.ts'
import {jetIds} from '../src/fleet.ts'
import {coastTour,cloudTour,speedTour} from '../src/tour.ts'
import {Radiance} from '../src/radiance.ts'
import {Weather} from '../src/weather.ts'

const map='pillars'
test('峰林分区索引覆盖负坐标、边缘和重叠的石峰，位置可复现',()=>{
  const hills=landscapes[map]
  assert.deepEqual(peaks(),hills)
  assert.ok(hills.length>=100)
  for(let z=-7230;z<=7230;z+=239)for(let x=-7300;x<=7300;x+=257){
    assert.equal(ground(x,z,map),Math.max(0,...hills.map(p=>hill(p,x,z))))
  }
})
test('岩壁近景与碰撞使用相同三角形，交界线两侧都与向下投射的交点一致',()=>{
  const p=landscapes[map][0],n=peakSteps(p)
  const base=new T.PlaneGeometry(2*p[2],2*p[3],n,n).rotateX(-Math.PI/2).translate(p[0],0,p[1])
  const pos=base.attributes.position
  for(let i=0;i<pos.count;i++)pos.setY(i,hill(p,pos.getX(i),pos.getZ(i)))
  const mesh=new T.Mesh(surfaceGrid(base,1),new T.MeshBasicMaterial())
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0))
  let sampled=0
  for(let j=-11;j<=11;j++)for(const offset of [.18,.57,.82]){
    const x=p[0]+(j+offset)*18,z=p[1]+Math.cos(j*.9)*129
    const h=peakHeight(p,x,z)
    if(h<5)continue
    ray.ray.origin.set(x,3500,z)
    const hit=ray.intersectObject(mesh)[0]
    assert.ok(hit&&Math.abs(hit.point.y-h)<.01)
    sampled++
  }
  assert.ok(sampled>40)
})
test('中央主峰隔断开局视线，越过山顶后恢复；同一岩壁先预警再碰撞',()=>{
  const s=create(false,1237,{map}),[a,b]=s.p
  assert.equal(openView(a,b),false)
  a.y=b.y=2400
  assert.equal(openView(a,b),true)
  Object.assign(a,{x:28,z:495,y:685,vz:-230,speed:230})
  const hazard=obstructionAhead(a)
  assert.equal(hazard.name,'石峰')
  assert.ok(hazard.seconds>.3&&hazard.seconds<1.8)
  for(let i=0;i<90&&s.winner===null;i++)step(s,[{bodyAxes:true,lowAssist:false},{}])
  assert.equal(a.crashed,true)
  assert.equal(s.reason,'撞上石峰')
  assert.equal(s.winner,1)
})
test('机身尚在空中时翼尖也能碰壁，自由练习复位后前方留有飞行空间',()=>{
  const s=create(true,1237,{map}),a=s.p[0]
  Object.assign(a,{x:-193,z:44,y:685})
  assert.ok(ground(a.x,a.z,map)<a.y-80)
  assert.equal(touchesRock(a),true)
  a.x-=25
  assert.equal(touchesRock(a),false)
  Object.assign(a,{x:28,z:495,vz:-230,speed:230})
  let recovered=false
  for(let i=0;i<200;i++){
    const before=a.y
    step(s,[{bodyAxes:true,lowAssist:false,lever:.25},{}])
    if(a.y>before+80){
      assert.ok(!recovered)
      assert.equal(a.lever,.25)
      recovered=true
    }
    assert.equal(a.crashed,false)
  }
  assert.ok(recovered)
})
test('镜头被挡时在原方向收近，越过后恢复，机身位置不变',()=>{
  const a=create(true,0,{map}).p[0],cam=new T.PerspectiveCamera()
  Object.assign(a,{x:-208,z:44,y:685})
  cam.position.set(-173,685,44)
  clearBoom(cam,a,4)
  assert.ok(cam.position.x>a.x+4&&cam.position.x< -173)
  assert.equal(cam.position.y,685)
  assert.equal(a.x,-208)
  assert.ok(ground(cam.position.x,44,map)+4<685)
  cam.position.set(-233,685,44)
  clearBoom(cam,a,4)
  assert.equal(cam.position.x,-233)
})
test('五种机型三条峰林航线均可完整播放，中途不触发自由飞行重置',()=>{
  for(const route of [coastTour,cloudTour,speedTour])for(const jet of jetIds){
    const {frames}=route({map,blue:{jet}})
    assert.equal(frames.length,1801)
    let min=Infinity,y=frames[0].p[0].y
    for(const {p:[a]} of frames){
      min=Math.min(min,a.y-ground(a.x,a.z,map))
      assert.ok(Math.abs(a.y-y)<10)
      assert.equal(touchesRock(a),false)
      y=a.y
    }
    assert.ok(min>20)
    if(route===coastTour)assert.ok(min<140)
  }
})
test('电脑飞行员能离开被山体隔开的起点并重新相遇',()=>{
  for(const seed of [0,1237,1239,1241]){
    const s=create(false,seed,{map})
    assert.equal(openView(...s.p),false)
    let input,seen=false
    for(let i=0;i<60*20;i++){
      if(i%6===0){
        input=[bot(sense(s,0),'hunter'),bot(sense(s,1),'ace')]
        if(openView(...s.p))seen=true
      }
      step(s,input)
      assert.ok(s.p.every(a=>!a.crashed))
    }
    assert.ok(seen)
  }
})
test('日照、天空开阔度与反射轮廓随高度和遮挡一起变化',()=>{
  const w=new Weather(),light=new Radiance(),n=192
  w.update(map,0)
  const relief=new Float32Array(n*n)
  const a={x:0,y:260,z:0,map}
  light.update(a,w,relief,n,0)
  assert.equal(light.direct,1)
  assert.equal(light.openSky,1)
  for(let j=0;j<n;j++)for(let i=n/2+2;i<n/2+7;i++)relief[j*n+i]=1740
  light.update(a,w,relief,n,0)
  assert.equal(light.direct,0)
  assert.ok(light.openSky<.8)
  assert.ok(light.data[4*24]>215&&light.data[4*72]<130)
  a.y=2150
  light.update(a,w,relief,n,.5)
  assert.ok(Math.abs(light.direct-.58)<.0001)
  assert.equal(light.openSky,1)
  assert.ok(light.data[4*24]<130)
})
