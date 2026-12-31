import test from 'node:test'
import assert from 'node:assert/strict'
import {buildEngine,loadEngine,settings,play} from '../../tools/raid/train.mjs'
import {pilotView} from '../../tools/raid/pilot.mjs'
import {readFileSync} from 'node:fs'
import {beginExercise,observeExercise,exerciseReport,exerciseToast} from '../../src/raid/exercise.ts'
import {counterPilot} from '../../src/raid/counterPlan.ts'
import {reviewLoss} from '../../src/raid/briefing.ts'
import {lessons,lessonStart,lessonEnd,lessonControl,matchesLesson} from '../../src/raid/lessons.ts'
const engine=await loadEngine(await buildEngine())
const {createRaid,stepRaid,senseRaid,Projection,Recorder}=engine
const setup=async (n,boss='elite',more=[])=>settings(['--rules','R12','--seed','3214106','--team',String(n),'--boss',boss,...more])
const state=async(n=1,boss='elite')=>createRaid((await setup(n,boss)).config)
function place(p,x,y,z,v,yaw=0){
  Object.assign(p,{x,y,z,vx:-Math.sin(yaw)*v,vy:0,vz:-Math.cos(yaw)*v,speed:v,
    yaw,pitch:0,bank:0,throttle:.7,lever:.7})
}
async function tracking(boss='elite',n=1,gap=738){
  const s=await state(n,boss),[a,b,c]=s.p
  place(a,0,1920,0,199)
  place(b,0,1920,-gap,199)
  if(c)place(c,2450,2250,-2220,190)
  a.stage=2;a.sweep=.55
  a.powerUnit.ready=9000
  s.tick=1799;s.phase={index:1,since:1080,merge:893}
  stepRaid(s,s.p.map(()=>({thrust:.7})))
  return s
}

test('R12 · 双方各一到三架都沿用原编队飞行与可见信息，不启用王牌执行机构',async()=>{
  for(const n of [1,2,3])for(const m of [1,2,3]){
    const {config}=await setup(n,'spar',['--red',String(m),'--seconds','2'])
    const a=createRaid(config),b=createRaid({...config,rules:'R11'}),rec=new Recorder(config)
    while(!a.winner){stepRaid(a);stepRaid(b);rec.append(a)}
    assert.deepEqual(a.p,b.p)
    assert.deepEqual(a.actions,b.actions)
    assert.equal(a.p.length,n+m)
    assert.ok(!a.p.some(x=>x.drive||x.talon))
    const tape=rec.finish(a),p=new Projection(tape)
    assert.ok(p.index());assert.equal(p.state.winner,b.winner)
    assert.throws(()=>new Projection({...tape,format:'AA-R11'}))
    assert.equal(pilotView(senseRaid(a,1),'R12').mode,'battle')
  }
})

test('R12 · 两档三种人数的装甲机况、机炮、挂架和余弹开局不变',async()=>{
  for(const boss of ['ace','elite'])for(const n of [1,2,3]){
    const s=await state(n,boss),old=createRaid({...s.config,rules:'R11'})
    const {drive,...same}=s.p[0]
    assert.ok(drive)
    assert.deepEqual(same,old.p[0])
    assert.deepEqual(s.p.slice(1),old.p.slice(1))
    assert.equal(s.p[0].life,(boss==='elite'?[172,238,288]:[154,209,252])[n-1])
  }
})

test('R12 · 高速斜掠有起势、持续推力、热间隔与速度代价，无瞬移或直接摆头',async()=>{
  const s=await tracking('elite',1,1740),[a]=s.p
  place(a,0,1920,0,261)
  const b=structuredClone(s),events=[]
  let bend=0,kick=0,peak=0,distance=0
  for(let k=0;k<180;k++){
    const {x,y,z}=a
    stepRaid(s,[{vector:15},{thrust:1}]);stepRaid(b,[{thrust:1},{thrust:1}])
    distance+=Math.hypot(a.x-x,a.y-y,a.z-z)
    assert.ok(Math.hypot(a.x-x,a.y-y,a.z-z)<7)
    if(k===0){
      const v=pilotView(senseRaid(s,1),'R12')
      assert.equal(v.boss.maneuver.phase,'load')
      assert.equal(a.drive.kick,0)
    }
    if(a.drive.bend>0)bend++
    if(a.drive.kick>0)kick++
    peak=Math.max(peak,a.speed)
    events.push(...s.events.filter(e=>e.detail==='斜掠突进'))
  }
  assert.equal(events.length,1)
  assert.ok(bend>=53&&kick>=53&&peak>303&&distance>800)
  assert.ok(a.drive.ready>s.tick&&a.boost<b.p[0].boost)
  assert.equal(a.tactics.mode,0);assert.equal(a.drive.kick,0)
})

