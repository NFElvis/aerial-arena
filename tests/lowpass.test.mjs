import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {coastTour} from '../src/tour.ts'
import {clone,step,position,HZ} from '../src/core.ts'
import {ground,obstacle,crossing} from '../src/terrain.ts'
import {jetIds} from '../src/fleet.ts'
import {levelHeights,surfaceGrid} from '../src/world.ts'
import {FrameBudget} from '../src/budget.ts'
import {scatter} from '../src/scatter.ts'
import {channel,channelMarks,waveLevel,seaGrid,chopField,CoastReflection} from '../src/littoral.ts'

test('五机两种配置超低空试飞全程连续，可安全通过桥下并掠过两处岩柱',()=>{
  for(const map of ['coast','canyon'])for(const jet of jetIds)for(const gun of ['classic','pod']){
    const {skim,frames,chapters}=coastTour({map,blue:{jet,gun}},true)
    assert.equal(skim,true)
    assert.equal(frames.length,30*HZ+1)
    assert.ok(chapters.every((n,i)=>i?n>chapters[i-1]:n===0))
    let min=Infinity,under=false,left=Infinity,right=Infinity
    for(let i=1;i<frames.length;i++){
      const a=frames[i].p[0],b=frames[i-1].p[0]
      assert.ok(!a.crashed&&!obstacle(a.x,a.y,a.z,map))
      assert.ok(Math.abs(position(a).distanceTo(position(b))-a.speed/HZ)<1e-6)
      min=Math.min(min,a.y-ground(a.x,a.z,map))
      if(map==='coast'){
        if(Math.abs(a.z-crossing.z)<4&&a.y<crossing.deck-45)under=true
        for(const [x,z] of channelMarks)assert.ok(Math.abs(z-a.z)>25||Math.hypot(x-a.x,z-a.z)>23)
      }else{
        left=Math.min(left,Math.hypot(a.x-335,a.z-620))
        right=Math.min(right,Math.hypot(a.x+590,a.z+1020))
      }
    }
    if(map==='coast')assert.ok(min>9&&min<12&&under)
    else assert.ok(min>19&&min<23&&left<260&&right<320)
  }
})

test('超低空回放可从中途接管，不改写原回放或其他地图的常规航线',()=>{
  const {frames}=coastTour({map:'canyon'},true),state=clone(frames[765])
  step(state,[{right:.8},{}])
  assert.notEqual(state.p[0].yaw,frames[766].p[0].yaw)
  assert.deepEqual(coastTour({map:'canyon'},true).frames[766],frames[766])
  const basic=coastTour({map:'fjord'}),fallback=coastTour({map:'fjord'},true)
  assert.equal(fallback.skim,false)
  assert.deepEqual(fallback.frames[750],basic.frames[750])
})

test('海面网格越靠近镜头越密集，各画质覆盖地平线且面数有界',()=>{
  let last=Infinity
  for(let quality=0;quality<=2;quality++){
    const grid=seaGrid(quality),p=grid.attributes.position,n=grid.parameters.widthSegments
    const center=(n+1)*(n/2)+n/2
    assert.ok(grid.index.count/3<=28800)
    assert.equal(p.getX(center),0)
    const spacing=p.getX(center+1)
    assert.ok(spacing<last&&spacing>0)
    last=spacing
    for(let j=1;j<=n;j++)assert.ok(p.getX(j)>p.getX(j-1))
    assert.ok(p.getX(n)>41000&&p.getZ(p.count-1)>41000)
  }
  const tex=chopField(64)
  assert.equal(tex.wrapS,T.RepeatWrapping)
  assert.ok(tex.generateMipmaps)
  assert.deepEqual(tex.image.data,chopField(64).image.data)
  assert.throws(()=>chopField(70),RangeError)
})

test('航道标记均在水面，浪高和标记姿态在回放跳转后保持同步',()=>{
  for(const [x,z] of channelMarks)for(const dx of [-8,0,8])for(const dz of [-8,0,8]){
    assert.equal(ground(x+dx,z+dz),0)
  }
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(),update=channel(scene)
  cam.position.set(-100,17,1230)
  update(10,cam,1)
  const mesh=scene.children[0],before=mesh.instanceMatrix.array.slice()
  assert.ok(mesh.count>0&&mesh.count<channelMarks.length)
  for(let i=0;i<mesh.count;i++){
    const p=new T.Vector3().fromArray(before,16*i+12)
    assert.ok(Math.abs(p.y-waveLevel(p.x,p.z,10))<1e-5&&Math.abs(p.y)<.72)
  }
  update(12,cam,1);assert.notDeepEqual(mesh.instanceMatrix.array,before)
  update(10,cam,1);assert.deepEqual(mesh.instanceMatrix.array,before)
  update(10,cam,0);assert.equal(mesh.visible,false)
})

