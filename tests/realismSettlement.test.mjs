import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {harbour,roof} from '../src/victoria/blocks.ts'
import {ground} from '../src/terrain.ts'
import {sun} from '../src/weather.ts'
import {harbourAtlas,atlasPitch,atlasSize} from '../src/harbourCrown.ts'
import {brokenIce} from '../src/realismFjord.ts'
import {settlement} from '../src/realismSettlement.ts'

test('维港街图按完整旋转楼群投影，山侧路段和灯带有独立层，主航道没有平铺地砖',()=>{
  const {houses,landmarks}=harbour()
  const texture=harbourAtlas()
  const {width,height,data}=texture.image
  assert.equal(width,atlasSize)
  const value=(x,z,k)=>{
    const i=Math.floor(x/atlasPitch+width/2),j=Math.floor(z/atlasPitch+height/2)
    return data[(j*width+i)*4+k]
  }
  for(const b of houses){
    assert.ok(value(b.x,b.z,0)>192)
    assert.ok(value(b.x,b.z,3)*2>=b.h-1)
  }
  assert.ok(landmarks.some(b=>value(b.x,b.z,3)>200))
  let road=0,lit=0
  for(let j=0;j<data.length;j+=4){
    if(data[j+1])road++
    if(data[j+2])lit++
  }
  assert.ok(road>30000&&lit>30000)
  for(let i=0;i<4;i++)assert.equal(value(0,0,i),0)
  texture.dispose()
})

test('维港的码头、靠泊渡轮和观景轮由实体高度约束，河心与太平山净空无假楼',()=>{
  const {waterfrontSites}=harbour()
  assert.ok(waterfrontSites.length>=30)
  for(const b of waterfrontSites){
    assert.ok(roof(b.x,b.z)>=b.h-.5,b.name)
    if(b.kind===31)assert.equal(ground(b.x,b.z,'city'),0)
  }
  for(const p of [[0,0],[0,1000],[1765,2625]])assert.equal(roof(...p),0)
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
  assert.ok(scene.children[0].children.some(mesh=>mesh.count===harbour().houses.length))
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
