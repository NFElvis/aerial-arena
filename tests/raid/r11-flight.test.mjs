import test from 'node:test'
import assert from 'node:assert/strict'
import {settings,play,buildEngine,loadEngine} from '../../tools/raid/train.mjs'
import {pilotView,readCommand} from '../../tools/raid/pilot.mjs'
const e=await loadEngine(await buildEngine())
const opt=async (blue,red,extra=[])=>settings(['--rules','R11','--seed','41077','--team',String(blue),...(red?['--red',String(red)]:[]),...extra])
const sample='examples/raid/flight.js'
for(const blue of [1,2,3])for(const red of [1,2,3]){
  test('R11 · 同一通用程序双向 '+blue+' 对 '+red+' 逐席观察、飞行与复算',async()=>{
    const args=['--seconds','9']
    for(let i=1;i<=blue;i++)args.push('--pilot'+i,sample)
    for(let i=1;i<=red;i++)args.push('--redPilot'+i,sample)
    const {config,pilots}=await opt(blue,red,args)
    const s=e.createRaid(config)
    assert.equal(s.p.length,blue+red)
    for(const [i,p] of s.p.entries()){
      const v=pilotView(e.senseRaid(s,i),'R11'),all=s.sides[i]===1?blue:red
      assert.equal(v.teamSize,all)
      assert.equal(v.allies.length,all-1)
      assert.equal(v.enemies.length,s.p.length-all)
      assert.deepEqual(v.enemies.map(b=>b.id),[0,4,5].slice(0,s.p.length-all))
      assert.deepEqual([v.id,...v.allies.map(m=>m.id)].sort(),[1,2,3].slice(0,all))
      assert.equal(v.side,s.sides[i]?'blue':'red')
      assert.equal(v.mode,'battle');assert.equal(p.aceMark,undefined)
    }
    const {row,tape}=await play(e,config,pilots,true)
    assert.equal(tape.format,'AA-R11')
    assert.equal(row.planes.length,blue+red)
    assert.ok(row.planes.every(p=>p.usage?.calls>0))
    const projection=new e.Projection(tape);assert.ok(projection.index())
    projection.seek(120);projection.seek(row.ticks)
  })
}
test('R11 · 队内电台不串线，红队长机是 0 号物理席，指令与切换锁定互相独立',async()=>{
  const {config}=await opt(2,3),s=e.createRaid(config)
  const a={intent:'cover',tag:'蓝队'},b={intent:'flank',tag:'红队'}
  s.p[1].lock=99
  e.stepRaid(s,[{radio:b,order:'split'},{radio:a,order:'cover',targetId:5},{},{},{}])
  const get=i=>pilotView(e.senseRaid(s,i),'R11')
  assert.equal(get(2).allies[0].radio.tag,'蓝队');assert.equal(get(3).allies[0].radio.tag,'红队')
  assert.equal(get(2).order,'cover');assert.equal(get(3).order,'split')
  assert.equal(get(1).targetId,5);assert.equal(s.target[1],4)
  assert.ok(s.p[1].lock<2)
  s.p[4].life=0;e.stepRaid(s,[])
  assert.notEqual(s.target[1],4);assert.equal(s.winner,null)
  assert.throws(()=>readCommand('{"targetId":1}',e.senseRaid(s,2),'R11'))
  assert.throws(()=>readCommand('{"order":"cover"}',e.senseRaid(s,2),'R11'))
})
test('R11 · 目标隐藏，队友共享仅作导航；离开视线不泄漏即时运动',async()=>{
  const {config}=await opt(2,1),s=e.createRaid(config)
  s.p[1].x+=20000
  e.stepRaid(s,[{},{},{}])
  const v=pilotView(e.senseRaid(s,1),'R11')
  assert.equal(v.visible,false);assert.equal(v.enemies[0].x,undefined)
  assert.equal(v.enemies[0].speed,undefined);assert.equal(v.locked,false)
  if(v.allies[0].visible)assert.equal(v.allySight.from,2)
  s.p[2].x+=30000;e.stepRaid(s,[{},{},{}])
  const blind=pilotView(e.senseRaid(s,1),'R11')
  assert.equal(blind.allySight,undefined);assert.equal(blind.enemies[0].shared,undefined)
})
test('R11 · 弹丸世界速度减去载机速度后等于炮口相对速度，导弹仅叠加一次',async()=>{
  for(const [gun,speed] of [['classic',1410],['heavy',1140],['stream',1410]]){
    const {config}=await opt(1,1,['--kit1','falcon:'+gun+':PPMMMMFF'])
    const s=e.createRaid(config),a=s.p[1]
    a.vx+=41;a.vy=13
    const seen=new Set()
    for(let i=0;i<48;i++){
      a.lock=99
      e.stepRaid(s,[{},{fire:true,pod:true,missile:true}])
      for(const q of s.projectiles.filter(p=>p.owner===1&&p.born===s.tick)){
        const relative=Math.hypot(q.dx*q.pace*60-a.vx,q.dy*q.pace*60-a.vy,q.dz*q.pace*60-a.vz)
        const key=q.kind==='chaser'?'missile':q.gun
        if(!seen.has(key))console.log(gun,key,'carrier',a.speed.toFixed(2),'relative',relative.toFixed(2),'world',(q.pace*60).toFixed(2))
        assert.ok(Math.abs(relative-(key==='missile'?29.4:key==='pod'?1410:speed))<.001)
        seen.add(key)
      }
      if(seen.size===3)break
    }
    assert.ok(seen.has(gun)&&seen.has('pod')&&seen.has('missile'),String([...seen]))
  }
})
test('R11 · 不对称编队以存活总机况比例判时限，全灭和队长出局独立',async()=>{
  const {config}=await opt(1,3)
  const run=life=>{
    const s=e.createRaid({...config,limit:1});life.forEach((v,i)=>s.p[i].life=v)
    e.stepRaid(s,[{},{},{},{}]);return s.winner
  }
  assert.equal(run([100,100,100,100]),'draw')
  assert.equal(run([0,90,100,100]),'team')
  assert.equal(run([0,60,100,100]),'boss')
  assert.equal(run([0,0,0,0]),'draw')
})
test('R11 · 同一程序可在王牌单机、双机、三机运行',async()=>{
  for(const n of [1,2,3]){
    const args=['--seconds','6'];for(let i=1;i<=n;i++)args.push('--pilot'+i,sample)
    const {config,pilots}=await opt(n,0,args)
    const {row}=await play(e,config,pilots,true)
    assert.ok(row.planes.slice(1).every(p=>p.usage?.calls>0))
  }
})
test('R11 · 更新数据不重复喊话，沉默两秒自动清除，电文限制按 UTF-8 字节数执行',async()=>{
  for(const red of [0,3]){
    const {config}=await opt(2,red),s=e.createRaid(config),get=()=>pilotView(e.senseRaid(s,2),'R11').allies[0].radio
    const quiet=s.p.map(()=>({})),speak=value=>{const q=quiet.slice();q[1]={radio:{intent:'cover',tag:'请掩护',data:[value]}};return q}
    e.stepRaid(s,speak(3));assert.equal(get().tick,1);assert.equal(get().sentAt,1)
    while(s.tick<6)e.stepRaid(s,quiet)
    e.stepRaid(s,speak(4))
    assert.equal(get().tick,1);assert.equal(get().sentAt,7);assert.deepEqual(get().data,[4])
    assert.ok(!s.events.find(e=>e.type==='radio'))
    while(s.tick<126)e.stepRaid(s,quiet)
    assert.ok(get());e.stepRaid(s,quiet);assert.equal(get(),undefined)
    const large=JSON.stringify({radio:{intent:'regroup',tag:'空'.repeat(12),focus:'control',data:Array(4).fill(-1.2345678912345678e-15)}})
    assert.throws(()=>readCommand(large,e.senseRaid(s,1),'R11'),/160/)
  }
})
test('R11 · 蓝红两边友机横穿星弦射线都实际受伤，近侧截获光束，统计不算战果',async()=>{
  for(const shooter of [0,1]){
    const {config}=await opt(2,2,['--kit1','falcon:laser:MMMMSSLB','--redKit1','falcon:laser:MMMMSSLB'])
    const s=e.createRaid(config),ally=shooter?2:3,rival=1-shooter
    for(let j=0;j<s.p.length;j++){
      const z=j===shooter?0:j===ally?-190:-450
      Object.assign(s.p[j],{x:[shooter,ally,rival].includes(j)?0:1000,y:1800,z,vx:0,vy:0,vz:-175,speed:175,yaw:0,pitch:0,bank:0,throttle:.7})
    }
    const commands=s.p.map((_,i)=>({thrust:.7,fire:i===shooter}))
    for(let j=0;j<22;j++)e.stepRaid(s,commands)
    assert.ok(s.p[ally].life<100)
    assert.equal(s.p[rival].life,100);assert.equal(s.damage[shooter],0);assert.ok(s.friendly[shooter]>0)
  }
})
test('R11 · 双方整队载入、单席覆盖、参数越界和旧版规则拒绝扩展',async()=>{
  const {config,pilots}=await opt(3,2,['--all',sample,'--redAll',sample,'--pilot2','examples/raid/leader.js','--seconds','2'])
  assert.equal(pilots.length,5);assert.equal(pilots.find(p=>p.id===2).name,'leader.js')
  assert.equal(pilots.filter(p=>p.name==='flight.js').length,4)
  assert.throws(()=>e.createRaid({...config,rules:'R10'}))
  for(const args of [['--red','4'],['--redAll',sample],['--red','1','--redPilot2',sample],['--rules','R10','--red','2']])
    await assert.rejects(()=>settings(['--rules','R11',...args]))
})
test('R11 · 赤潮发射前有完整预警，离架分散减速再点火，旧版录像规则隔离',async()=>{
  const {config}=await opt(2,0),s=e.createRaid({...config,seed:64549})
  const shots=new Map(),warnings=[]
  while(s.tick<3300&&!s.winner){
    e.stepRaid(s)
    for(const event of s.events)if(event.weapon==='salvo'&&event.type==='warning')warnings.push(event)
    for(const q of s.projectiles)if(q.special==='salvo'){
      const age=s.tick-q.born
      if(age===0){
        const flag=warnings.at(-1)
        assert.ok(flag&&flag.value>=110&&q.born-flag.tick>=flag.value)
        assert.ok(q.ignite>=29&&q.ignite<=35);assert.ok(q.power<=20)
        assert.equal(q.engineOn,false);assert.equal(q.divertAxis.length,3)
        shots.set(q.id,{lane:q.rail,first:q.pace,x:q.dx,y:q.dy,z:q.dz})
      }
      const shot=shots.get(q.id)
      if(age<q.ignite+5)assert.equal(q.engineOn,false)
      if(age===q.ignite+5)assert.equal(q.engineOn,true)
      if(age===q.ignite)shot.coast=q.pace
      if(age===q.ignite+15)shot.burn=q.pace
    }
    if([...shots.values()].filter(r=>r.burn).length>=4)break
  }
  const rows=[...shots.values()]
  assert.ok(rows.length>=2&&rows.some(r=>r.lane%2===0)&&rows.some(r=>r.lane%2===1))
  assert.ok(rows.some(r=>r.coast<r.first*.35&&r.burn>r.coast))
  const old=e.createRaid({...config,rules:'R10'})
  assert.ok(!old.p.some(p=>p.inertial))
})
test('R11 · 有效目标 ID 0、4、5 的切换可重复，下令与收报无同帧先后偏差',async()=>{
  const {config}=await opt(3,3),s=e.createRaid(config)
  const cmd=s.p.map(()=>({targetId:5}));e.stepRaid(s,cmd)
  assert.deepEqual(s.target,[3,5,5,5,3,3])
  e.stepRaid(s,cmd.map(()=>({targetId:0})))
  assert.deepEqual(s.target,[1,0,0,0,1,1])
  for(let id=0;id<6;id++){
    const v=pilotView(e.senseRaid(s,id),'R11')
    assert.equal(v.targetId,0);assert.ok(v.allies.every(a=>a.targetId===0))
    assert.equal(v.boss,undefined)
  }
})