test('反射只在低空水面启用，有像素上限，绘制异常后恢复颜色和目标',()=>{
  const cam=new T.PerspectiveCamera(),mirror=new CoastReflection(),prior={}
  let target=prior,alpha=.5,draws=0
  const color=new T.Color(0x987654)
  const renderer={
    getDrawingBufferSize:v=>v.set(3840,2160),getClearAlpha:()=>alpha,
    getClearColor:v=>v.copy(color),setClearColor:(c,a)=>{color.set(c);alpha=a},
    getRenderTarget:()=>target,setRenderTarget:t=>{target=t},
    render:()=>{draws++;assert.ok(target.width*target.height<75000);throw new Error('test')}
  }
  for(const [map,quality,top,y] of [['canyon',2,false,20],['fjord',0,false,0],['coast',1,true,20],['city',2,false,850]]){
    cam.position.y=y
    mirror.draw(renderer,cam,map,quality,top)
    assert.equal(mirror.uniforms.mirrorWeight.value,0)
  }
  assert.equal(draws,0)
  cam.position.y=25
  mirror.change('coast',[seaGrid(0)])
  assert.throws(()=>mirror.draw(renderer,cam,'coast',1,false),/test/)
  assert.equal(target,prior);assert.equal(color.getHex(),0x987654);assert.equal(alpha,.5)
  assert.equal(mirror.uniforms.mirrorWeight.value,1)
})

test('地形三级精度共用顶点，每档过渡都落在下一档网格上，含非整除边界',()=>{
  const n=7,base=new T.PlaneGeometry(7,7,n,n).rotateX(-Math.PI/2),p=base.attributes.position
  for(let i=0;i<p.count;i++)p.setY(i,1+(i*13)%31)
  const levels=levelHeights(base)
  const grids=[1,2,4].map(step=>surfaceGrid(base,step,levels))
  assert.equal(grids[1].attributes.levels,grids[0].attributes.levels)
  assert.equal(grids[2].attributes.position,p)
  for(let k=0;k<2;k++){
    for(const i of grids[k+1].index.array)assert.equal(levels.getComponent(i,k),p.getY(i))
  }
  assert.equal(levels.getX(n+2),(p.getY(2)+p.getY(2*(n+1)))*.5)
  assert.ok(grids[2].index.count<grids[1].index.count&&grids[1].index.count<grids[0].index.count)
})

test('分区绘制只上传进入视野的实例，转身再回看时矩阵和颜色保持配对',()=>{
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),4)
  for(const [i,z] of [-300,-70,85,550].entries()){
    mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(0,0,z))
    mesh.setColorAt(i,new T.Color().setRGB(.25*i,0,0))
  }
  const select=scatter(mesh,60,5),cam=new T.PerspectiveCamera(65,1,.1,360)
  const run=()=>{
    cam.updateMatrixWorld()
    select(cam.position,new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)),150)
  }
  run()
  assert.equal(mesh.count,1);assert.equal(mesh.instanceMatrix.array[14],-70)
  const v=mesh.instanceMatrix.version
  run();assert.equal(mesh.instanceMatrix.version,v)
  cam.rotation.y=Math.PI;run()
  assert.equal(mesh.count,1);assert.equal(mesh.instanceMatrix.array[14],85)
  assert.equal(mesh.instanceColor.getX(0),.5)
  cam.rotation.y=0;run()
  assert.equal(mesh.instanceMatrix.array[14],-70);assert.equal(mesh.instanceColor.getX(0),.25)
})

test('自适应画质忽略偶发抖动，持续低帧降档，恢复有缓冲且不会超出上下限',()=>{
  const budget=new FrameBudget()
  budget.reset()
  for(const fps of [17,24,60,31,59,44,49,45,NaN,0])assert.equal(budget.observe(fps),false)
  assert.equal(budget.scale,1)
  assert.equal(budget.observe(40),false);assert.equal(budget.observe(41),true)
  assert.equal(budget.scale,.875)
  for(let i=0;i<32;i++)budget.observe(32)
  assert.equal(budget.scale,.65)
  for(let i=0;i<5;i++)assert.equal(budget.observe(58),false)
  assert.equal(budget.observe(61),true)
  assert.equal(budget.scale,.75)
  for(let i=0;i<36;i++)budget.observe(72)
  assert.equal(budget.scale,1)
  budget.observe(22);budget.observe(22);budget.reset()
  assert.equal(budget.scale,1)
})
