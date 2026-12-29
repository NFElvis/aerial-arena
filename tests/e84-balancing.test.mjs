import assert from 'node:assert/strict'
import test from 'node:test'
import {HZ,clone,ahead,position} from '../src/core.ts'
import {e8Step as live,e7Step as old} from '../tools/envelope/physical.mjs'
import {travel,outlet} from '../src/projectiles.ts'
import {strideOf,residualRun} from '../src/e8/rounds.ts'
import {heavyStride,stream,secondTwin,runs} from '../src/e8/weapons.ts'
import {previewFrame} from '../src/lead.ts'
import {muzzle} from '../src/gunMount.ts'
import {setRange} from '../src/e6/range.ts'

function start(gun,fly=live){
  const blue={jet:'falcon',gun,pack:'PPFF----',missile:'standard'}
  const s=fly.create(true,782,{map:'coast',physics:'realistic',blue})
  return s
}
function shoot(s,fly=live,pod=false){
  fly(s,[{lever:.3,fire:true,pod},{}])
  return s.projectiles.find(p=>p.born===s.tick&&p.gun===s.p[0].gun)
}

test('E8.4 · 猎隼前四发保持轴线，长按散布可恢复，吊舱计数不会改变主炮模式',()=>{
  for(const fly of [old,live]){
    const s=start('classic',fly),pair=clone(s)
    let count=0,widest=0
    for(let t=0;t<49;t++){
      const p=shoot(s,fly),q=shoot(pair,fly,true)
      if(!p)continue
      count++
      const bore=ahead(s.p[0])
      const offset=Math.hypot(p.dx-bore.x,p.dy-bore.y,p.dz-bore.z)
      assert.deepEqual([p.dx,p.dy,p.dz],[q.dx,q.dy,q.dz])
      if(count<=4||fly===old)assert.ok(offset<1e-7)
      widest=Math.max(widest,offset)
    }
    assert.equal(count,13)
    assert.equal(widest>.0005,fly===live)
    const copy=clone(s)
    for(let t=0;t<24;t++)for(const m of [copy,s])fly(m,[{},{}])
    assert.equal(residualRun(s.p[0],s.tick),0)
    const first=shoot(s,fly)
    shoot(copy,fly)
    assert.deepEqual(copy,s)
    const bore=ahead(s.p[0])
    assert.ok(Math.hypot(first.dx-bore.x,first.dy-bore.y,first.dz-bore.z)<1e-7)
  }
})

test('E8.4 · 雷鸣实弹、玩家提前量和过往版本各自使用相同弹速',()=>{
  for(const fly of [old,live]){
    const s=start('heavy',fly),[a,b]=s.p
    const speed=fly===live?heavyStride:travel.heavy
    assert.equal(strideOf(a,'heavy'),speed)
    Object.assign(b,{x:a.x,y:a.y,z:a.z-700,vx:110,vy:0,vz:0,clouded:false})
    const origin=fly===live?muzzle(a):outlet(a,0,a.gun),dir=previewFrame(a,b).sub(position(a)).normalize()
    const dt=(origin.z-b.z)/(-dir.z*speed*HZ)
    assert.ok(Math.abs(origin.x+dir.x*speed*HZ*dt-b.x-b.vx*dt)<.02)
    assert.equal(shoot(s,fly).pace,speed)
    assert.equal(a.cd,44)
  }
  assert.ok(heavyStride>travel.heavy&&heavyStride<travel.classic)
})

test('E8.4 · 流光短扫松开有余转且额外冷却，过热时仍须等完整冷却周期',()=>{
  const s=start('stream'),a=s.p[0]
  for(let i=0;i<24;i++)shoot(s)
  const heat=a.heat,spin=a.spinUp
  live(s,[{},{}])
  assert.ok(a.heat<heat-.68&&a.spinUp<spin&&a.spinUp>spin-.65)
  for(let i=0;i<100&&!a.overheat;i++)shoot(s)
  assert.equal(a.overheat,stream.pause)
  for(let t=1;t<stream.pause;t++)assert.equal(shoot(s),undefined)
  assert.ok(shoot(s))
})

test('E8.4 · 双轨仍同帧离架，两个追踪参数不同，两枚仍能同时被同一波诱饵带走',()=>{
  assert.notEqual(secondTwin.lead,runs.twin.lead)
  assert.ok(secondTwin.hold>0&&runs.twin.hold>0)
  const blue={gun:'classic',jet:'falcon',pack:'DDFF----',missile:'twin'}
  const s=live.create(false,714,{physics:'realistic',map:'coast',blue,red:blue})
  setRange(s,'trail',live.trim)
  for(let i=0;i<36;i++)live(s,[{lever:.26,missile:true},{lever:.26}])
  assert.equal(s.projectiles.length,2)
  assert.deepEqual(s.projectiles.map(p=>p.born),[36,36])
  for(let i=0;i<12;i++)live(s,[{lever:.26},{lever:.26,flare:i===6}])
  assert.equal(s.projectiles.length,2)
  assert.ok(s.projectiles.every(p=>p.lured))
})

test('E8.4 · 双岚仍为三对一轮，0.6 秒后补按能起射，松开只完成已打出的这一轮',()=>{
  for(const fly of [old,live]){
    const s=start('classic',fly),a=s.p[0],events=[]
    for(let tick=1;tick<=55;tick++){
      const before=a.podShots
      fly(s,[{fire:tick===1||tick===37,pod:true},{}])
      if(a.podShots>before)events.push(tick)
    }
    assert.deepEqual(events,fly===live?[1,4,7,37,40,43]:[1,4,7])
    assert.equal(a.spareAmmo,72-2*events.length)
  }
})
