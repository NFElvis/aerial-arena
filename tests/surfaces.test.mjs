import test from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3,Vector4} from 'three'
import {create,clone,step} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'
import {Jet,haloMap} from '../src/jet.ts'
import {finish} from '../src/finish.ts'
import {paintNumber} from '../src/acePaint.ts'
import {livery,wingFlash} from '../src/livery.ts'
import {interpolate} from '../src/interpolate.ts'
import {rollDemand,wingSkin,hinge} from '../src/surfaces.ts'
import {sectionAt,wings} from '../src/planform.ts'
import {sampleMotion} from '../src/showroom.ts'

// Three.js geometry works without a browser. Stub only 2D paint operations.
// Rendering, colour, UI, and frame pacing are checked in the real game.
globalThis.Path2D=class{moveTo(){} lineTo(){}}
globalThis.document={createElement(){
  const canvas={}
  const noop=()=>{},gradient=()=>({addColorStop:noop})
  const ctx=new Proxy({canvas,createLinearGradient:gradient,createRadialGradient:gradient},
    {get:(obj,k)=>obj[k]??noop})
  canvas.getContext=()=>ctx
  return canvas
}}
const glow=haloMap()
const jets=jetIds.map(id=>new Jet(0,glow,id))
const neutral=sampleMotion('neutral',0),rest=new Vector4(0,0,0,0)
const pose=(rig,name,speed=220)=>rig.pose(sampleMotion(name,0),speed,rest,0)
const v=new Vector3()

test('五机机翼内段同步下偏，外段不跟着偏转，收回后角度归零',()=>{
  for(const {controls:rig} of jets){
    const set=flapPosition=>rig.pose({...neutral,realistic:true,flapPosition},165,rest,0)
    set(0)
    const initial=rig.joints.map(j=>j.angle)
    set(1)
    const inner=rig.joints.filter(j=>j.kind==='inner')
    assert.ok(inner.length>=2)
    rig.joints.forEach((j,i)=>assert.ok(Math.abs(j.angle-initial[i]-(j.kind==='inner'?.32:0))<1e-6))
    set(0)
    assert.deepEqual(rig.joints.map(j=>j.angle),initial)
  }
})
const near=(a,b,tol=.000002)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)

test('五种布局分别安装前翼、平尾和单或双方向舵，活动面只占一个绘制批次',()=>{
  const expected={falcon:[2,0,2],wisp:[0,2,1],volt:[0,0,2],orca:[2,0,2],raven:[2,2,2]}
  for(const jet of jets){
    const rig=jet.controls
    const counts=['stabilator','canard','rudder','inner','aileron'].map(k=>rig.joints.filter(j=>j.kind===k).length)
    assert.deepEqual(counts,[...expected[jet.model],2,2])
    assert.ok(rig.isMesh&&rig.castShadow&&rig.receiveShadow&&!Array.isArray(rig.material))
    const g=rig.geometry
    for(const a of Object.values(g.attributes)){
      assert.equal(a.count,g.attributes.position.count)
      assert.ok(a.array.every(Number.isFinite))
    }
    assert.equal(g.groups.length,0)
    assert.ok(g.index.array.every(i=>i<g.attributes.position.count))
  }
})

test('静态主翼在可动后缘处真正留空，左右翼没有隐藏的整块平面',()=>{
  for(const id of jetIds)for(const side of [-1,1]){
    const sheets=[],parts=[]
    wingSkin(id,side,{add:g=>sheets.push(g),surface(){},flap:part=>parts.push(part)})
    const g=sheets[0],p=g.attributes.position
    for(const part of parts){
      const pos=part.geometry.attributes.position,xs=[]
      for(let i=0;i<pos.count;i++)xs.push(Math.abs(pos.getX(i)))
      const min=Math.min(...xs),max=Math.max(...xs)
      let wing=0
      for(let i=0;i<g.index.count;i+=3){
        let x=0,z=0
        for(let j=0;j<3;j++){
          const k=g.index.getX(i+j)
          x+=Math.abs(p.getX(k))/3;z+=p.getZ(k)/3
        }
        if(x<=min||x>=max)continue
        const [,a,b]=sectionAt(id,x)
        assert.ok((z-a)/(b-a)<hinge+.0001)
        wing++
      }
      assert.ok(wing>5)
    }
  }
})

