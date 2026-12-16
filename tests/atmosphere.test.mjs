import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,PlaneGeometry,Vector3} from 'three'
import {clone,create,orientation,position,HZ,CEILING,EDGE} from '../src/core.ts'
import {arenaIds} from '../src/catalog.ts'
import {fleet,jetIds} from '../src/fleet.ts'
import {sectionAt} from '../src/planform.ts'
import {Weather,climateBands,coverage,billows,sun,flyThroughX} from '../src/weather.ts'
import {cloudResolution,Atmosphere} from '../src/atmosphere.ts'
import {vapour,Wake,exhaust} from '../src/airflow.ts'
import {cloudTour,flyTour} from '../src/tour.ts'
import {surfaceGrid} from '../src/world.ts'

const weather=new Weather()
test('同一秒的天气可重建，云团和地面云影沿同一风场移动',()=>{
  const match=create(false,42),before=clone(match)
  assert.deepEqual(billows(16),billows(16))
  for(const map of arenaIds){
    const {wind,base,depth}=climateBands[map]
    weather.update(map,0)
    assert.deepEqual(coverage(map),weather.field.image.data)
    const sky={x:flyThroughX[map],y:base+.38*depth,z:1890}
    const ground={x:sky.x-sky.y*sun.x/sun.y,y:0,z:sky.z-sky.y*sun.z/sun.y}
    const a=weather.sample(sky),b=weather.sample(ground)
    assert.equal(a.inside,1)
    assert.equal(b.inside,0)
    assert.ok(b.shade>.85)
    const sample=weather.cover(-1060,1510)
    weather.update(map,27)
    assert.ok(Math.abs(weather.cover(-1060+wind[0]*27,1510+wind[1]*27)-sample)<1e-8)
    weather.update(map,0)
    assert.deepEqual(weather.sample(sky),a)
    assert.deepEqual(weather.sample(ground),b)
    assert.equal(weather.sample({x:0,y:3650,z:0}).shade,0)
    weather.sample(match.p[0])
  }
  assert.deepEqual(match,before)
})

test('隼影沿峡湾低飞和越过雪峰不用穿云',()=>{
  for(const route of ['tour','ridge']){
    const {frames}=flyTour(route,{map:'fjord',physics:'realistic',blue:{jet:'falcon'}})
    for(const {tick,p:[a]} of frames){
      weather.update('fjord',tick/HZ)
      assert.equal(a.map,'fjord')
      assert.ok(weather.sample(a).inside<.45,`${route} tick=${tick}`)
    }
  }
})

test('云体明暗只在换图时重算，拖回放和调整画质不改天气或对局',()=>{
  const w=new Weather(),air=new Atmosphere(w),cam=new PerspectiveCamera(),s=create(true),before=clone(s)
  const slices=[],renderer={capabilities:{maxSamples:4},getDrawingBufferSize:r=>r.set(2124,1054),
    setRenderTarget(target,index){if(target===air.deck)slices.push(index)},render(){}}
  const check=(map,t,level,scale)=>{
    w.update(map,t)
    const sample=w.sample(cam.position)
    air.resize(renderer,level,scale)
    air.draw(renderer,{},cam,[],s,t,false)
    assert.deepEqual(w.sample(cam.position),sample)
    assert.deepEqual(s,before)
  }
  check('coast',55,1,1)
  const full=Array.from({length:air.deck.depth},(_,i)=>i)
  assert.deepEqual(slices,full)
  check('coast',1,0,.65)
  check('coast',55,2,1)
  assert.deepEqual(slices,full)
  check('fjord',20,1,1)
  assert.deepEqual(slices,[...full,...full])
})

test('六片空域 × 五种机型的穿云路线均能入云、出云、加力急转，全程无重置',()=>{
  for(const map of arenaIds)for(const jet of jetIds){
    const {frames,chapters}=cloudTour({map,blue:{jet}})
    assert.equal(frames.length,30*HZ+1)
    assert.equal(frames[0].p[0].jet,jet)
    assert.equal(frames[0].p[0].map,map)
    assert.deepEqual(chapters,[0,6*HZ,11*HZ,18*HZ])
    let maxTurn=0,cloudTime=0
    for(const [i,f] of frames.entries()){
      const a=f.p[0],b=frames[i-1]?.p[0]
      assert.equal(f.tick,i)
      assert.ok(a.y<CEILING&&a.y>0&&Math.hypot(a.x,a.z)<EDGE&&a.life>0)
      if(b)assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<8)
      weather.update(map,i/HZ)
      const {inside}=weather.sample(a)
      if(i===0||i===16*HZ)assert.equal(inside,0)
      if(i===chapters[1])assert.ok(inside>.85)
      if(inside>.45)cloudTime+=1/HZ
      if(i>=17*HZ&&i<21*HZ)maxTurn=Math.max(maxTurn,a.load*a.surge)
    }
    assert.ok(maxTurn>1.1&&cloudTime>3&&cloudTime<7)
  }
})

