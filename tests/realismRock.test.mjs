import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import * as T from 'three'
import {ground,landscapes} from '../src/terrain.ts'
import {creek} from '../src/river.ts'
import {distribute,fieldWidth,fieldHeight,limits,valleyAtlas} from '../src/realismRockDistribution.ts'
import {realismRock,rockFloor} from '../src/realismRock.ts'

for(const map of ['canyon','pillars']){
  test(map+'：碎石与林冠位置固定，保留峰体高度与河道净空',()=>{
    const before=structuredClone(landscapes[map])
    const check=()=>{
      const hash=createHash('sha256')
      let i=0
      function collect(plant){
        return (x,y,z,w,h,style,shade)=>{
          assert.ok(Number.isFinite(x+y+z+w+h+style+shade))
          assert.ok(w>0&&h>0&&shade>=0&&shade<=1)
          if(i++%151===0)assert.equal(y,ground(x,z,map))
          if(!plant){
            assert.ok(y<=.24&&h<=3.25)
          }else if(map==='pillars'&&y<1.5){
            assert.ok(Math.abs(x-creek(z))>=91)
          }
          hash.update(new Float32Array([x,y,z,w,h,style,shade]))
        }
      }
      const {rocks,plants}=distribute(map,collect(false),collect(true))
      assert.ok(rocks>1000&&rocks<=limits[map].rocks)
      assert.ok(plants>4000&&plants<=limits[map].plants)
      return hash.digest('hex')
    }
    assert.equal(check(),check())
    assert.deepEqual(landscapes[map],before)
  })
}

test('峰林：倒影采样来自原地形，接触阴影不改高度通道，不在边界绕回',()=>{
  const {pixels,stamp}=valleyAtlas('pillars')
  assert.equal(pixels.length,fieldWidth*fieldHeight*2)
  for(let j=0;j<fieldHeight;j+=195)for(let i=0;i<fieldWidth;i+=70){
    const height=ground((i+1)*4-2048,(j+1.5)*4-4608,'pillars')
    const idx=(j*fieldWidth+i)*2
    assert.equal(pixels[idx+1],Math.min(255,Math.ceil(height*255/2200)))
  }
  const center=(fieldWidth*fieldHeight/2+fieldWidth/2)*2
  const h=pixels[center+1]
  stamp(2,2,18,11,1)
  assert.ok(pixels[center]>150)
  assert.equal(pixels[center+1],h)
  stamp(-2050,2,12,14,1)
  assert.equal(pixels[(fieldWidth*fieldHeight/2+fieldWidth-1)*2],0)
})

test('其它地图与无内嵌贴图的单元测试环境继续走原有场景',()=>{
  for(const map of ['canyon','pillars','fjord','caldera','coast','city']){
    const scene=new T.Scene(),surface=new T.ShaderMaterial()
    const original=surface.fragmentShader,uniforms=surface.uniforms
    assert.equal(realismRock(map,scene,'',surface,surface),undefined)
    assert.equal(surface.fragmentShader,original)
    assert.equal(surface.uniforms,uniforms)
    assert.equal(scene.children.length,0)
    surface.dispose()
  }
})

test('赤砂和峰林的色彩及法线贴图均存在、离线可读并在预算内',async()=>{
  let bytes=0
  for(const id of ['cliff_side','rock_face_03','rock_face','aerial_rocks_04','dry_ground_rocks']){
    for(const suffix of ['','_nor']){
      const file=await readFile(new URL('../assets/realism/rock/'+id+suffix+'.webp',import.meta.url))
      assert.equal(file.toString('ascii',0,4),'RIFF')
      assert.equal(file.toString('ascii',8,12),'WEBP')
      bytes+=file.length
    }
  }
  assert.ok(bytes<=1024*1024)
})

test('赤砂只分配单通道接触场，小碎石不会越界污染另一侧',()=>{
  const {pixels,stamp}=valleyAtlas('canyon')
  assert.equal(pixels.length,fieldWidth*fieldHeight)
  const center=fieldWidth*(fieldHeight/2)+fieldWidth/2
  stamp(2,2,5,1,.7)
  assert.ok(pixels[center]>150)
  stamp(-2049,2,24,9,.95)
  assert.equal(pixels[center+fieldWidth/2-1],0)
})

