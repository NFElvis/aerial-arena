import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {ground,obstructionAhead,obstacle,visibleAcrossHarbour} from '../src/terrain.ts'
import {frontage,makeLandmarks,reflections} from '../src/harbourCrown.ts'
import {harbourFront} from '../src/harbourFront.ts'
import {harbour,profileTop,roof} from '../src/victoria/blocks.ts'
import {decode,harbourHeight,toCity,harbourRegions} from '../src/victoria/ground.ts'
import {settlement} from '../src/realismSettlement.ts'
import {CoastReflection} from '../src/littoral.ts'
import {sun} from '../src/weather.ts'
import {flyTour} from '../src/tour.ts'

test('维港使用同一旋转岸线、三角网格和山势，远近拼接处没有地面断层',()=>{
  const tiles=harbourRegions()
  assert.equal(tiles.length,48)
  assert.equal(tiles.filter(t=>t[7]===120).length,36)
  assert.deepEqual(toCity(-2625,1625),{x:1765,z:2625})
  assert.ok(Math.abs(ground(1765,2625,'city')-518)<1)
  assert.ok(Math.abs(ground(-6860,-1750,'city')-448)<1)
  assert.ok(harbourHeight(0,0)<0)
  assert.equal(ground(0,0,'city'),0)
  assert.throws(()=>decode('A',1,1))
  for(let j=-9000;j<=9000;j+=25){
    for(const s of [-1,1]){
      assert.ok(Math.abs(harbourHeight(j,9000*s)-harbourHeight(j,8999.999*s))<=.005)
      assert.ok(Math.abs(harbourHeight(9000*s,j)-harbourHeight(8999.999*s,j))<=.005)
    }
  }
  for(let x=-6000;x<=6000;x+=425)for(let z=-6000;z<=6000;z+=475){
    const h=harbourHeight
    const before=.5*h(x,z)+.2*h(x+25,z)+.3*h(x,z+25)
    const after=.5*h(x+25,z+25)+.2*h(x,z+25)+.3*h(x+25,z)
    assert.ok(Math.abs(h(x+5,z+7.5)-before)<1e-6)
    assert.ok(Math.abs(h(x+20,z+17.5)-after)<1e-6)
  }
})

test('六座地标的外形、塔尖与实际屋顶相合，周围预留地可以飞过',()=>{
  const {landmarks}=harbour()
  const root=makeLandmarks(),v=new T.Vector3()
  root.updateMatrixWorld(true)
  assert.equal(root.children.length,6)
  for(const [k,g] of root.children.entries()){
    const b=landmarks[k]
    let highest=-Infinity
    assert.equal(g.name,b.name)
    for(const m of g.children){
      const p=m.geometry.attributes.position
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld)
        highest=Math.max(highest,v.y)
        assert.ok(profileTop(b,v.x,v.z,.02)>=v.y-.051,b.name)
      }
      m.geometry.dispose()
    }
    assert.ok(Math.abs(highest-b.h)<.051)
    assert.equal(profileTop(b,b.x+b.rx-2,b.z+b.rz-2,0),0)
    for(let j=0;j<b.d;j+=13)for(let i=0;i<b.w;i+=11){
      let ref=0
      for(let v=Math.max(0,j-5);v<=Math.min(b.d-1,j+5);v++)
        for(let u=Math.max(0,i-5);u<=Math.min(b.w-1,i+5);u++)ref=Math.max(ref,b.profile[v*b.w+u])
      assert.equal(profileTop(b,b.x+i-b.rx+.5,b.z+j-b.rz+.5,5),ref/10)
    }
  }
  for(const m of root.children[0].children)m.material.dispose()
})

