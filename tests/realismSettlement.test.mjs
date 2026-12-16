import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {buildings,districts,quay,roof} from '../src/regions.ts'
import {ground} from '../src/terrain.ts'
import {sun} from '../src/weather.ts'
import {cityHarbourLines,cityParcels,streetShadow,waterfront} from '../src/realismCity.ts'
import {brokenIce} from '../src/realismFjord.ts'
import {settlement} from '../src/realismSettlement.ts'

test('暮湾的立面反射和地面投影使用实际楼群，不另造障碍',()=>{
  const {texture,solarHeights}=cityParcels()
  const field=streetShadow(sun)
  const {width,height,data}=field.image
  assert.equal(solarHeights.length,buildings.length)
  assert.equal(texture.image.data.filter((c,i)=>i%4===3&&c>0).length,buildings.length)
  let fullyShaded=0
  for(const [i,b] of buildings.entries()){
    const k=((b.z/148+64)*64+b.x/148+32)*4
    const raw=texture.image.data
    assert.ok(Math.abs(raw[k]*.5-b.w)<=.25)
    assert.ok(Math.abs(raw[k+1]*.5-b.d)<=.25)
    assert.ok(Math.abs(raw[k+2]*3-b.h)<=1.5)
    assert.ok(Number.isFinite(solarHeights[i])&&solarHeights[i]>=0)
    fullyShaded+=Number(solarHeights[i]>b.h)
    const row=Math.floor(height*.5+b.z/8),col=Math.floor(width*.5+b.x/8)
    assert.equal(data[row*width+col],0)
  }
  assert.ok(fullyShaded>0&&fullyShaded<buildings.length)
  assert.ok(data.some(v=>v===255))
  texture.dispose();field.dispose()
})

test('暮湾的楼顶设备缩入女儿墙内，靠泊船只和道路细节不侵入主河道',()=>{
  const detail=waterfront()
  assert.deepEqual(detail,waterfront())
  const roofs=new Set()
  let launches=0
  for(const p of detail){
    const h=roof(p.x,p.z)
    const top=p.y+p.h*.5
    if(h){
      assert.equal(p.kind,3)
      assert.ok(top<=h)
      assert.ok(p.y-p.h*.5>=h-1.4)
      roofs.add([Math.round(p.x/148),Math.round(p.z/148)].join(','))
    }else{
      assert.ok(top<=quay(p.x,p.z)+8.001)
      if(p.kind===4)launches++
      if(Math.abs(p.z)<2170)assert.ok(p.x<-510||p.x>370)
    }
  }
  assert.equal(roofs.size,buildings.length)
  assert.ok(launches>2)
})

test('峡湾冰排由水面大块和近景碎片构成，随回放和重入保持同一分布',()=>{
  const ice=brokenIce()
  assert.deepEqual(ice,brokenIce())
  assert.ok(ice.length>500&&ice.length<4500)
  const centres=new Set()
  for(const f of ice){
    assert.ok(Object.values(f).every(Number.isFinite))
    assert.equal(ground(f.x,f.z,'fjord'),0)
    assert.ok(f.major<=40&&f.minor>0&&f.minor<f.major)
    assert.ok(f.lift>0&&f.lift<2.6)
    centres.add([f.x,f.z].join(','))
  }
  assert.equal(centres.size,ice.length)
  assert.ok(ice.some(f=>f.major>=10)&&ice.some(f=>f.major<10))
})