test('主翼差动、三角翼混控、前翼和平尾的工作边均按机身坐标运动',()=>{
  for(const {controls:rig,model} of jets){
    pose(rig,'neutral')
    const attr=rig.geometry.attributes.position,base=attr.array.slice()
    for(const name of ['pull','push','right','left','starboard','port']){
      pose(rig,name)
      const sign=['pull','right','starboard'].includes(name)?1:-1
      for(const j of rig.joints){
        // Sample the farthest point behind its own hinge (in front on canards).
        const forward=j.kind==='canard'
        let best=-Infinity,k=-1
        for(let i=j.first;i<j.end;i++){
          v.fromArray(base,3*i).sub(j.pivot)
          const reach=(v.z-j.axis.z*v.dot(j.axis))*(forward?-1:1)
          if(reach>best){k=i;best=reach}
        }
        const dy=attr.getY(k)-base[3*k+1],dx=attr.getX(k)-base[3*k]
        if(name==='pull'||name==='push'){
          if(forward||j.kind==='stabilator'||model==='volt'&&j.kind==='inner')assert.ok(dy*sign>.04)
        }else if(name==='right'||name==='left'){
          if(j.kind==='aileron')assert.ok(dy*sign*j.side>.04)
        }else if(j.kind==='rudder')assert.ok(dx*sign>.045)
        else near(j.angle,0)
      }
    }
    pose(rig,'neutral')
  }
})

test('任意姿态下保持刚性与单位法线，定格不重复上传，倒带回到原始顶点',()=>{
  for(const {controls:rig} of jets){
    pose(rig,'neutral')
    const {position,normal,uv}=rig.geometry.attributes
    const p=position.array.slice(),n=normal.array.slice(),map=uv.array.slice()
    const full={lift:1,turn:-1,manual:true,rudder:.91},wear=new Vector4(.6,0,0,.2)
    assert.ok(rig.pose(full,192,wear,7))
    const version=position.version,frame=position.array.slice()
    assert.ok(!rig.pose(full,192,wear,7))
    assert.equal(position.version,version)
    for(const j of rig.joints){
      near(j.axis.length(),1)
      for(let i=j.first;i<j.end;i++){
        near(v.fromArray(p,i*3).distanceTo(j.pivot),v.fromBufferAttribute(position,i).distanceTo(j.pivot))
        near(v.fromBufferAttribute(normal,i).length(),1)
      }
    }
    for(let i=0;i<36;i++)rig.pose(sampleMotion('auto',i*.37),345,rest,i*.37)
    rig.pose(full,192,wear,7);assert.deepEqual(position.array,frame)
    pose(rig,'neutral')
    assert.deepEqual(position.array,p);assert.deepEqual(normal.array,n);assert.deepEqual(uv.array,map)
  }
})

test('键盘、鼠标跟随、手动滚转与回放的姿态驱动一致，不改写飞行状态',()=>{
  const s=create(),a=s.p[0]
  step(s,[{bankKey:1},{}])
  assert.ok(rollDemand(a)>.1)
  const prev=clone(s)
  step(s,[{bodyAxes:true,up:1,rudder:-1},{}])
  const draw=interpolate(prev,s,.25)
  near(draw.p[0].rudder,.25*a.rudder)
  const copy=clone(draw)
  jets[0].update(draw.p[0],1)
  assert.deepEqual(draw,copy)
  near(rollDemand({turn:.5,bank:-.655}),0)
  near(rollDemand({turn:0,bank:2.88,bodyTicks:21}),0)
  near(rollDemand({turn:-.4,manual:true}),-.4)
  near(rollDemand({turn:0,rollTimer:17,rollDir:1,spin:-Math.PI}),1)
  assert.ok(rollDemand({turn:-.73,bank:.02})<-.5)
})

test('所有发动机从正后方看都能看见内圈，平尾根部和收尾段没有挡住光源',()=>{
  const ray=new Raycaster()
  for(const jet of jets){
    for(const name of ['neutral','pull','push','left','right']){
      pose(jet.controls,name);jet.updateMatrixWorld(true)
      for(const plume of jet.plumes)for(const dx of [-.25,0,.25])for(const dy of [-.185,0,.185]){
        const {x,y}=plume.position,k=plume.scale.x
        ray.set(jet.localToWorld(new Vector3(x+dx*k,y+dy*k,12)),new Vector3(0,0,-1).transformDirection(jet.matrixWorld))
        const hit=ray.intersectObject(jet.airframe,true).find(h=>h.object.isMesh)
        assert.ok([jet.hotRing,jet.hotCenter].includes(hit?.object.material),jet.model+' '+name+' '+dx+' '+dy)
      }
    }
    pose(jet.controls,'neutral')
  }
})