test('R12 · 喷口、受创失稳与能量不足均能阻止或中止回锋',async()=>{
  for(const cause of ['module','stun','energy']){
    const s=await tracking('elite',1,1610),[a]=s.p
    for(let i=0;i<43;i++)stepRaid(s,[{vector:16},{}])
    assert.ok(a.drive.bend>0)
    if(cause==='module')a.modules.vector.disabled=true
    if(cause==='stun')a.moduleStun=36
    if(cause==='energy')a.boost=0
    stepRaid(s,[{vector:16},{}])
    assert.equal(a.vectorBurn,0);assert.equal(a.tactics.extraMoment,0)
    assert.equal(a.drive.bend,0);assert.equal(a.drive.kick,0)
    assert.equal(a.drive.yaw,0);assert.equal(a.drive.leg,'release')
    for(let k=0;k<15;k++)stepRaid(s,[{vector:16},{}])
    assert.equal(a.drive.spent,1)
  }
})

test('R12 · 尾后速度差决定是否反咬，有交叉射界就保留能量',async()=>{
  for(const [closing,pair,expectCobra] of [[0,false,false],[51,false,false],[79,false,true],[79,true,false]]){
    const {config}=await setup(pair?2:1,'elite',['--kit1','raven:laser:RRRRSSFF:comet'])
    const s=createRaid({...config,seed:7304457}),[a,b,c]=s.p
    place(a,0,1920,0,178)
    place(b,23,1920,237,178+closing,Math.atan2(23,237))
    if(pair)place(c,665,1902,253,202,Math.atan2(665,253))
    s.tick=1799;s.phase={index:1,since:1190,merge:996};a.stage=2;a.sweep=.55
    stepRaid(s,s.p.map(()=>({thrust:.7})))
    assert.equal(s.tracks[1].sight?.tick,s.tick)
    if(pair)assert.equal(s.tracks[2].sight?.tick,s.tick)
    stepRaid(s,[undefined,{thrust:1},{}])
    assert.equal(a.tactics.mode===13,expectCobra,'closing='+closing+' pair='+pair)
    assert.equal(s.phase.six.action,expectCobra?'cobra':'break')
    for(let n=0;n<17;n++)stepRaid(s,[undefined,{thrust:1},{}])
    assert.equal(a.tactics.mode===13,expectCobra)
    if(!pair&&!expectCobra)assert.ok(a.tactics.mode>=16)
  }
})

test('R12 · 普通第三幕只有保住近距射界才续攻，掉速和大角度横切仍会收招',async()=>{
  const s=await tracking('ace',2),a=s.p[0]
  s.phase={index:2,since:s.tick-1199,merge:996}
  a.stage=3;a.tactics.mode=0;a.tactics.last=16
  a.drive.swept=s.tick-18;a.drive.ready=s.tick+120
  const view=senseRaid(s,0),held={right:.15,up:.09,thrust:.48,fire:true}
  const response=off=>counterPilot(s,{...view,target:{...view.target,range:668,right:off,up:0},
    targetId:1,visible:true,clearance:1500,terrainAhead:120,edge:2660,obstacleAhead:false},{...held})
  assert.notEqual(response(.4).right,held.right)
  s.phase.since--
  assert.equal(response(.4).right,held.right)
  assert.notEqual(response(.9).right,held.right)
  a.drive.leg='release';a.drive.swept=undefined
  assert.equal(response(.4).right,held.right)
  assert.equal(response(.9).manual,true)
  a.speed=128
  assert.equal(response(.4).manual,true)
})

test('R12 · 练习按实际射击和本机命中记分，有预警却未开炮时不报闪避成功',async()=>{
  const s=await state(2)
  s.tick=lessons.talon.at
  const a=beginExercise('talon',s)
  s.events=[{actor:0,target:1,type:'burst',weapon:'talon'},{actor:1,target:0,type:'hit',value:11}]
  s.tick=a.end
  assert.ok(observeExercise(a,s))
  assert.equal(a.damage,0)
  assert.match(exerciseToast(a),/未开火/)
  s.tick=a.start
  const b=beginExercise('talon',s)
  s.tick+=39
  s.events=[{actor:0,target:2,type:'burst',weapon:'talon'},{actor:2,target:0,type:'hit',value:9}]
  assert.ok(!observeExercise(b,s))
  s.p[2].life-=11;s.tick=b.end
  s.events=[{actor:0,target:2,type:'hit',weapon:'talon',value:11}]
  assert.ok(observeExercise(b,s))
  assert.match(exerciseReport(b,s.tick,a),/鹞击中弹.*自损 11.*对敌 9.*上次.*自损 0/)
  s.tick++;s.p[2].life-=19
  assert.ok(!observeExercise(b,s))
  assert.equal(b.loss,11);assert.equal(b.hits,1)
})

test('R12 · 战报按接管座位找出局原因，不把队友、误伤与撞地混为一谈',async()=>{
  const s=await state(2)
  const record=[{type:'kill',tick:1212,actor:0,target:1,weapon:'talon'},
    {type:'crash',tick:1648,actor:2,target:2,detail:'触地'}]
  assert.equal(reviewLoss(s,record,2).cause,'触地')
  assert.equal(reviewLoss(s,record,1).cause,'鹞击短扫')
  assert.equal(reviewLoss(s,[{...record[0],actor:2}]).cause,'友机误击')
  assert.equal(reviewLoss(s,[{...record[0],target:0}]),undefined)
  assert.equal(reviewLoss({...s,network:{}},record),undefined)
  delete s.p[0].drive
  assert.equal(reviewLoss(s,record),undefined)
})