test('切换地图时释放私有纹理，迟到的旧图加载不会覆盖新图或触发重绘',t=>{
  const before=globalThis.REALISM_MAP_TILES
  globalThis.REALISM_MAP_TILES=Object.fromEntries(['concrete_tile_facade','snow_02','marble_cliff_05']
    .map(key=>['settlement/'+key,'data:image/webp;base64,'+key]))
  t.after(()=>{
    if(before===undefined)delete globalThis.REALISM_MAP_TILES
    else globalThis.REALISM_MAP_TILES=before
  })
  const loads=[],disposed=[]
  t.mock.method(T.TextureLoader.prototype,'load',(url,ready)=>{
    const tex=new T.Texture()
    assert.match(url,/^data:image\/webp;base64,/)
    tex.addEventListener('dispose',()=>disposed.push(tex))
    loads.push({tex,finish:()=>ready(tex)})
    return tex
  })
  const scene=new T.Scene()
  const initial=new T.Texture()
  const u={cliffTex:{value:initial},groundTex:{value:initial},sky:{value:initial},noiseTex:{value:initial},
    sun:{value:sun},overhead:{value:0},shelf:{value:initial},tm:{value:0}}
  const camera=new T.PerspectiveCamera()
  const frustum=new T.Frustum(...Array.from({length:6},()=>new T.Plane(new T.Vector3(1,0,0),1e5)))
  let signals=0
  const open=map=>settlement(map,scene,u,2,()=>signals++)
  const stale=open('fjord')
  stale.dispose()
  const city=open('city')
  loads[0].finish();loads[1].finish()
  assert.equal(signals,0);assert.equal(u.cliffTex.value,initial)
  loads[2].finish()
  assert.equal(signals,1)
  city.update(0,false,camera,2,frustum)
  assert.ok(scene.children[0].children.some(mesh=>mesh.count===buildings.length))
  city.dispose()
  assert.equal(scene.children.length,0)
  const active=open('fjord')
  loads[3].finish();loads[4].finish()
  assert.equal(u.cliffTex.value,loads[3].tex)
  assert.equal(u.groundTex.value,loads[4].tex)
  assert.equal(signals,3)
  const visible=(quality,top=false)=>{
    active.update(0,top,camera,quality,frustum)
    return scene.children[0].children.reduce((n,mesh)=>n+mesh.count,0)
  }
  assert.ok(visible(0)<visible(2))
  assert.equal(visible(2,true),brokenIce().filter(f=>f.major>=10).length)
  active.dispose()
  assert.equal(scene.children.length,0)
  assert.equal(u.cliffTex.value,initial)
  assert.equal(u.groundTex.value,initial)
  assert.equal(disposed.length,5)
  assert.equal(new Set(disposed).size,loads.length)
  initial.dispose()
})


test('暮湾沿原六码头画水面反光，渲染不移动码头、楼柱或加额外通道',()=>{
  const scene=new T.Scene(),tex=new T.Texture()
  const slot=()=>({value:tex})
  const city=settlement('city',scene,{
    cliffTex:slot(),groundTex:slot(),shelf:slot(),sky:slot(),noiseTex:slot(),
    sun:{value:sun},tm:{value:0},overhead:{value:0},
  },1)
  try{
    const children=scene.children[0].children
    assert.equal(children.length,4)
    const port=children.find(mesh=>mesh.instanceMatrix.count===districts.length)
    const cityBlocks=children.find(mesh=>mesh.instanceMatrix.count===buildings.length)
    assert.ok(port&&cityBlocks)
    const m=new T.Matrix4(),pos=new T.Vector3(),scale=new T.Vector3(),rot=new T.Quaternion()
    for(const [i,b] of districts.entries()){
      port.getMatrixAt(i,m);m.decompose(pos,rot,scale)
      assert.deepEqual(pos.toArray(),[b.x,4,b.z])
      assert.deepEqual(scale.toArray(),[b.w,8,b.d])
      assert.ok(cityHarbourLines.includes('vec2('+b.x.toFixed(1)+','+b.z.toFixed(1)+')'))
      assert.ok(cityHarbourLines.includes('vec2('+(b.w/2).toFixed(1)+','+(b.d/2).toFixed(1)+')'))
    }
    for(const [i,b] of buildings.entries()){
      cityBlocks.getMatrixAt(i,m);m.decompose(pos,rot,scale)
      assert.deepEqual(pos.toArray(),[b.x,b.h/2,b.z])
      assert.ok(Math.abs(scale.x-b.w)<.0001&&Math.abs(scale.z-b.d)<.0001)
      assert.equal(scale.y,b.h)
    }
  }finally{city.dispose();tex.dispose()}
})
