import test from 'node:test'
import assert from 'node:assert/strict'
import { BufferGeometry, Float32BufferAttribute } from 'three'
import {buildSeamGlow,paintSeamSmoke,seamHeat,updateSeamGlow} from '../src/lastLight.ts'

test('seam heat stays inside a real fold, is deterministic and is absent in quiet mode',()=>{
  const mk=()=>new BufferGeometry()
  const geom=mk()
  assert.equal(buildSeamGlow(geom,0,1),undefined)
  const raw=[-.5,0,4.3,.6,0,4.4,0,.3,4.8]
  geom.setAttribute('position',new Float32BufferAttribute([...raw,2.6,0,5.0,4,0,5,2.9,1,5.9],3))
  const glow=buildSeamGlow(geom,0,1)
  assert.ok(glow)
  assert.ok(glow.source.local.x<.1&&glow.source.local.z>4.3)
  let inset=glow.mesh.geometry.getAttribute('position')
  const a=[raw.slice(0,3),raw.slice(3,6),raw.slice(6,9)]
  for(let i=0;i<3;i++){
    const f=[.83,.51,.75][i]
    for(let j=0;j<3;j++)assert.ok(Math.abs(inset.array[3*i+j]-((1-f)*(a[0][j]+a[1][j]+a[2][j])/3+f*a[i][j]))<1e-6)
  }
  for(const p of [0,3])for(let i=0;i<1500;i++){
    const h=i/1000,b=seamHeat(h,p,false)
    assert.ok(b>=0&&b<=.8)
    assert.equal(seamHeat(h,p,true),0)
    assert.ok(Math.abs(b-seamHeat(h+.001,p,false))<.02)
  }
  assert.ok(seamHeat(.24,3,false)>seamHeat(.24,0,false))
  assert.ok(seamHeat(.93,0,false)>0&&seamHeat(.93,3,false)===0)
  updateSeamGlow(glow,.47,true);assert.ok(glow.mesh.visible)
  updateSeamGlow(glow,.02,true);assert.ok(!glow.mesh.visible)
  updateSeamGlow(glow,.47,false);assert.ok(!glow.mesh.visible)
  const draw=(t,quiet=false,sources=[glow.source,{...glow.source,part:3}])=>{
    const samples=[]
    paintSeamSmoke(sources,t,.105,1,quiet,(source,when,p,tangent)=>{
      p.copy(source.local).addScalar(when);tangent.copy(source.tangent)
    },(p,d,r,g,b,a,f,theta)=>samples.push([...p.toArray(),d,r,g,b,a,f,theta]),(_p,w,l)=>Math.min(w,l*45),()=>0.4)
    return samples
  }
  assert.equal(draw(.103).length,0)
  assert.equal(draw(.8,true).length,0)
  assert.equal(draw(.8,false,[]).length,0)
  assert.equal(draw(2).length,0)
  const capture=draw(.62)
  assert.ok(capture.length>0&&capture.length<=3)
  draw(.902);assert.deepEqual(draw(.62),capture)
})
