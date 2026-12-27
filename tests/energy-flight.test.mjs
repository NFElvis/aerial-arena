import test from 'node:test'
import assert from 'node:assert/strict'
import {briefPull,loadedDrag,energyRevision} from '../src/energy.ts'
import {jetIds} from '../src/fleet.ts'
import {clone,create,step,HZ,angle,toDeg} from '../src/core.ts'
import {newCourt} from '../src/contestRules.ts'
import {matchSetup} from '../src/catalog.ts'
import {scorebook} from '../src/aceMatch.ts'
import {turnCostHint} from '../src/flightHints.ts'
import {comparisonFor} from '../src/flightComparison.ts'
import {flyTour} from '../src/tour.ts'
import {start,mouseTurn} from '../tools/envelope/measure.mjs'
import {flight,measureEnergy} from '../tools/envelope/energy.mjs'
import reference from '../docs/reports/energy-e1.json' with {type:'json'}

const flightComparison=comparisonFor(reference)
const {practiceStep,flightFor}=flight
const loaded=['wisp','orca','raven']
const close=(x,y)=>assert.ok(Math.abs(x-y)<.001,x+' vs '+y)

test('E1 · 高速短拉随真实载荷积累而消退，额外阻力只作用于原先缺这一项的三架',()=>{
  for(const jet of jetIds){
    assert.equal(briefPull(jet,203,0),0)
    assert.equal(briefPull(jet,320,1),0)
    const pull=briefPull(jet,278,0)
    assert.ok(pull>0&&pull<2)
    assert.equal(briefPull(jet,500,0),pull)
    close(briefPull(jet,278,.5),.5*pull)
    close(briefPull(jet,240.5,0),.5*pull)
    assert.equal(loadedDrag(jet,185,10),0)
    assert.equal(loadedDrag(jet,300,4.5),0)
    const drag=loadedDrag(jet,228,9)
    assert.equal(drag>0,loaded.includes(jet))
    close(loadedDrag(jet,206.5,6.75),.25*drag)
    assert.equal(loadedDrag(jet,400,20),drag)
    assert.equal(loadedDrag(jet,400,-20),drag)
  }
})

test('E1 · 直飞、加力和低速操纵与首届逐帧相同，不把鼠标行程当成速度损失',()=>{
  for(const jet of jetIds){
    for(const [v,command] of [[916,{lever:1}],[916,{lever:1,boost:true}],[550,{right:1,lever:1}]]){
      const a=start(jet,1500,v),b=clone(a)
      for(let i=0;i<3*HZ;i++){
        step(a,[command,{}])
        practiceStep(b,[command,{}])
        assert.deepEqual(a.p[0],b.p[0])
      }
    }
  }
})

test('E1 · 五机实测可再生成，高速掉头省时、出弯掉速，低速特性保留',()=>{
  const report=measureEnergy()
  assert.equal(report.revision,energyRevision)
  assert.equal(reference.revision,report.revision)
  assert.equal(reference.hz,report.hz)
  assert.equal(report.turns.length,jetIds.length*4)
  assert.equal(reference.turns.length,report.turns.length)
  for(const [i,{kmh,jet,original,trial}] of report.turns.entries()){
    const expected=reference.turns[i]
    assert.deepEqual([jet,kmh],[expected.jet,expected.kmh])
    for(const k of ['seconds','exit','heightChange']){
      close(original[k],expected.original[k]);close(trial[k],expected.trial[k])
    }
    if(kmh===550){assert.deepEqual(original,trial);continue}
    assert.ok(trial.seconds<original.seconds&&trial.exit<kmh,jet+' '+kmh)
    if(loaded.includes(jet)&&kmh===916){
      assert.ok(original.exit>kmh&&trial.exit>800&&trial.exit<880)
      assert.ok(trial.seconds<original.seconds-1)
    }
    if(kmh===1050){
      const left=mouseTurn(jet,1500,kmh,180,-1,practiceStep)
      close(left.seconds,trial.seconds);close(left.exit,trial.exit)
    }
    assert.ok(trial.heightChange>-150)
  }
  for(const sample of report.samples){
    const {jet,gain3Kmh,slow180Sec,exit180Kmh,mouseReverseTicks}=sample
    const cells=flightComparison(jet)
    assert.deepEqual(cells.map(x=>x.value),
      [Math.round(gain3Kmh),+slow180Sec.toFixed(2),Math.round(exit180Kmh),+(mouseReverseTicks/HZ).toFixed(2)])
    assert.deepEqual(cells.map(x=>x.peak),['volt','wisp','orca','raven'].map(j=>j===jet))
  }
})

test('E1 · 连续急转不掉进低速绕圈，松杆恢复，下次拉杆仍可用，接管无隐藏状态',()=>{
  for(const jet of jetIds){
    const s=start(jet,1500,1050)
    let copy
    for(let i=0;i<25*HZ;i++){
      const command={right:1,lever:1}
      practiceStep(s,[command,{}])
      const a=s.p[0]
      assert.ok(!a.stalled&&!a.lowAssist&&!a.crashed&&!a.returnTurn&&!a.returnDive)
      if(i===4*HZ)copy=clone(s)
      else if(copy)practiceStep(copy,[command,{}])
    }
    assert.deepEqual(s,copy)
    const a=s.p[0],exit=a.speed,history=a.sustained
    assert.ok(exit*3.6>600&&exit*3.6<1000,jet+' '+exit*3.6)
    assert.ok(history>.5)
    for(let i=0;i<5*HZ;i++)practiceStep(s,[{level:true,lever:1},{}])
    assert.ok(a.sustained<.1&&a.speed>exit)
    assert.ok(briefPull(jet,a.speed,a.sustained)>briefPull(jet,a.speed,history))
  }
})

