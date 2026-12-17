import test from 'node:test'
import assert from 'node:assert/strict'
import {create} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'
import {airMix} from '../src/sound.ts'
import {engineBed,motorMix,windBed} from '../src/engineAudio.ts'
import {warning} from '../src/warning.ts'
import {missiles} from '../src/catalog.ts'
import {gunIds} from '../src/catalog.ts'
import {effectRate,impactSample,impactEvents,textureSample} from '../src/impactAudio.ts'
import {flightAssets} from '../tools/flight-assets.mjs'

test('各款主武器短音各有六个不同版本，不削顶，首尾淡出，同一版本可重建',()=>{
  for(const id of gunIds){
    const seen=new Set()
    for(let i=0;i<6;i++){
      const wave=impactSample(id,i)
      assert.deepEqual(wave,impactSample(id,i))
      assert.ok(wave.length>=.1*effectRate&&wave.length<=.35*effectRate)
      assert.ok(Math.abs(wave[0])<.0001&&Math.abs(wave.at(-1))<.0001)
      const peak=Math.max(...wave.map(Math.abs))
      assert.ok(peak>.09&&peak<.33)
      seen.add(peak)
    }
    assert.equal(seen.size,6)
  }
})

test('满油门和加力的持续尖啸有限制，座舱内高频进一步降低',()=>{
  const {p:[plane]}=create(true,0,{physics:'realistic'})
  for(const speed of [185,278,320])for(const surge of [0,1]){
    const a={...plane,speed,throttle:1,surge}
    const outside=motorMix(a,false),inside=motorMix(a,true)
    assert.ok(outside.turbine<.19&&outside.turbineCutoff<2000&&outside.rush<1900)
    assert.ok(inside.turbine<outside.turbine*.55&&inside.rush<outside.rush*.6)
    assert.ok(inside.turbineCutoff<outside.turbineCutoff*.5)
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
  const pitches=jetIds.map(jet=>motorMix({...a,jet},false).spool)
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

test('高速收油风噪不随之下降，同推力加速时引擎录音转速稳定，侧滑改变左右声像',()=>{
  const {p:[plane]}=create(true,0,{physics:'realistic'})
  const idle=motorMix({...plane,speed:278,throttle:-1},false)
  const fast=motorMix({...plane,speed:278,throttle:1},false)
  const slow=motorMix({...plane,speed:142,throttle:1},false)
  assert.ok(idle.spool<fast.spool&&idle.roar<fast.roar)
  assert.equal(idle.wind,fast.wind)
  assert.equal(fast.spool,slow.spool)
  assert.ok(fast.wind>slow.wind*2&&fast.windRate>slow.windRate)
  const left=motorMix({...plane,beta:.18},false),right=motorMix({...plane,beta:-.18},false)
  assert.ok(left.windPan<0&&right.windPan===-left.windPan)
})

test('两段引擎录音有足够余量，循环的接缝落在正常的采样变化范围内',async()=>{
  const samples=await flightAssets()
  for(const [key,seconds] of [['turbine',10.8],['exhaust',2.06]]){
    const data=Buffer.from(samples[key],'base64')
    assert.equal(data.length,Math.round(14700*seconds)*2)
    let peak=0,power=0,steps=0,prev=data.readInt16LE(0)/32768
    const start=prev
    for(let i=0;i<data.length;i+=2){
      const x=data.readInt16LE(i)/32768
      peak=Math.max(peak,Math.abs(x));power+=x*x;steps+=(x-prev)**2;prev=x
    }
    const rms=Math.sqrt(2*power/data.length)
    assert.ok(rms>.14&&rms<.17&&peak<.7)
    assert.ok(Math.abs(start-prev)<3*Math.sqrt(2*steps/data.length))
  }
})

test('短音轮换且左右交替，掉帧允许少量补齐，跳转与倒带不补播',()=>{
  const rows=Array.from({length:12},(_,i)=>impactEvents('stream',i,i+1,1)[0])
  assert.equal(new Set(rows.map(row=>row.take)).size,6)
  assert.equal(new Set(rows.map(row=>row.rate)).size,12)
  assert.ok(rows.every(x=>x.rate>=.95&&x.rate<=1.05&&x.level>.88&&x.level<=1))
  assert.equal(impactEvents('pod',0,2,1).length,1)
  const pair=impactEvents('pod',0,4,6)
  assert.equal(pair.length,2)
  assert.ok(pair[0].pan*pair[1].pan<0&&pair[1].delay>0)
  assert.equal(impactEvents('stream',1,11,20).length,3)
  for(const args of [[0,17,28],[1,1,2],[2,0,-1],[1,2,0]])assert.deepEqual(impactEvents('classic',...args),[])
})

test('加力、气流、结构与受损短音各自可复现，边缘平滑且不过载',()=>{
  for(const kind of ['surge','vent','flex','panel','motor','shell','shock','contact','latch','rush']){
    const wave=textureSample(kind,2)
    assert.deepEqual(wave,textureSample(kind,2))
    assert.notDeepEqual(wave,textureSample(kind,1))
    assert.ok(Math.abs(wave[0])<.0001&&Math.abs(wave.at(-1))<.0001)
    const peak=Math.max(...wave.map(Math.abs))
    assert.ok(peak>.05&&peak<.33,kind+' '+peak)
  }
})