test('连续切图复用材质字典；退出后迟到的贴图不能改写下一张地图',t=>{
  // This tests ownership, not canvas pixels or GPU performance. Exercise real
  // Three materials/scatter geometry with a no-op drawing context, then finish
  // texture callbacks out of order to simulate a quick switch during decode.
  const originalDocument=globalThis.document,originalTiles=globalThis.REALISM_MAP_TILES
  t.after(()=>{
    if(originalDocument===undefined)delete globalThis.document
    else globalThis.document=originalDocument
    if(originalTiles===undefined)delete globalThis.REALISM_MAP_TILES
    else globalThis.REALISM_MAP_TILES=originalTiles
  })
  const noop=()=>{}
  const context={save:noop,translate:noop,beginPath:noop,rect:noop,clip:noop,
    moveTo:noop,lineTo:noop,stroke:noop,quadraticCurveTo:noop,ellipse:noop,fill:noop,restore:noop}
  globalThis.document={createElement:()=>({getContext:()=>context})}
  globalThis.REALISM_MAP_TILES=new Proxy({},{get:(_,key)=>'data:image/webp;base64,'+String(key)})
  const queue=[]
  t.mock.method(T.TextureLoader.prototype,'load',(url,callback)=>{
    const asset=new T.Texture()
    asset.name=url.split(',')[1]
    queue.push(()=>callback(asset))
    return asset
  })
  const scene=new T.Scene()
  const land=new T.ShaderMaterial({fragmentShader:'plainLand',uniforms:{slabTex:{value:'reserved'}}})
  const floor=new T.ShaderMaterial({fragmentShader:'plainFloor',uniforms:{tm:{value:0}}})
  const u=land.uniforms,f=floor.uniforms
  let ready=0
  const load=map=>realismRock(map,scene,'',land,floor,()=>++ready)
  assert.equal(load('coast'),undefined)
  const first=load('canyon')
  assert.equal(scene.children.length,3)
  assert.equal(land.uniforms,u)
  assert.equal(floor.uniforms,f)
  assert.ok(u.slabTex.value.isDataTexture)
  const late=queue.splice(0)
  first.dispose()
  assert.equal(scene.children.length,0)
  assert.equal(u.slabTex.value,'reserved')
  const next=load('pillars')
  assert.equal(scene.children.length,2)
  const pending=u.slabTex.value
  for(const cb of late)cb()
  assert.equal(ready,0)
  assert.equal(u.slabTex.value,pending)
  for(const cb of queue.reverse())cb()
  assert.equal(ready,1)
  assert.equal(u.slabTex.value.name,'rock/rock_face')
  assert.equal(f.slabTex.value,u.slabTex.value)
  next.dispose();next.dispose()
  assert.equal(scene.children.length,0)
  assert.equal(land.fragmentShader,'plainLand')
  assert.equal(floor.fragmentShader,'plainFloor')
  assert.deepEqual(u,{slabTex:{value:'reserved'}})
  assert.deepEqual(f,{tm:{value:0}})
  land.dispose();floor.dispose()
})

test('贴地掠过时：谷底近景不再跨 84 千米长三角面，高度、面积和覆盖边界不变',()=>{
  // Repro: ?tour=canyon&route=skim&jet=wisp&quality=2&frame=541
  // Single-quad near clipping could hide every clast/shrub despite nonzero
  // instance counts. The browser check is a visual 540 → 541 → 542 sweep.
  const g=rockFloor(),p=g.getAttribute('position'),index=g.getIndex()
  g.computeBoundingBox()
  assert.deepEqual(g.boundingBox.min.toArray(),[-42000,0,-42000])
  assert.deepEqual(g.boundingBox.max.toArray(),[42000,0,42000])
  assert.ok(index.count/3<=3072)
  let area=0,near=0
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
  for(let k=0;k<index.count;k+=3){
    a.fromBufferAttribute(p,index.getX(k))
    b.fromBufferAttribute(p,index.getX(k+1))
    c.fromBufferAttribute(p,index.getX(k+2))
    const twiceArea=(b.z-a.z)*(c.x-a.x)-(b.x-a.x)*(c.z-a.z)
    assert.ok(twiceArea>0)
    area+=twiceArea*.5
    if(Math.min(a.lengthSq(),b.lengthSq(),c.lengthSq())===0){
      assert.ok(Math.max(a.length(),b.length(),c.length())<64)
      near++
    }
  }
  assert.ok(near>=4)
  assert.ok(Math.abs(area-84000**2)<1)
  g.dispose()
})
