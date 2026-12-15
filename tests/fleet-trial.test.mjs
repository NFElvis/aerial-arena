import test from 'node:test'
import assert from 'node:assert/strict'
import {airframes} from '../src/airdata.ts'
import {fleet,jetIds} from '../src/fleet.ts'
import {clone,step} from '../src/core.ts'
import {installTrial,trialSet,trialSets} from '../src/fleetTrial.ts'
import {blindView,drawJet,readGuesses} from '../src/blindTrial.ts'
import {start,manualRoll,reverse,mouseTurn,topSpeed,sprint,pull} from '../tools/envelope/measure.mjs'
import {cross,gates,race} from '../tools/envelope/island.mjs'

test('试案仅显式开启，连续换组不叠加，隼影飞行和接管快照不变',()=>{
  for(const invalid of [null,undefined,'','C','a,b','constructor','original'])assert.equal(trialSet(invalid),'original')
  assert.equal(trialSet('a'),'A')
  assert.equal(trialSet('B'),'B')
  const original=structuredClone({fleet,airframes})
  const run=()=>{
    const s=start('falcon',1000,900)
    for(let i=0;i<150;i++)step(s,[{manual:true,right:i<55?1:-1,up:.42,lever:1},{}])
    return s
  }
  const reference=run()
  try{
    for(const set of ['B','A','B','original']){
      installTrial(set)
      assert.deepEqual(run(),reference)
      assert.deepEqual(fleet.falcon,original.fleet.falcon)
      assert.deepEqual(airframes.falcon,original.airframes.falcon)
      if(set==='A')assert.equal(airframes.volt.thrust,original.airframes.volt.thrust)
      const live=start('raven',1000,666)
      for(let i=0;i<30;i++)step(live,[{manual:true,right:1},{}])
      const branch=clone(live)
      for(let i=0;i<80;i++)for(const s of [live,branch])step(s,[{manual:true,right:-1,up:.5},{}])
      assert.deepEqual(live,branch)
    }
    assert.deepEqual({fleet,airframes},original)
  }finally{installTrial('original')}
})

test('同输入下逐电加速快但压弯掉速，飞萤低速切弯，苍鲸稳重，逆翎手动反打最快',()=>{
  const stock=mouseTurn('volt',1000,666,180)
  try{
    for(const set of ['A','B']){
      installTrial(set)
      const rows=jetIds.map(jet=>({
        jet,top:topSpeed(jet,1000),gain:sprint(jet,1000,666).gain,
        exit:mouseTurn(jet,1000,666,180).exit,slow:mouseTurn(jet,1000,450,180).seconds,
        roll:manualRoll(jet,1000,666).seconds,reverse:reverse(jet,1000,666),
        mouse:reverse(jet,1000,666,1,true)
      }))
      const ranked=k=>rows.slice().sort((a,b)=>a[k]-b[k]).map(r=>r.jet)
      for(const k of ['top','gain'])assert.equal(ranked(k).at(-1),'volt')
      assert.equal(ranked('exit')[0],'volt')
      assert.ok(rows.find(r=>r.jet==='volt').exit<Math.min(stock.exit,666))
      assert.equal(ranked('slow')[0],'wisp')
      assert.equal(pull('wisp',1000,550),0)
      for(const k of ['reverse','roll']){
        assert.equal(ranked(k)[0],'raven')
        assert.equal(ranked(k).at(-1),'orca')
      }
      if(set==='B')assert.equal(ranked('mouse')[0],'raven')
      for(const r of rows)assert.equal(reverse(r.jet,1000,666,-1,true),r.mouse)
    }
  }finally{installTrial('original')}
})

test('原版和两组试案都能逐环复飞，漏环、倒穿不能计分',()=>{
  const g=gates[0],before=g.center.clone().addScaledVector(g.normal,-3),after=g.center.clone().addScaledVector(g.normal,1)
  assert.equal(gates.length,13)
  assert.ok(g.center.equals(gates.at(-1).center))
  assert.equal(cross(after,before,g),null)
  assert.ok(Math.abs(cross(before,after,g).fraction-.75)<1e-9)
  const side=g.normal.clone().cross(g.center).normalize().multiplyScalar(g.radius+1)
  assert.equal(cross(before.add(side),after.add(side),g).inside,false)
  try{
    for(const set of trialSets){
      installTrial(set)
      for(const jet of jetIds){
        const times=race(jet,'shift')
        assert.equal(times.length,13)
        assert.equal(times[0],0)
        assert.ok(times.every((t,i)=>!i||t>times[i-1]))
      }
    }
  }finally{installTrial('original')}
})

test('盲飞抽样覆盖全体，可以连抽同一架，替身只影响显示，猜测记录容忍坏数据',()=>{
  assert.deepEqual(jetIds.map((_,i)=>drawJet(()=>(i+.5)/jetIds.length)),jetIds)
  assert.equal(drawJet(()=>.99),drawJet(()=>.99))
  for(const jet of jetIds){
    const s=start(jet,1000,666),before=clone(s)
    const display=blindView(s)
    assert.deepEqual(display.p[0],{...s.p[0],jet:'falcon'})
    assert.deepEqual(s,before)
  }
  const guess={actual:'raven',guess:null,set:'A',date:'2026-12-15'}
  assert.deepEqual(readGuesses('oops'),[])
  assert.deepEqual(readGuesses(JSON.stringify([null,guess,{...guess,actual:'unknown'}])),[guess])
  assert.equal(readGuesses(JSON.stringify(Array(201).fill(guess))).length,200)
})
