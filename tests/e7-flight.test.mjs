import test from 'node:test'
import assert from 'node:assert/strict'
import {jetIds} from '../src/fleet.ts'
import {wings,spans} from '../src/planform.ts'
import {defaultPack} from '../src/payload.ts'
import {create,step,HZ,clone} from '../src/core.ts'
import {matchSetup} from '../src/catalog.ts'
import {massOf,inertiaOf,pressure,loadEnvelope,dragParts,wingArea} from '../src/e2/model.ts'
import {aircraft,rollAuthority} from '../src/e7/aircraft.ts'
import {energyTour} from '../src/energyTour.ts'
import {e7Step as fly,e6Step as old,e7For,e6For} from '../tools/envelope/physical.mjs'
import {start,halfTurn} from '../tools/envelope/e2-bench.mjs'
import {pedal} from '../tools/envelope/e5-bench.mjs'
import {profile,loadedRoll} from '../tools/envelope/e7-bench.mjs'
import report from '../docs/reports/energy-e7.json' with {type:'json'}
import {flightComparison} from '../src/flightComparison.ts'
import {weaponLedger,weaponTable} from '../src/weaponReport.ts'

test('E7 · 外翼取自可见剖面，外挂展向位置影响滚转惯量，损伤仍损失升力',()=>{
  for(const jet of jetIds){
    const p=aircraft[jet],a=start(jet,666,1500,defaultPack,fly).p[0]
    assert.equal(p.span,2*wings[jet].at(-1)[0])
    assert.equal(p.sweep<0,jet==='raven')
    assert.equal(wingArea(a),p.area)
    assert.ok(wingArea({...a,wing:.5})<p.area)
    const inner={...a,stock:'------MM'},outer={...a,stock:'MM------'}
    assert.equal(massOf(inner),massOf(outer))
    const delta=inertiaOf(outer)[0]-inertiaOf(inner)[0]
    const expected=184*(spans[jet][3]**2-spans[jet][0]**2)
    assert.ok(Math.abs(delta-expected)<1e-8)
    assert.ok(loadEnvelope({...a,stock:'RRRRLLLL'}).limit<=loadEnvelope(a).limit)
    const drag=lift=>dragParts(a,.6,lift,0,0).induced
    assert.ok(drag(1.4)>4*drag(.7))
  }
})
test('E7 · 逆翎在接近失速时保留外翼舵效，超限仍失速，高动压下收载',()=>{
  const a=start('raven',450,1500,defaultPack,fly).p[0],q=pressure(a.y,a.speed)
  const p=aircraft.raven
  assert.ok(rollAuthority(a,p.critical,q)>.9*rollAuthority(a,0,q))
  assert.ok(rollAuthority(a,p.critical*1.7,q)<.25*rollAuthority(a,0,q))
  assert.ok(loadEnvelope({...a,speed:380}).limit<loadEnvelope({...a,speed:260}).limit)
  for(const sign of [-1,1]){
    const pull=loadedRoll('raven',.43,sign,fly)
    assert.ok(pull.alpha>18&&pull.angle>58)
    assert.equal(pull.stall,0)
    assert.ok(loadedRoll('raven',.43,sign,old).stall>0)
    assert.ok(loadedRoll('raven',.85,sign,fly).stall>0)
  }
})

test('E7 · 五机在实飞中兑现各自取舍，名片与机动曲线同源，高速左右半圈无失速',()=>{
  assert.equal(report.revision,fly.revision)
  const best=(key,sign)=>[...report.samples].sort((a,b)=>sign*(a[key]-b[key]))[0].jet
  assert.equal(best('gain3Kmh',-1),'volt')
  assert.equal(best('levelTopKmh',-1),'volt')
  assert.equal(best('slow180Sec',1),'wisp')
  assert.equal(best('stallKmh',1),'wisp')
  assert.equal(best('exit180Kmh',-1),'orca')
  assert.equal(best('mouseReverseTicks',1),'raven')
  for(const row of report.samples){
    const jet=row.jet
    assert.deepEqual(row,profile(jet))
    assert.ok(Math.abs(row.circle.measured-row.sustainRate)<.015)
    assert.deepEqual(flightComparison(jet).map(x=>x.value),[Math.round(row.gain3Kmh),+row.slow180Sec.toFixed(2),
      Math.round(row.exit180Kmh),+(row.mouseReverseTicks/HZ).toFixed(2)])
    for(const {kmh,now} of row.gates){
      const left=halfTurn(jet,kmh,1500,-1,defaultPack,fly,true)
      assert.equal(left.sec,now.sec)
      assert.equal(left.quarter,now.quarter)
      for(const turn of [now,left])assert.ok(turn.stalled===0&&Math.abs(turn.deltaHeight)<10&&turn.energyChange<0)
    }
    for(const kmh of [450,916,1250])for(const sign of [-1,1])
      assert.ok(pedal({jet,kmh,sign},fly).drop<.15)
    assert.ok(row.flaps[1].now.mean>row.flaps[1].clean.mean+.45)
  }
})

test('E7 · 旧裁判和经典独立，急转比较 E6，接管仍可复演，星弦统计秒数',()=>{
  const cup=e6For(true,true)
  assert.equal(e7For(false,false),cup)
  assert.equal(e7For(true,true),cup)
  assert.equal(e7For(true,false,'tracking'),cup)
  const original=create(false,100,matchSetup()),other=clone(original)
  for(let t=0;t<120;t++){
    const actions=[{up:.3,fire:t<60},{right:.7}]
    step(original,actions)
    cup(other,actions)
  }
  assert.deepEqual(other,original)
  assert.equal(e7For(true,false),fly)
  assert.equal(fly.comparison,old)
  const tour=energyTour(matchSetup(),fly),i=tour.chapters[3]
  assert.match(tour.comparison[HZ],/^E7 .*\nE6 /)
  const next=clone(tour.frames[i])
  fly(next,[{level:true,lever:1},{}])
  assert.deepEqual(next,tour.frames[i+1])
  const s=fly.create(true,8,matchSetup(new URLSearchParams('gun=laser&pack=MMSSNNFF')))
  const log=weaponLedger(s)
  for(let t=0;t<60;t++){
    const before=clone(s)
    fly(s,[{fire:true},{}])
    log.record(s,before)
  }
  assert.match(weaponTable(log.sides,false),/1\.00 秒/)
  assert.equal(create(true,0,matchSetup()).p[0].flightModel,undefined)
})
