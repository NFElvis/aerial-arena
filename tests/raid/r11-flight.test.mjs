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
