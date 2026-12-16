import test from 'node:test'
import assert from 'node:assert/strict'
import {burnPatches} from '../src/finaleBurn.ts'
import {jetIds} from '../src/fleet.ts'
const frame=(jet,side,at,limit=10,quiet=false)=>{
  const rows=[]
  burnPatches(jet,side,at,limit,837,quiet,(...p)=>rows.push(p))
  return rows
}
test('cinematic burn is asymmetric at the right airframe and absolute in replay time',()=>{
  for(const jet of jetIds){
    const face=frame(jet,-1,.657)
    assert.ok(face.length>18&&face.length<52)
    assert.ok(face.every(row=>row.every(Number.isFinite)&&row[1]<0&&row[5]>=0&&row[5]<1))
    assert.ok(face.every(row=>row[7]>=0&&row[7]<1))
    assert.ok(face.some(row=>Math.abs(row[0]/.0042-Math.round(row[0]/.0042))>.05))
    const other=frame(jet,1,.657)
    assert.deepEqual(other,face.map(([t,x,...rest])=>[t,-x,...rest]))
    assert.notDeepEqual(frame(jet,-1,.429),face)
    assert.deepEqual(frame(jet,-1,.657),face)
    assert.deepEqual(frame(jet,-1,1.5,1.3),[])
  }
})
test('reduced motion retains recognition without stochastic flashing',()=>{
  const normal=frame('falcon',1,.539),quiet=frame('falcon',1,.539,10,true)
  assert.deepEqual(normal.map(r=>r.slice(0,5)),quiet.map(r=>r.slice(0,5)))
  assert.ok(quiet.every((r)=>r[5]<.72&&r[6]<.326))
  assert.notDeepEqual(normal,quiet)
})

test('only the cinematic descent uses the torn flame material and fewer additive lights',async()=>{
  const {Scene,PerspectiveCamera}=await import('three')
  const {create}=await import('../src/core.ts')
  const {aftermath,screenMatch}=await import('../src/aftermath.ts')
  const {Effects}=await import('../src/effects.ts')
  const s=create(),cam=new PerspectiveCamera(),fx=new Effects(new Scene())
  s.p[0].life=0;s.p[0].engine=.94;s.winner=1
  const paths=aftermath(s)
  assert.equal(paths[0].kind,'burn')
  const age=.55,render=(cinematic)=>fx.draw(screenMatch(s,paths,age),[s],cam,720,age,0,0,paths,cinematic)
  const flames=()=>fx.fog.film.slice(0,fx.fog.geom.drawRange.count).filter(i=>i>=2&&i<3).length
  render(false)
  const original=fx.light.geom.drawRange.count
  assert.equal(flames(),0)
  render(true)
  assert.ok(flames()>12)
  assert.ok(fx.light.geom.drawRange.count<original*.5)
  render(false)
  assert.equal(flames(),0)
})
