import assert from 'node:assert/strict'
import test from 'node:test'
import {buildEngine,loadEngine,settings} from '../../tools/raid/train.mjs'
import {pilotView} from '../../tools/raid/pilot.mjs'
import {frameOf} from '../../src/projectiles.ts'
import {Vector3} from 'three'
import {X39_Muzzle,X39_Salvo} from '../../src/raid/aceModel39Layout.ts'
const engine=await loadEngine(await buildEngine())
const {config}=await settings(['--rules','R3','--seed','7100','--team','2'])
function range(mode,d=1800){
  const s=engine.createRaid(config),a=s.p[0]
  s.p.forEach((p,j)=>Object.assign(p,{y:2200,x:j===2?650:0,z:j===2?300:j===1?-d:0,vx:0,vy:0,vz:-194,yaw:0,pitch:0,spin:0,bank:0,speed:194,clouded:false}))
  s.target[0]=1
  if(mode==='sun'){s.phase.index=1;a.stage=2}
  a.powerUnit={ready:2,lance:0,sun:0,salvo:0,[mode]:1}
  return s
}
const next=s=>engine.stepRaid(s,[{},{},{}])
for(const [kind,ammo] of [['salvo',6],['lance',3],['sun',0]]){
  test('R3 独立武备 · '+kind+' 的预警、出舱、库存和实际射击',()=>{
    const s=range(kind),a=s.p[0]
    const events=[],times=[]
    let active=0
    for(let i=0;i<210&&!s.winner;i++){
      next(s)
      for(const e of s.events)if(e.weapon===kind&&['warning','launch'].includes(e.type)){
        events.push(e)
        if(e.type==='warning'){
          assert.equal(e.target,1)
          const o=pilotView(engine.senseRaid(s,1))
          assert.deepEqual(o.warning,{kind,ticks:e.value})
          assert.equal(pilotView(engine.senseRaid(s,2)).warning,undefined)
          assert.equal(o.warning.aim,undefined)
        }
      }
      const r=a.arsenal
      if(r&&r.age>=r.charge)active++
      for(const q of s.projectiles)if(q.born===s.tick&&q.special===kind){
        const station=kind==='lance'?X39_Muzzle:X39_Salvo[q.rail]
        const p=new Vector3(...station).applyQuaternion(frameOf(a)).add(a)
        assert.ok(p.distanceTo(q)<1e-5)
        times.push(s.tick)
      }
    }
    assert.equal(events.length,2)
    assert.equal(events[1].tick-events[0].tick,events[0].value)
    assert.ok(active>0)
    assert.equal(times.length,ammo)
    if(ammo)assert.equal(times.at(-1)-times[0],(ammo-1)*(kind==='lance'?6:7))
    assert.equal(a.powerUnit[kind],0)
  })
}
test('R3 · 蓄能时破坏雷达会中断攻击，已发出的弹不消失',()=>{
  for(const time of [14,76]){
    const s=range('salvo')
    for(let i=0;i<time;i++)next(s)
    const n=s.projectiles.length
    s.p[0].modules.radar.disabled=true
    next(s)
    assert.equal(s.p[0].arsenal,undefined)
    assert.equal(s.projectiles.length,n)
    if(time<58)assert.equal(n,0)
    else assert.ok(n>0&&n<6)
  }
})
test('R3 · 锁定后改变航线，贯星不会跟着目标瞬移',()=>{
  const s=range('lance')
  for(let i=0;i<60;i++)next(s)
  const now=s.p[0].arsenal
  assert.ok(now.age>now.charge-24)
  const aim=[...now.aim]
  s.p[1].x+=510
  for(let i=0;i<21;i++)next(s)
  assert.deepEqual(s.p[0].arsenal.aim,aim)
  for(let i=0;i<65;i++)next(s)
  assert.equal(s.p[1].life,100)
})
test('R3 · 回放跳转保留预警、弹群与独立飞行状态，换版本必须拒绝',()=>{
  const s=engine.createRaid(config),rec=new engine.Recorder(config),saved=[]
  while(s.tick<2320&&!s.winner){
    engine.stepRaid(s);rec.append(s)
    const a=s.p[0]
    if((a.arsenal?.age===28||a.arsenal?.age===a.arsenal?.charge+3||a.tactics.mode&&s.tick%120===0))
      saved.push([s.tick,structuredClone([a.arsenal,a.tactics,a.powerUnit,s.radio])])
  }
  assert.ok(saved.length)
  const tape=rec.finish(s),film=new engine.Projection(tape)
  assert.equal(tape.format,'AA-R3');assert.ok(film.index())
  for(const [tick,snap] of saved.reverse()){
    const state=film.seek(tick),a=state.p[0]
    assert.deepEqual([a.arsenal,a.tactics,a.powerUnit,state.radio],snap)
  }
  assert.throws(()=>new engine.Projection({...tape,format:'AA-R2'}))
})
