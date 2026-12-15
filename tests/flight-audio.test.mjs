import test from 'node:test'
import assert from 'node:assert/strict'
import {create} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'
import {airMix} from '../src/sound.ts'
import {engineBed,motorMix,windBed} from '../src/engineAudio.ts'
import {warning} from '../src/warning.ts'
import {missiles} from '../src/catalog.ts'
import {gunIds} from '../src/catalog.ts'
import {effectRate,impactSample} from '../src/impactAudio.ts'

test('五种短促音效各有四个不同版本，不削顶，首尾淡出，同一版本可重建',()=>{
  for(const id of gunIds){
    const seen=new Set()
    for(let i=0;i<4;i++){
      const wave=impactSample(id,i)
      assert.deepEqual(wave,impactSample(id,i))
      assert.ok(wave.length>=.1*effectRate&&wave.length<=.35*effectRate)
      assert.ok(Math.abs(wave[0])<.0001&&Math.abs(wave.at(-1))<.0001)
      const peak=Math.max(...wave.map(Math.abs))
      assert.ok(peak>.09&&peak<.33)
      seen.add(peak)
    }
    assert.equal(seen.size,4)
  }
})

test('满油门和加力的持续尖啸有限制，座舱内高频进一步降低',()=>{
  const {p:[plane]}=create(true,0,{physics:'realistic'})
  for(const speed of [185,278,320])for(const surge of [0,1]){
    const a={...plane,speed,throttle:1,surge}
    const outside=motorMix(a,false),inside=motorMix(a,true)
    assert.ok(outside.whistle<.01&&outside.rush<1900)
    assert.ok(inside.whistle<outside.whistle*.5&&inside.rush<outside.rush*.5)
  }
})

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
