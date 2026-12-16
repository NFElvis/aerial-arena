import {test} from 'node:test'
import assert from 'node:assert/strict'
import {waterline} from '../src/realismWater.ts'

// The same size and world span as createWorld's relief atlas.
const n=704, pitch=24000/n
function atlas(height){
  const relief=Float32Array.from({length:n*n},(_,i)=>height(i%n,Math.floor(i/n)))
  const keep=relief.slice()
  const depth=new Uint8Array(n*n*4)
  for(let i=0;i<depth.length;i++)depth[i]=(i*37+19)&255
  waterline(depth,relief,n)
  assert.deepEqual(relief,keep)
  for(let i=0;i<depth.length;i++)if(i%4!==3&&depth[i]!==((i*37+19)&255))
    assert.fail('shoreline bake changed a depth, visibility or occlusion channel')
  return (x,y)=>320-384*depth[(y*n+x)*4+3]/255
}

test('海岸距离沿真实零等高线延伸，保留原有海床、光照、遮蔽和地形',()=>{
  const straight=atlas((x,y)=>(x-340.25)*(y<n/2?5:74))
  for(const y of [100,600]){
    for(let x=331;x<=342;x++){
      const expected=Math.min(320,Math.max(-64,(340.25-x)*pitch))
      assert.ok(Math.abs(straight(x,y)-expected)<.76)
    }
  }
  assert.equal(straight(0,0),320)
  assert.equal(straight(n-1,0),-64)
})
test('孤礁、狭窄水道和纹理边界不向相邻行串色',()=>{
  const c=327
  const s=atlas((x,y)=>(x===c&&y===c)||(x===c+2&&y===c)||(x===n-1&&y===122)?1:-1)
  assert.ok(s(c,c)<0&&s(c+1,c)>0&&s(c+2,c)<0)
  assert.ok(s(c+1,c)===s(c,c-1))
  assert.equal(s(0,123),320)
  assert.ok(s(n-1,122)<0&&s(n-2,122)>0)
  for(let j=1;j<11;j++)assert.equal(s(c-j,c),s(c,c+j))
})
test('整片深水保持干净，重复烘焙不会累加上一张地图的岸线',()=>{
  const relief=new Float32Array(n*n).fill(31)
  const depth=new Uint8Array(n*n*4)
  waterline(depth,relief,n)
  assert.equal(depth[3],255)
  relief.fill(-90)
  waterline(depth,relief,n)
  for(let i=3;i<depth.length;i+=4)if(depth[i])assert.fail('open sea should be outside the surf zone')
})

// Coastal breakup uses the signed-distance gradient as the outward-facing
// direction. In narrow channels neighbouring shores must face opposite ways.
test('水道相对两岸的距离坡向朝向水域，水道中心不是第三条岸线',()=>{
  const left=326.3,right=336.7
  const g=atlas((x,y)=>Math.max(left-x,x-right)*(y<n/2?5:61))
  for(const y of [70,550]){
    const dd=x=>g(x+1,y)-g(x-1,y)
    assert.ok(dd(329)>1.9*pitch)
    assert.ok(dd(334)<-1.9*pitch)
    assert.ok(g(331,y)>g(328,y)+2.75*pitch)
    assert.ok(g(332,y)>g(335,y)+2.75*pitch)
    assert.ok(Math.abs(g(331,y)-g(332,y))<1.51)
    assert.ok(Math.abs(g(331,y+1)-g(331,y-1))<1.51)
  }
})
