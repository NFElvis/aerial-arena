import test from 'node:test'
import assert from 'node:assert/strict'
import {create} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'
import {airMix} from '../src/sound.ts'
import {engineBed,motorMix,windBed} from '../src/engineAudio.ts'
import {warning} from '../src/warning.ts'
import {missiles} from '../src/catalog.ts'

test('提示按当前座位和回放帧分级，短暂掠过、结束和自由练习不会误报',()=>{
  const s=create(false,1237,{physics:'realistic'}),[,b]=s.p
  const stage=()=>warning(s,0).stage
  b.lock=2
  assert.equal(stage(),'clear')
  b.lock=Math.ceil(missiles[b.missile].lock/2)
  assert.equal(stage(),'building')
  assert.equal(warning(s,1).stage,'clear')
  b.lock=missiles[b.missile].lock
  const before=structuredClone(s)
  assert.equal(stage(),'locked')
  b.lock=0;b.flight=28;b.nearest=1200
  assert.equal(stage(),'incoming')
  const far=warning(s,0).amount
  b.nearest=80
  assert.ok(warning(s,0).amount>far)
  b.diverted=true
  assert.equal(stage(),'clear')
  assert.equal(warning(before,0).stage,'locked')
  assert.equal(warning({...before,free:true},0).stage,'clear')
  assert.equal(warning({...before,winner:1},0).stage,'clear')
})

test('独立随机声床可重建，双声道有区别，五个机型音调、机翼负载及来去声像跟随当前快照',()=>{
  for(const render of [engineBed,windBed]){
    const a=render(32000,0),b=render(32000,1)
    assert.deepEqual(a,render(32000,0))
    assert.notDeepEqual(a.slice(0,16),b.slice(0,16))
    assert.ok(a.every(x=>Math.abs(x)<1))
    assert.ok(Math.abs(a[0]-a.at(-1))<.00001)
  }
  const s=create(false,1237,{physics:'realistic'}),[a,b]=s.p
  const pitches=jetIds.map(jet=>motorMix({...a,jet},false).pitch)
  assert.equal(new Set(pitches).size,jetIds.length)
  assert.ok(motorMix({...a,port:.8},true).buffetPan<0)
  assert.ok(motorMix({...a,starboard:.8},true).buffetPan>0)
  const cold=motorMix(a,false),hot=motorMix({...a,surge:1},false)
  assert.ok(hot.heat>cold.heat&&hot.burner>cold.burner)
  assert.ok(motorMix({...a,surge:1},true).heat<hot.heat)
  Object.assign(a,{x:0,y:740,z:0,vx:0,vy:0,vz:0,yaw:0})
  Object.assign(b,{x:35,y:740,z:100,vx:0,vy:0,vz:-340})
  const before=structuredClone(s),incoming=airMix(s,0)
  assert.deepEqual(s,before)
  b.z=-100
  const leaving=airMix(s,0)
  assert.ok(incoming.pan>0&&incoming.flyby>0&&incoming.flybyRate>leaving.flybyRate)
  s.free=true;assert.equal(airMix(s,0).flyby,0)
})
