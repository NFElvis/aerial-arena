import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,PerspectiveCamera,Scene} from 'three'
import {Effects} from '../src/effects.ts'
import {create} from '../src/core.ts'
import {breakupMedium,filmPuffs,residualHeat,separationHeat} from '../src/finaleAtmosphere.ts'

const frame=Object.freeze({x:0,y:900,z:0,vx:106,vy:-4,vz:70,map:'coast',crashed:false})
function frameAt(plane,time,seed=17){
  const out=[]
  filmPuffs(plane,time,seed,new Vector3(),(p,...appearance)=>out.push([...p.toArray(),...appearance]))
  return out
}
test('terminal ash is a bounded stateless reconstruction across forward and backward seeks',()=>{
  const atContact=frameAt(frame,.38)
  assert.ok(atContact.length>30)
  assert.ok(frameAt(frame,1.18).length>30)
  assert.deepEqual(frameAt(frame,0),[])
  assert.deepEqual(frameAt(frame,.38),atContact)
  assert.notDeepEqual(frameAt(frame,.38,24),atContact)
  for(const t of [.0001,.1,.2,.45,1,2,3.75,4.99,5.001]){
    const particles=frameAt(frame,t)
    assert.ok(particles.length<=56)
    for(const puff of particles){
      const [x,y,z,width,r,g,b,a]=puff
      assert.ok([x,y,z,width,r,g,b,a].every(Number.isFinite))
      assert.ok(width>0&&width<70&&a>=0&&a<=.5)
    }
  }
})
test('open water gets cold spray, dry wash dust, and an airborne loss does not acquire surface effects',()=>{
  const sea={...frame,x:0,z:0,y:2,crashed:true}
  assert.equal(breakupMedium(sea),'spray')
  assert.equal(breakupMedium({...sea,x:470,z:-1680}),'dust')
  assert.equal(breakupMedium({...sea,map:'canyon'}),'dust')
  assert.equal(breakupMedium({...sea,crashed:false}),'air')
  assert.equal(breakupMedium({...sea,y:290}),'dust')
  const spray=frameAt(sea,.7)
  assert.ok(spray.every(([,y,,,r,g,b])=>y>=1&&b>g&&g>r))
  const dust=frameAt({...sea,map:'canyon'},.7)
  assert.ok(dust.every(([,,,,r,g,b])=>r>g&&g>b))
})
test('residual illumination fades without an unbounded or repeated flash',()=>{
  assert.equal(residualHeat(0),0)
  assert.ok(residualHeat(.057)>.90)
  assert.ok(residualHeat(.2)<residualHeat(.15))
  assert.equal(residualHeat(.34),0)
  assert.equal(residualHeat(3),0)
  assert.equal(separationHeat(0),0)
  assert.ok(separationHeat(.22)>.3&&separationHeat(.22)<.55)
  assert.equal(separationHeat(.78),0)
})

test('cinematic breakup draws fewer embers while preserving both aircraft and frame-deterministic fog',()=>{
  const state=create(),fx=new Effects(new Scene()),cam=new PerspectiveCamera()
  for(const plane of state.p)plane.life=0
  const saved=structuredClone(state)
  const shot=(time)=>{
    fx.draw(state,[state],cam,720,time,0,0,undefined,true)
    return {
      matrix:fx.embers.instanceMatrix.array.slice(0,fx.embers.count*16),
      fog:fx.fog.xyz.slice(0,fx.fog.geom.drawRange.count*3)
    }
  }
  const after=shot(.33)
  assert.equal(fx.embers.count,108)
  assert.ok(after.fog.length>0&&after.fog.every(Number.isFinite))
  assert.ok(after.matrix.every(Number.isFinite))
  assert.notDeepEqual(after.matrix.slice(0,54*16),after.matrix.slice(54*16))
  assert.notDeepEqual(shot(.91),after)
  assert.deepEqual(shot(.33),after)
  assert.deepEqual(shot(0).matrix,new Float32Array(0))
  assert.equal(fx.embers.visible,false)
  assert.deepEqual(state,saved)
})