test('旅者白腹独立，翼下原色带跨过铰链，转动舵面和切远景都沿用这张涂装',()=>{
  const paint=paintNumber('voyager'),jet=new Jet(paint,glow,'volt'),atlas=finish(paint,'volt')
  const scheme=livery('volt',paint),gold=[]
  wingFlash('volt',scheme,(x,y)=>[x,y],(points,colour)=>{if(colour===scheme.signal)gold.push(points)})
  assert.equal(gold.length,2)
  const line=gold.find(points=>points.some(([,y])=>y===1))
  assert.ok(line)
  const [a,b]=line.filter(([,y])=>y===1)
  const x=(a[0]+b[0])*.5*wings.volt.at(-1)[0],[,front,back]=sectionAt('volt',x)
  assert.notEqual(atlas.surface,finish(0,'volt').surface)
  jet.updateMatrixWorld(true)
  const ray=new Raycaster()
  const below=(x,z)=>{
    ray.set(new Vector3(x,-6,z),new Vector3(0,1,0))
    return ray.intersectObject(jet.airframe,true).find(h=>h.object.material?.map===atlas.map).object
  }
  const belly=below(.18,.2)
  assert.equal(belly.material.color.getHex(),0xffffff)
  for(const side of [-1,1]){
    const wing=below(side*x,front+.5*(back-front)),flap=below(side*x,front+.9*(back-front))
    assert.equal(wing.material.color.getHex(),0x2c3445)
    assert.equal(flap,jet.controls)
    assert.equal(flap.material.color.getHex(),0xffffff)
    assert.notEqual(belly.material.customProgramCacheKey(),wing.material.customProgramCacheKey())
    for(const part of [belly,wing,flap])assert.ok(!part.geometry.hasAttribute('tileSide'))
  }
  const {uv,position}=jet.controls.geometry.attributes
  const original=position.array.slice(),coords=uv.array.slice()
  pose(jet.controls,'pull')
  assert.notDeepEqual(position.array,original);assert.deepEqual(uv.array,coords)
  jet.detail(30)
  assert.equal(jet.distant.material.map,atlas.map)
  assert.equal(jet.distant.geometry.attributes.uv.count,jet.distant.geometry.attributes.position.count)
})

test('两方共用表面材质图，涂装独立，远距切换保留尾焰并限制绘制工作量',()=>{
  for(const jet of jets){
    const blue=finish(0,jet.model),red=finish(1,jet.model)
    assert.equal(blue.surface,red.surface);assert.notEqual(blue.map,red.map)
    assert.equal(jet.controls.material.metalnessMap,blue.surface)
    const a=create().p[0],stat=()=>{
      let calls=0,faces=0,vertices=0
      jet.traverseVisible(o=>{
        if(!o.geometry)return
        const g=o.geometry
        calls++;vertices+=g.attributes.position.count
        faces+=(g.index?.count??g.attributes.position.count)/3*(o.count??1)
      })
      return {calls,faces,vertices}
    }
    jet.update(a,1)
    const near=stat()
    assert.ok(near.calls<=17&&near.faces<26000&&near.vertices<21000)
    jet.detail(32);jet.detail(41)
    const far=stat()
    assert.ok(!jet.airframe.visible&&far.calls<=5&&far.faces<950)
    const before=jet.controls.geometry.attributes.position.version
    jet.update({...a,lift:1,surge:1},2)
    assert.ok(jet.plumes.every(p=>p.visible))
    assert.equal(before,jet.controls.geometry.attributes.position.version)
    jet.detail(55);jet.detail(42);jet.update({...a,lift:1},2)
    assert.ok(jet.airframe.visible&&jet.controls.geometry.attributes.position.version>before)
    jet.update(a,1);assert.deepEqual(stat(),near)
  }
})

test('机库演示循环经过六个方向，动作过渡平滑，选择定格时不依赖时间',()=>{
  const names=['pull','push','left','right','port','starboard']
  for(let i=0;i<6;i++){
    assert.deepEqual(sampleMotion('auto',(i+.5)*2.18),sampleMotion(names[i],3.1))
    const {lift,turn,rudder}=sampleMotion('auto',i*2.18)
    near(Math.abs(lift)+Math.abs(turn)+Math.abs(rudder),0)
  }
  assert.deepEqual(sampleMotion('auto',.87),sampleMotion('auto',2.18*6+.87))
  assert.deepEqual(neutral,sampleMotion('neutral',88))
})