test('翼面凝结和翼尖涡流随速度、载荷、湿度及单翼状态变化',()=>{
  assert.deepEqual(vapour(0,340,1),{trail:0,sheet:0})
  assert.deepEqual(vapour(1.2,310,1,1),{trail:0,sheet:0})
  const high=vapour(.91,315,.82),slow=vapour(.91,125,.82),dry=vapour(.91,315,.26)
  assert.ok(high.sheet>dry.sheet&&high.sheet>slow.sheet)
  assert.ok(high.trail>dry.trail&&high.trail>slow.trail)
  assert.ok(vapour(.38,300,.9).trail>0&&vapour(.38,300,.9).sheet===0)
})
test('历史涡流在松杆后保留，回放拖动可重建，跨重生和缺帧立刻截断',()=>{
  const wake=new Wake(),cam=new PerspectiveCamera(),{frames}=cloudTour()
  const frame=clone(frames[1120]),a=frame.p[0]
  cam.position.copy(position(a)).add(new Vector3(10,20,50))
  weather.update(a.map,frame.tick/HZ)
  const {position:points,flow}=wake.geometry.attributes
  const read=()=>[...points.array,...flow.array]
  const paint=()=>wake.trace(frames,frame,0,1,cam,weather)
  paint()
  const original=read(),tail=flow.getZ(12)
  assert.ok(flow.getZ(0)>0&&tail>0)
  a.load=0
  paint()
  assert.equal(flow.getZ(0),0)
  assert.equal(flow.getZ(12),tail)
  wake.trace(frames,frames[74],0,-1,cam,weather)
  a.load=frames[1120].p[0].load
  paint()
  assert.deepEqual(read(),original)
  a.x+=200
  paint()
  assert.equal(wake.geometry.drawRange.count,0)
  a.x-=200
  delete frames[frame.tick-6]
  paint()
  assert.equal(wake.geometry.drawRange.count,12)
})

test('五架战机在倾斜和倒飞姿态下两条涡流仍从各自翼尖起始',()=>{
  const wake=new Wake(),cam=new PerspectiveCamera()
  weather.update('coast',0)
  for(const jet of jetIds)for(const angle of [.8,Math.PI])for(const side of [-1,1]){
    const f=create(true,0,{blue:{jet}}),a=f.p[0],{tip,trailZ}=fleet[jet]
    Object.assign(a,{pitch:.3,bank:angle,yaw:1.3,load:1.2})
    const [,front,rear,y]=sectionAt(jet,tip)
    const expected=new Vector3(side*tip,y+.04,Math.min(rear,Math.max(front,trailZ)))
      .applyQuaternion(orientation(a)).add(position(a))
    wake.trace([f],f,0,side,cam,weather)
    const points=wake.geometry.attributes.position
    const center=new Vector3().fromBufferAttribute(points,0).lerp(new Vector3().fromBufferAttribute(points,1),.5)
    assert.ok(center.distanceTo(expected)<.0003)
  }
})
test('喷焰独立计时，热浪只投射可见喷口，画质切换后正确重建画幅',()=>{
  const air=new Atmosphere(weather),f=create(true),cam=new PerspectiveCamera(57,16/9,.35,48000)
  const left=exhaust(),right=exhaust()
  assert.notEqual(left.material.uniforms.heat,right.material.uniforms.heat)
  left.position.set(-1,0,-20);right.position.set(1,0,-20)
  const jet={visible:true,position:new Vector3(),matrixWorld:cam.matrixWorld,plumes:[left,right]}
  const renderer={getDrawingBufferSize:r=>r.set(1280,720),capabilities:{maxSamples:4}}
  let pixels=0
  for(const quality of [0,1,2]){
    air.resize(renderer,quality)
    const [w,h]=cloudResolution(1280,720,quality)
    assert.ok(w*h>pixels&&Math.abs(w/h-16/9)<.01)
    assert.equal(air.clouds.width,w)
    assert.equal(air.clouds.height,h)
    assert.equal(air.u.zMap.value,air.color.depthTexture)
    pixels=w*h
  }
  assert.equal(air.engines(cam,[jet],f),2)
  assert.ok(air.line[0].x<640&&air.line[1].x>640)
  left.position.z=10
  assert.equal(air.engines(cam,[jet],f),1)
  jet.visible=false
  assert.equal(air.engines(cam,[jet],f),0)
  assert.deepEqual(cloudResolution(1,1,0),[1,1])
})

test('地形降面保留岸边和原有顶点法线，不绘制全在水下的三角形',()=>{
  const base=new PlaneGeometry(10,10,7,7).rotateX(-Math.PI/2),pos=base.attributes.position
  for(let i=0;i<pos.count;i++)pos.setY(i,pos.getX(i))
  base.computeVertexNormals()
  const full=surfaceGrid(base,1),far=surfaceGrid(base,2)
  assert.ok(full.index.count<base.index.count&&far.index.count<full.index.count)
  for(const grid of [full,far]){
    assert.equal(grid.attributes.normal,base.attributes.normal)
    assert.equal(grid.attributes.position,pos)
    for(let i=0;i<grid.index.count;i+=3){
      const vertices=[0,1,2].map(n=>grid.index.getX(i+n))
      assert.ok(vertices.every(k=>k>=0&&k<pos.count))
      assert.ok(vertices.some(k=>pos.getY(k)>=0))
    }
  }
})

test('云前的喷焰单独绘制，远处仍由云遮挡，切镜不遗留图层和清屏状态',()=>{
  weather.update('coast',0)
  const sky=new Atmosphere(weather),cam=new PerspectiveCamera(),scene={},f=create(true)
  const near={visible:true,position:new Vector3(0,0,-23),plumes:[exhaust()]}
  const far={visible:true,position:new Vector3(0,0,-432),plumes:[exhaust()]}
  const passes=[]
  const renderer={autoClear:true,setRenderTarget(){},render(object,lens){
    if(object===scene)passes.push([lens.layers.mask,this.autoClear,near.plumes[0].layers.mask,far.plumes[0].layers.mask])
  }}
  sky.draw(renderer,scene,cam,[near,far],f,0,false)
  assert.deepEqual(passes,[[1,true,2,1],[2,false,2,1]])
  assert.equal(renderer.autoClear,true)
  assert.equal(cam.layers.mask,1)
  assert.equal(near.plumes[0].layers.mask,1)
  near.visible=false
  passes.length=0
  sky.draw(renderer,scene,cam,[near,far],f,0,false)
  assert.deepEqual(passes,[[1,true,1,1]])
})
