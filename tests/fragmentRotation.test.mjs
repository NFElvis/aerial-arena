import test from 'node:test'
import assert from 'node:assert/strict'
import {Euler,Quaternion,Vector3} from 'three'
import {applyFragmentRotation,splitAt} from '../src/fragmentRotation.ts'
const spin=[[-.52,.38,.86],[1.5,-1,3.2],[-2,1.1,-2.7],[2.7,.61,-.85]]
const local=new Quaternion(), world=new Quaternion().setFromEuler(new Euler(.81,.36,.40))
const at=(id,h,sculpt=true,body=local)=>applyFragmentRotation(new Quaternion(),body,id,splitAt+h,sculpt)
test('quiet is bit-for-bit identical, and split/seek/alias are deterministic',()=>{
  for(let id=0;id<4;id++){
    for(let i=-3;i<=600;i++){
      const age=i*.003, h=Math.max(0,age-splitAt)
      const expected=new Quaternion().setFromEuler(new Euler(...spin[id].map(s=>s*h))).premultiply(world)
      assert.deepEqual(applyFragmentRotation(new Quaternion(),world,id,age,false).toArray(),expected.toArray())
    }
    assert.deepEqual(at(id,0,true,world).toArray(),at(id,0,false,world).toArray())
    const input=world.clone()
    const snapshot=at(id,.48,true,input).toArray()
    at(id,1.85,true,input)
    assert.deepEqual(at(id,.48,true,input).toArray(),snapshot)
    assert.deepEqual(input.toArray(),world.toArray())
    assert.deepEqual(applyFragmentRotation(input,input,id,splitAt+.48,true).toArray(),snapshot)
  }
})
test('the centre tips down while the panels continue arriving on different beats, without spin or snap',t=>{
  for(let id=0;id<4;id++){
    let last=at(id,0),peak=0,peakAt=0
    for(let i=1;i<=480;i++){
      const h=i/240,q=at(id,h),step=last.angleTo(q)
      assert.ok(Math.abs(q.lengthSq()-1)<1e-12)
      assert.ok(q.angleTo(local)<2.2)
      assert.ok(step<.062, id+' '+h+' '+step)
      if(step>peak){peak=step;peakAt=h}
      last=q
    }
    t.diagnostic(`piece ${id}: peak ${(peak*240).toFixed(2)} rad/s at split+${peakAt.toFixed(3)} s`)
    assert.ok(at(id,2.8).angleTo(at(id,3.8))<.08)
  }
  // Measure the projected normal of a flat panel under an oblique look.
  // This is a lightweight silhouette proxy, not a rendered camera verdict.
  const eye=new Vector3(.38,.86,.34).normalize(), up=new Vector3(0,1,0)
  for(const h of [.425,.55,.70,.85,1.02,1.22]){
    const areas=spin.map((_,id)=>Math.abs(up.clone().applyQuaternion(at(id,h)).dot(eye)))
    assert.ok(areas.filter(a=>a>.24).length>=2)
  }
})

test('a fallen silhouette keeps its weight across an inverted or strongly banked pose',()=>{
  for(const pitch of [-1,-.4,0,.4,1])for(const bank of [0,1.36,Math.PI,-1.4]){
    const base=new Quaternion().setFromEuler(new Euler(pitch,-.37,bank,'YXZ'))
    for(const h of [.82,1.05,1.35,1.70]){
      const forward=new Vector3(0,0,-1).applyQuaternion(at(0,h,true,base))
      assert(forward.y<-.43)
    }
  }
})