test('地标、旋转街角、天线和格子边角的双向视线一致，爬升后恢复可见',()=>{
  const {landmarks,houses}=harbour()
  for(const b of [...landmarks,...houses.filter((_,i)=>i%41===0)]){
    const height=profileTop(b,b.x,b.z,0)
    const y=height-1
    const p={x:b.x-b.rx-22,y,z:b.z-b.rz-22},q={x:b.x+b.rx+22,y,z:b.z+b.rz+22}
    assert.equal(visibleAcrossHarbour(p,q),false,b.name)
    assert.equal(visibleAcrossHarbour(q,p),false,b.name)
    p.y=q.y=800
    assert.equal(visibleAcrossHarbour(p,q),true)
  }
  for(let i=-26;i<=26;i++){
    const x=i*128,z=i%7*128
    for(const k of [0,.001,-.001])for(const rise of [0,28,-36]){
      const a={x:x-520,y:115,z:z+520},b={x:x+520,y:115+rise,z:z-520+k}
      assert.equal(visibleAcrossHarbour(a,b),visibleAcrossHarbour(b,a))
    }
  }
  const b=landmarks[1],p={x:b.x-200,y:b.h+3,z:b.z},q={...p,x:b.x+200}
  assert.equal(visibleAcrossHarbour(p,q),false)
  p.y=q.y=b.h+6
  assert.equal(visibleAcrossHarbour(p,q),true)
  const warning=obstructionAhead({...p,y:b.h-15,vx:180,vy:0,vz:0,map:'city'})
  assert.equal(warning.name,'大楼')
  assert.ok(warning.seconds>0&&warning.seconds<1.2)
  assert.equal(obstacle(b.x,b.h-15,b.z,'city'),'大楼')
})

test('滨水构件与渡轮未超出飞行安全余量，双岸低空观光路线完整',()=>{
  const geo=harbourFront(),copy=harbourFront()
  const {position,tint,light}=geo.attributes
  assert.equal(tint.count,position.count)
  assert.equal(light.count,position.count)
  for(const a of [position,tint,light])assert.ok(a.array.every(Number.isFinite))
  assert.ok(position.count/3<22000)
  assert.deepEqual(copy.attributes.position.array,position.array)
  for(let i=0;i<position.count;i+=3){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    assert.ok(y<Math.max(ground(x,z,'city'),roof(x,z,5))+5)
  }
  geo.dispose();copy.dispose()
  for(const physics of ['classic','realistic']){
    const {frames}=flyTour('tour',{map:'city',physics})
    let min=Infinity
    for(const f of frames){
      const {x,y,z,life}=f.p[0]
      min=Math.min(min,y-Math.max(ground(x,z,'city'),roof(x,z,5)))
      assert.ok(life>0)
    }
    assert.ok(min>5&&min<170)
  }
})

test('维港街区和倒影共用外形，切图释放专用材质、街道纹理和批次',()=>{
  const mirror=new CoastReflection()
  mirror.change('city',[])
  const initial=new T.Texture(),u={cliffTex:{value:initial},groundTex:{value:initial},
    sky:{value:initial},noiseTex:{value:initial},sun:{value:sun},tm:{value:0},
    overhead:{value:0},shelf:{value:initial}}
  const atlas={value:initial}
  const scene=new T.Scene(),city=settlement('city',scene,u,1,undefined,atlas)
  const frustum=new T.Frustum(...Array.from({length:6},()=>new T.Plane(new T.Vector3(1,0,0),1e5)))
  city.update(0,false,new T.PerspectiveCamera(),2,frustum)
  const front=scene.getObjectByName('Harbour public waterfront')
  const vip=scene.getObjectByName('维港六景｜地标外观')
  assert.notEqual(atlas.value,initial)
  const rows=reflections()
  assert.equal(rows.length,mirror.city.count)
  for(const [i,b] of rows.entries())assert.equal(mirror.city.instanceColor.getX(i),frontage(b))
  const cityMesh=scene.getObjectByName('维港街区')
  const matrix=new T.Matrix4(),local=new T.Vector3()
  const {houses}=harbour()
  assert.equal(cityMesh.count,houses.length)
  assert.ok(houses.length>15000)
  const lots=new Map(houses.map(b=>[[b.x,b.z].join(','),b]))
  for(let i=0;i<cityMesh.count;i++){
    cityMesh.getMatrixAt(i,matrix)
    local.set(0,.5,0).applyMatrix4(matrix)
    const b=lots.get([local.x,local.z].join(','))
    assert.equal(local.y,b.h)
    assert.ok(roof(local.x,local.z)>=local.y)
    assert.ok(Math.abs(matrix.elements[0]-b.c*b.w)<1e-4)
    assert.ok(Math.abs(matrix.elements[2]-b.s*b.w)<1e-4)
  }
  let released=0
  for(const item of [front.material,front.geometry,vip.children[0].children[0].material,atlas.value,cityMesh])
    item.addEventListener('dispose',()=>released++)
  city.dispose()
  mirror.change('coast',[])
  assert.equal(released,5)
  assert.equal(atlas.value,initial)
  assert.equal(mirror.city,undefined)
  initial.dispose()
})