test('E1 · 键盘、专家杆量和程序转向都经过试飞版，正过载能力仍受机翼损伤限制',()=>{
  for(const jet of jetIds){
    for(const cmd of [{up:1,bodyAxes:true},{up:1,manual:true},{right:1}]){
      const peak=(fn,wing=0)=>{
        const s=start(jet,1500,1050),a=s.p[0]
        a.port=wing;a.wing=wing
        let n=0
        for(let i=0;i<2*HZ;i++){fn(s,[{...cmd,lever:1},{}]);n=Math.max(n,a.normalG)}
        return n
      }
      const before=peak(step),after=peak(practiceStep)
      assert.ok(after>before&&after<14,jet+' '+JSON.stringify({cmd,before,after}))
      assert.ok(peak(practiceStep,.65)<after)
    }
  }
})

test('E1 · 训练、自由对战和试战启用，旧试飞与裁判保留原动力，比赛状态再次兜底',()=>{
  for(const clip of [undefined,'trial','energy'])assert.equal(flightFor(true,false,clip),practiceStep)
  for(const clip of ['power','handling','tracking','flaps','tour'])assert.notEqual(flightFor(true,false,clip),practiceStep)
  assert.notEqual(flightFor(false,false),practiceStep)
  assert.notEqual(flightFor(true,true),practiceStep)
  const setup=matchSetup(new URLSearchParams({jet:'orca',red_jet:'raven',map:'coast'}))
  const a=create(false,1237,setup)
  a.court=newCourt()
  const b=clone(a),live=clone(a)
  delete live.court
  for(let i=0;i<7*HZ;i++){
    const commands=[1,-1].map(right=>({lever:1,boost:i<3*HZ,right:i<3*HZ?0:right}))
    step(a,commands)
    practiceStep(b,commands)
    practiceStep(live,commands)
  }
  assert.deepEqual(a,b)
  for(const id of [0,1])assert.notEqual(live.p[id].speed,a.p[id].speed)
})

test('E1 · 变更机体或挂载后重新飞，按各自的 180° 航迹锁定读数，可从任一帧接管',()=>{
  for(const jet of jetIds){
    const setup=matchSetup(new URLSearchParams({jet,pack:'MMSSFF--'}))
    const tour=flyTour('energy',setup,practiceStep)
    const {frames,chapters,comparison,trace}=tour
    assert.equal(comparison.length,frames.length)
    assert.equal(frames[0].p[0].jet,jet)
    assert.equal(frames[0].p[0].pack,setup.blue.pack)
    assert.equal(frames[0].p[0].y,1500)
    assert.equal(frames[0].p[0].speed*3.6,916)
    let degrees=0
    for(let t=1;t<=chapters[2];t++){
      const a=frames[t-1].p[0],b=frames[t].p[0]
      degrees+=angle(Math.atan2(b.vx,-b.vz)-Math.atan2(a.vx,-a.vz))*toDeg
      assert.equal(degrees>=90,t>=chapters[1])
      assert.equal(degrees>=180,t>=chapters[2])
      assert.ok(!b.lowAssist&&!b.boosting&&!b.crashed)
    }
    assert.equal(trace.trial.length,chapters[2]+1)
    assert.ok(trace.cup.length>trace.trial.length)
    for(const [i,{x,z}] of trace.trial.entries()){
      assert.equal(x,frames[i].p[0].x);assert.equal(z,frames[i].p[0].z)
    }
    for(const track of [trace.cup,trace.trial]){
      assert.ok(Math.abs(track.at(-1).course)>=Math.PI-.01)
      assert.ok(track.every(p=>Number.isFinite(p.x+p.z+p.course)))
    }
    const old=clone(frames[chapters[2]])
    practiceStep(old,[{lever:1,level:true},{}])
    assert.deepEqual(old,frames[chapters[2]+1])
    assert.match(comparison[chapters[3]],/^新版  出弯 .+秒.+\n首届  出弯 .+秒/)
    assert.equal(comparison[chapters[3]],comparison.at(-1))
    assert.ok(frames.at(-1).p[0].speed>frames[chapters[2]].p[0].speed)
  }
})

test('E1 · 高速急转提示只在实际掉速时出现，并给地形和战损让位',()=>{
  const s=start('orca',1500,1050),a=s.p[0]
  assert.equal(turnCostHint(a,''),'')
  for(let i=0;i<2*HZ;i++)practiceStep(s,[{right:1,lever:1},{}])
  assert.equal(turnCostHint(a,''),'急转掉速 · 松杆')
  assert.equal(turnCostHint(a,'左翼受损'),'左翼受损')
  assert.equal(turnCostHint({...a,lowAssist:true},''),'')
  assert.equal(turnCostHint({...a,speedRate:1},''),'')
  for(let i=0;i<2*HZ;i++)practiceStep(s,[{level:true,lever:1},{}])
  assert.equal(turnCostHint(a,''),'')
})

test('E1 · 训练版王牌战绩单独存，旧战绩仍可查',()=>{
  const saved=new Map()
  const make=rev=>scorebook((k,v)=>saved.get(k)??v,(k,v)=>!!saved.set(k,v),rev)
  const run={challenge:'needle',pilots:['user','needle']}
  make().award({...run},0)
  const book=make(energyRevision)
  assert.equal(book.score('needle').wins,0)
  assert.equal(book.previous('needle').wins,1)
  book.award({...run},1)
  assert.equal(make(energyRevision).score('needle').losses,1)
  assert.equal(make().score('needle').losses,0)
})
