import {test} from 'node:test'
import assert from 'node:assert/strict'
import {HZ,clone,create,sense,step} from '../src/core.ts'
import {inSight,lastContact,recordSight,sightRange} from '../src/sight.ts'
import {cloudDensity,cloudClarity,climateBands,coverage} from '../src/weather.ts'
import {followVisible} from '../src/controls.ts'

function pair(width=2200,physics='realistic'){
  const s=create(false,0,{map:'coast',physics}),[a,b]=s.p
  Object.assign(a,{x:2760-width/2,y:1420,z:-1100})
  Object.assign(b,{x:2760+width/2,y:1420,z:-1100})
  return s
}
test('云层沿用画面中的风和高度，云上、云下与近距离擦肩仍可见',()=>{
  const s=pair(),[a,b]=s.p
  const d=cloudDensity('coast',2760,1420,-1100,0)
  assert.ok(d>.8)
  const [x,z]=climateBands.coast.wind
  assert.equal(cloudDensity('coast',2760+x*37,1420,-1100+z*37,37),d)
  for(const y of [900,2350])
    assert.equal(cloudClarity('coast',{...a,y},{...b,y},0,sightRange),1)
  assert.equal(cloudClarity('coast',a,b,0,sightRange),0)
  assert.equal(cloudClarity('coast',b,a,0,sightRange),0)
  const near=pair(800)
  assert.equal(cloudClarity('coast',...near.p,0,sightRange),1)
})
test('云内从清楚到模糊有多级变化，双方观察一致，单独进云不会立即消失',()=>{
  let before=1
  for(const width of [1000,1200,1250,1400]){
    const s=pair(width)
    recordSight(s)
    assert.ok(s.clarity>0&&s.clarity<before)
    assert.ok(sense(s,0).visible&&sense(s,1).visible)
    assert.ok(Math.abs(s.clarity-cloudClarity('coast',s.p[1],s.p[0],0,sightRange))<1e-8)
    before=s.clarity
  }
})
test('六图云底各异，高空沙漠薄云、低空峡湾云幕与火山高耸云团有实质区别',()=>{
  const maps=Object.keys(climateBands)
  assert.equal(new Set(maps.map(map=>climateBands[map].base)).size,6)
  assert.ok(climateBands.caldera.depth>3*climateBands.canyon.depth)
  const area=map=>coverage(map).filter(x=>x>115).length
  assert.ok(area('fjord')>area('canyon')*2)
  assert.ok(area('caldera')>area('pillars'))
})
test('薄云边缘不反复闪烁，进入厚云时双方同时失去实时视野，重见后从新位置开始',()=>{
  const s=pair(1400),[a,b]=s.p
  recordSight(s)
  assert.ok(inSight(a,b))
  const last=clone(s)
  a.x-=420;b.x+=420;s.tick++
  recordSight(s)
  for(const i of [0,1]){
    const seen=sense(s,i)
    assert.equal(seen.visible,false)
    assert.equal(seen.locked,false)
    assert.equal(seen.other.x,null)
    assert.equal(seen.other.life,100)
    assert.equal(seen.lastSeen.x,last.p[1-i].x)
    assert.equal(followVisible(s.p[i],s.p[1-i]),undefined)
  }
  a.x+=420;b.x-=420;s.tick++
  recordSight(s)
  assert.equal(inSight(a,b),false)
  a.x-=420;b.x+=420
  s.tick=4*HZ+1;recordSight(s)
  assert.equal(lastContact(s,0),null)
  b.x=a.x+128;s.tick++
  recordSight(s)
  assert.ok(sense(s,0).visible&&sense(s,1).visible)
  assert.equal(s.sight.since,s.tick)
})
test('云内接管保持原样，换座和额外读取不会推进天气，经典旧局保留原来的视野',()=>{
  const old=pair(2200,'classic')
  recordSight(old)
  assert.ok(inSight(...old.p))
  const s=pair()
  recordSight(s)
  assert.ok(s.p.every(p=>p.clouded))
  const branch=clone(s)
  for(let i=0;i<2*HZ;i++){
    sense(branch,1);sense(branch,0)
    step(s,[{},{}]);step(branch,[{},{}])
  }
  assert.deepEqual(s,branch)
})
