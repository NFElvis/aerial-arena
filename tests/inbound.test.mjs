import test from 'node:test'
import assert from 'node:assert/strict'
import {clone,step,sense} from '../src/core.ts'
import {comparison,examples} from '../src/compare.ts'
import {blend,runPace,runs,inbound} from '../src/inbound.ts'
import {defenseCue,bearing} from '../src/threatHud.ts'
import {warning,warningBand} from '../src/warning.ts'
import {defensePoint} from '../src/chapters.ts'
import {specials,secondBeat} from '../src/payload.ts'
import {contestView} from '../src/contestView.ts'
import {passMix} from '../src/sound.ts'

test('六种挂载各有速度和起步节奏，实测巡航段逐步位移与整备说明匹配',()=>{
  assert.equal(new Set(specials.map(k=>runs[k].pace)).size,6)
  for(const id of specials){
    const film=comparison(id).turn,{wind,pace,ticks}=runs[id]
    const first=film[1].projectiles[0]
    assert.equal(first.remaining,ticks)
    const track=film.slice(1,wind+12).map(f=>f.projectiles.find(p=>p.id===first.id))
    for(let t=1;t<track.length;t++){
      const a=track[t-1],b=track[t]
      const d=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
      assert.ok(Math.abs(d-runPace(first,t))<1e-8)
      if(t>=wind+5)assert.ok(Math.abs(d-pace)<1e-8)
    }
  }
  const sample=id=>runPace(comparison(id).turn[1].projectiles[0],19)
  assert.ok(sample('swift')>sample('horizon'))
  assert.equal(blend(-1),0)
  assert.equal(blend(1.2),1)
})

test('迎头、斜向和尾追在三种来向上都能复算，变化只来自真实指令',()=>{
  for(const approach of ['head','cross','tail']){
    for(const id of specials){
      const f=comparison(id,approach)
      assert.ok(f.turnAt>0&&f.turnAt<f.flareAt&&f.flareAt<f.lateAt)
      for(const k of examples){
        assert.equal(f[k].length,f.turn.length)
        assert.deepEqual(f[k][f.turnAt],f.turn[f.turnAt])
      }
      assert.equal(f.turn[1].projectiles[0].card,id)
      assert.ok(f.turn.at(-1).p[0].life<100)
      assert.equal(f.straight.at(-1).p[0].life,100)
    }
  }
})

test('同距离不同来向触发时机不同，双发按最紧迫的来弹报数，首枚飞离不再抢提示',()=>{
  const front=comparison('standard','head').turn,tail=comparison('standard').turn
  const closest=frames=>frames.find(f=>f.p[1].nearest>0&&f.p[1].nearest<820)
  assert.ok(inbound(closest(front),0).time<inbound(closest(tail),0).time)
  const f=comparison('twin').straight
  const pair=f[1+secondBeat]
  const report=contestView(sense(pair,0))
  assert.equal(report.incomingType,'twin')
  assert.equal(report.incomingCount,2)
  assert.equal(inbound(pair,1),undefined)
  assert.ok(Number.isFinite(report.incomingTime))
  const passed=f.find(s=>s.projectiles.some(p=>p.passed)&&inbound(s,0)?.count===1)
  assert.equal(inbound(passed,0).piece.beat,2)
  const clear=f.find(s=>s.projectiles.some(p=>p.passed&&p.beat===2))
  assert.equal(warning(clear,0).stage,'clear')
  const v=contestView(sense(clear,0))
  assert.deepEqual([v.incoming,v.incomingCount,v.incomingType,v.incomingTime,v.incomingRange],[false,0,null,null,null])
})

test('诱饵留在旧航迹，回放分支独立，可重获，飞越后不复追',()=>{
  const film=comparison('standard')
  const copy=clone(film.straight[film.flareAt+1]),before=structuredClone(copy)
  const restart=clone(copy)
  for(let j=0;j<8;j++)step(restart,[{right:-1},{}])
  assert.deepEqual(before,copy)
  assert.deepEqual(restart.projectiles[0].echo,copy.projectiles[0].echo)
  const early=clone(film.turn[18])
  for(let j=0;j<60;j++)step(early,[{flare:j===0},{}])
  assert.equal(early.projectiles[0].lured,true)
  assert.equal(early.projectiles[0].echo,undefined)
  while(early.p[1].flight)step(early,[{},{}])
  assert.equal(early.p[0].life,66)
  const passes=film.straight.map(s=>s.projectiles[0]).filter(p=>p?.passed)
  assert.ok(passes.length>1)
  assert.ok(passes.every(p=>p.dx===passes[0].dx&&p.dy===passes[0].dy&&p.dz===passes[0].dz))
})