test('R12 · 鹞击对同一目标逐轮预转，每次最多六发，保留原威力与公开警报',async()=>{
  for(const boss of ['ace','elite']){
    const s=await tracking(boss,2),[a]=s.p
    const warnings=[],bursts=[],powers=[]
    a.modules.radar.disabled=true
    for(let k=0;k<180&&!s.winner;k++){
      stepRaid(s,[{fire:true},{},{}])
      for(const q of s.projectiles)if(!q.owner&&q.born===s.tick&&q.special==='talon')powers.push(q.power)
      for(const e of s.events){
        if(e.weapon!=='talon')continue
        if(e.type==='warning'){
          const v=pilotView(senseRaid(s,1),'R12')
          assert.equal(v.warning.kind,'talon')
          assert.equal(v.boss.talon.ticks,boss==='elite'?39:54)
          assert.equal(pilotView(senseRaid(s,2),'R12').warning?.kind,undefined)
          warnings.push(e)
        }
        if(e.type==='burst'){
          assert.ok(e.value>0&&e.value<=6)
          const w=warnings.at(-1)
          assert.equal(w.target,e.target)
          assert.ok(e.tick-w.tick>=w.value)
          bursts.push(e)
        }
      }
    }
    assert.ok(bursts.length>=2&&bursts.length<=warnings.length)
    assert.ok(bursts[1].tick-bursts[0].tick>=60)
    assert.ok(powers.length>=6&&powers.every(n=>n===(boss==='elite'?11:9)))
  }
})

test('R12 · 起手与攻击意图只认目视，丢失视野、换目标、普通战不泄漏瞄准解算',async()=>{
  const s=await tracking('elite',2)
  const pair=structuredClone(s)
  for(const w of [s,pair]){
    w.tracks[2].sight=null;w.tracks[2].clouded=true;w.p[2].clouded=true
  }
  place(pair.p[2],120,2150,270,269,2)
  stepRaid(s,[undefined,{fire:true},{boost:true}])
  stepRaid(pair,[undefined,{thrust:-1},{fire:true}])
  assert.deepEqual(s.actions[0],pair.actions[0])
  assert.deepEqual(s.p[0].drive,pair.p[0].drive)
  const a=s.p[0]
  assert.ok(a.talon)
  const switched=structuredClone(s)
  switched.target[0]=2
  stepRaid(switched,[{fire:true},{},{}])
  assert.notEqual(switched.p[0].talon?.id,1)
  // Clearing sight history alone does not obstruct a clear live view.
  s.tracks[1].sight=null;s.tracks[1].clouded=true;s.p[1].clouded=true
  const v=pilotView(senseRaid(s,1),'R12')
  assert.equal(v.visible,false);assert.equal(v.boss.talon,undefined);assert.equal(v.boss.maneuver,undefined)
  stepRaid(s,[{fire:true},{},{}])
  assert.equal(a.talon,undefined)
})

test('R12 · 真实程序、回放、反复跳转及接管前缀保持同样的攻击窗口',async()=>{
  const {config,pilots}=await setup(2,'elite',['--all','examples/raid/flight.js','--seconds','36',
    '--kit1','falcon:heavy:RRMMSSFF:comet','--kit2','volt:classic:MMMMSSLB'])
  const {tape}=await play(engine,config,pilots,true)
  assert.equal(tape.format,'AA-R12')
  const p=new Projection(tape)
  assert.ok(p.index())
  for(const id of ['surge','hook','talon','shoulder']){
    const mark=lessons[id]
    assert.ok(p.events.some(e=>matchesLesson(e,mark)))
    const at=lessonControl(id,p.events)
    const target=p.seek(at)
    assert.ok(target.p[mark.seat].life)
    const orig=structuredClone(target.p[0])
    p.seek(710);p.seek(1440)
    assert.deepEqual(p.seek(at).p[0],orig)
  }
  const hook=p.seek(lessons.hook.at+118).p[0]
  assert.ok(hook.alpha>1.37&&hook.drive.leg==='point')
})

if(process.env.AA_R1_CHECK_DIST)test('R12 · 全七段试炼绑定本版实战与存活机位，开场和结束可复算',()=>{
  const doc=readFileSync('dist/raid-r12/index.html','utf8')
  const films=JSON.parse(doc.match(/id="reels">(.+?)<\/script>/)[1])
  const cache=new Map()
  for(const [k,l] of Object.entries(lessons)){
    const tape=films[l.reel],p=cache.get(l.reel)??new Projection(tape)
    if(!cache.has(l.reel))assert.ok(p.index())
    cache.set(l.reel,p)
    assert.equal(tape.format,'AA-R12')
    assert.ok(p.events.some(e=>matchesLesson(e,l)))
    const start=lessonControl(k,p.events)
    assert.ok(start>lessonStart(k)&&lessonEnd(k)<tape.ticks)
    assert.ok(p.seek(start).p[l.seat].life>0)
    assert.ok(!p.seek(start).winner)
  }
})