test('中段变向、合适时机释放、紧迫三段提示，尊重改键和冷却',()=>{
  const life=comparison('standard').turn[1].p[0]
  assert.deepEqual([2,1.1,.6,.2].map(t=>warningBand(t)),['far','turn','break','close'])
  assert.equal(defenseCue(life,.73,'G',false,'horizon'),'变向')
  assert.equal(defenseCue(life,.6,'G',false,'horizon'),'G 诱饵')
  assert.equal(defenseCue(life,1.6,'G',false,'nova'),'变向')
  assert.equal(defenseCue(life,.6,'U',false),'U 诱饵')
  assert.equal(defenseCue(life,.6,'U',true),'诱饵时机')
  assert.equal(defenseCue({...life,flares:0},.6,'U',false),'诱饵用尽')
  assert.match(defenseCue({...life,flareCD:180},.55,'U',false),/3.0/)
  assert.equal(defenseCue({...life,flareAge:0},.6,'U',false),'已释放')
  assert.ok(bearing(0,0,600)>0&&bearing(0,0,-600)<0)
  assert.equal(Math.abs(bearing(200,0,-120)),0)
  assert.ok(Math.abs(bearing(-200,0,-120))>3)
})

test('跟准星提示晚 15 帧操作，六种试飞都给出逃生机会。长空迎头时等红弧才拉起已经太迟',()=>{
  // Use the displayed warning phases, not the pre-planned film's commands.
  function fly(opening,ignoreTurn){
    const s=clone(opening)
    let pull=Infinity,pulse=Infinity
    while(s.p[1].flight||s.p[1].salvo){
      const danger=inbound(s,0)
      if(danger){
        const phase=warningBand(danger.time,danger.piece.card)
        if(!ignoreTurn&&phase==='turn')pull=Math.min(pull,s.tick+15)
        if(phase==='break'&&pulse===Infinity){
          pulse=s.tick+15
          pull=Math.min(pull,pulse)
        }
      }
      const turning=s.tick>=pull
      step(s,[{up:turning?1:0,bodyAxes:turning,flare:s.tick===pulse},{}])
    }
    assert.ok(Number.isFinite(pulse)&&s.p[0].flares===1)
    return s.p[0].life
  }
  for(const approach of ['head','tail','cross'])for(const id of specials){
    const start=comparison(id,approach).turn[1]
    assert.equal(fly(start,false),100,id+' '+approach)
    if(id==='horizon'&&approach==='head')assert.ok(fly(start,true)<100)
  }
})

test('战报防御重飞锁定真正打中本机的一批。按叠羽首拍定位，严守接管界线',()=>{
  const f=comparison('twin')
  const spot=defensePoint(f.turn,0,0)
  assert.deepEqual(spot,{at:1,seat:0,name:'叠羽',hit:153})
  assert.equal(defensePoint(f.turn,60,0).at,60)
  assert.equal(defensePoint(f.turn,0,1),undefined)
  assert.equal(defensePoint(f.straight,0,null),undefined)
  assert.equal(defensePoint(f.turn.map(s=>({...s,court:{}})),0,0),undefined)
  assert.equal(defensePoint(comparison('nova').firstPulse,0,0).name,'碎云')
})

test('近失掠过声只跟随本帧和防守席，远处静音，反向拖动不留余响',()=>{
  const film=comparison('standard').straight
  const frame=film.find(s=>s.p[1].nearest>260&&s.p[1].nearest<310)
  assert.ok(passMix(frame,0).volume>0)
  assert.equal(passMix(frame,1).volume,0)
  assert.equal(passMix(film[1],0).volume,0)
  assert.equal(passMix(film.at(-1),0).volume,0)
})
