import assert from 'node:assert/strict'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {raidPhysics} from '../../tools/raid/physics-plugin.mjs'

const root=fileURLToPath(new URL('../../',import.meta.url))
const compiled=await build({absWorkingDir:root,stdin:{loader:'ts',resolveDir:root,contents:[
  'export * from "./src/raid/sim.ts"',
  'export * from "./src/raid/tape.ts"',
  'export {practiceStep as flight} from "./src/e8/session.ts"',
  'export {ground} from "./src/terrain.ts"'
].join('\n')},plugins:[raidPhysics],format:'esm',target:'es2022',write:false,bundle:true})
const {createRaid,stepRaid,senseRaid,Recorder,Projection,flight,ground}=await import('data:text/javascript;base64,'+
  Buffer.from(compiled.outputFiles[0].contents).toString('base64'))
const kit=(jet='falcon',gun='classic',pack='MMMMSSLB',missile='standard')=>({jet,gun,pack,missile})
const config=(seed=2401,boss='spar',team=[kit(),kit('volt')])=>({seed,boss,team,limit:9000})
const quiet=[{},{},{},{}]

function place(a,x,z,yaw=0){
  Object.assign(a,{x,y:1200,z,yaw,speed:215})
  flight.trim(a)
  a.pitch=0
}

test('R1 · 24 组开局的新队员在三秒直飞范围内留出净空，队伍可独立重建',()=>{
  for(let seed=2401;seed<=2424;seed++){
    const s=createRaid(config(seed,'ace',[kit(),kit('volt'),kit('wisp')]))
    for(const p of s.p.slice(2)){
      for(let k=0;k<=180;k++)assert.ok(p.y-ground(p.x+p.vx*k/60,p.z+p.vz*k/60,'coast')>=149.99)
    }
  }
  assert.throws(()=>createRaid(config(5,'elite',[])))
  assert.throws(()=>createRaid(config(5,'elite',[kit(),kit(),kit(),kit()])))
  assert.throws(()=>createRaid(config(5,'elite',[kit('falcon','classic','RRRRRRRR')])))
})

test('R1 · 长机发令能改变僚机的实际航线，编队不可读到不可见目标位置',()=>{
  for(const seed of [2401,2407]){
    const trails=[]
    for(const order of ['attack','cover','split']){
      const s=createRaid(config(seed))
      const o=senseRaid(s,2)
      assert.deepEqual(o.allies.map(a=>a.id),[1])
      if(!o.visible)assert.equal(o.other.x,null)
      for(let tick=0;tick<120;tick++){
        stepRaid(s,[{},tick?{}:{order}])
        assert.equal(s.order,order)
        assert.equal(s.events.filter(e=>e.type==='order').length,Number(!tick&&order!=='attack'))
      }
      trails.push(s.p[2])
    }
    for(const a of trails)for(const b of trails)if(a!==b)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>20)
  }
})

for(const gun of ['classic','laser']){
  test('R1 · '+gun+' 命中最近的友机，不能隔着僚机扣目标机况',()=>{
    const s=createRaid(config(2401,'spar',[kit('falcon',gun),kit()]))
    place(s.p[0],-1.52,-300);place(s.p[1],0,0);place(s.p[2],-1.52,-120)
    const events=[]
    for(let i=0;i<20;i++){
      stepRaid(s,[{},{fire:true},{}])
      events.push(...s.events)
    }
    assert.equal(s.p[0].life,100)
    assert.equal(s.damage[1],0)
    assert.ok(s.friendly[1]>0)
    assert.equal(s.friendly[1],100-s.p[2].life)
    assert.equal(events.filter(e=>e.type==='hit'&&e.actor===1&&e.target===2&&e.weapon===gun)
      .reduce((n,e)=>n+e.value,0),s.friendly[1])
    if(gun==='laser'){
      assert.ok(s.p[1].laserBeam.hit)
      stepRaid(s,quiet)
      assert.equal(s.p[1].laserBeam,undefined)
    }
  })
}

test('R1 · 切换目标清除旧锁，空中导弹仍追原目标，只有它收到告警和诱饵响应',()=>{
  const s=createRaid(config())
  for(const [i,a] of s.p.entries())place(a,i===2?1500:0,[0,-1600,-1850][i])
  for(let tick=0;tick<40;tick++)stepRaid(s,[{missile:true},{},{}])
  assert.equal(s.projectiles.length,1)
  const missile=s.projectiles[0]
  assert.equal(missile.target,1)
  assert.equal(senseRaid(s,1).incomingCount,1)
  assert.equal(senseRaid(s,2).incomingCount,0)
  stepRaid(s,[{},{},{flare:true}])
  s.p[1].x+=3000
  let switched=false
  for(let tick=0;tick<12;tick++){
    stepRaid(s,quiet)
    switched||=s.events.some(e=>e.type==='switch'&&e.target===2)
  }
  assert.equal(switched,true)
  assert.equal(s.target[0],2)
  assert.equal(s.p[0].lock,0)
  assert.equal(missile.target,1)
  assert.equal(missile.lured,false)
  stepRaid(s,[{},{flare:true},{}])
  assert.equal(missile.lured,true)
  assert.equal(missile.target,1)
})

test('R1 · 双轨两枚和另一名队员的青隼互不串号，双方告警只计对应来弹',()=>{
  const s=createRaid(config(8,'spar',[kit('falcon','classic','DDMMSSFF','twin'),kit('wisp')]))
  place(s.p[0],0,-1200);place(s.p[1],-90,0);place(s.p[2],90,0)
  for(let n=0;n<41;n++)stepRaid(s,[{},{missile:true},{missile:true}])
  assert.equal(new Set(s.projectiles.map(q=>q.id)).size,3)
  assert.equal(s.projectiles.filter(q=>q.owner===1&&q.target===0&&q.card==='twin').length,2)
  assert.equal(s.projectiles.filter(q=>q.owner===2&&q.target===0).length,1)
  assert.equal(senseRaid(s,0).incomingCount,3)
  assert.equal(senseRaid(s,1).incomingCount,0)
  assert.equal(senseRaid(s,2).incomingCount,0)
})

test('R1 · 六种导弹各自确认锁定，切组不能跳过挂架恢复，主炮与双岚可以同时出膛',()=>{
  for(const [card,key] of [['standard','MM'],['swift','SS'],['horizon','LL'],['nova','NN'],['twin','DD'],['comet','RR']]){
    const s=createRaid(config(550,'spar',[kit('falcon','classic','PP'+key+'MSFB',card),kit('wisp')]))
    place(s.p[0],0,-900);place(s.p[1],0,0);place(s.p[2],2000,-800)
    const launches=[]
    for(let t=0;t<150;t++){
      stepRaid(s,[{},{fire:t===0,pod:true,missile:true,select:t>=36?(card==='standard'?'swift':'standard'):card},{}])
      if(!t)assert.deepEqual(s.projectiles.map(q=>q.gun),['pod','pod','classic'])
      for(const e of s.events)if(e.type==='launch'){
        launches.push(e.tick)
        const shots=s.projectiles.filter(q=>q.kind==='chaser')
        assert.equal(shots.length,card==='twin'?2:1)
        assert.ok(shots.every(q=>q.card===card&&q.owner===1&&q.target===0))
      }
    }
    assert.deepEqual(launches,[36])
    assert.equal(s.p[1].shots,7)
    assert.equal(s.p[1].recycle,66)
  }
})

test('R1 · 同帧双方末发可同归于尽，重复命中不超扣，出局不会吞掉已在空中的弹丸',()=>{
  const s=createRaid(config(42,'spar',[kit()]))
  place(s.p[0],0,-700);place(s.p[1],0,0)
  s.p[0].life=s.p[1].life=1
  for(const [id,owner] of [0,1,1].entries()){
    const target=1-owner,p=s.p[target]
    s.projectiles.push({id,owner,target,x:p.x,y:p.y,z:p.z+10,dx:0,dy:0,dz:-1,
      kind:'bolt',gun:'classic',lane:-1,born:0,pace:26,remaining:100,power:2,steered:false,lured:false,closest:1})
  }
  stepRaid(s,quiet)
  assert.equal(s.winner,'draw')
  assert.equal(s.events.filter(e=>e.type==='kill').length,2)
  assert.deepEqual(s.damage,[1,1])
  assert.deepEqual(s.p.map(p=>p.life),[0,0])
  assert.equal(s.contacts.reduce((v,h)=>v+h.power,0),2)
})

test('R1 · 长机出局能继续作战，换追后再判团灭，超时按未能完成挑战计',()=>{
  const s=createRaid(config())
  s.p[1].life=0
  stepRaid(s,[{},{order:'cover'},{}])
  assert.equal(s.order,'attack')
  assert.equal(s.winner,null);assert.equal(s.target[0],2)
  assert.equal(senseRaid(s,2).allies.length,0)
  s.p[2].life=0
  stepRaid(s,quiet)
  assert.equal(s.winner,'boss')
  assert.equal(s.reason,'编队全灭')
  const t=createRaid({...config(),limit:60})
  for(let n=0;n<70;n++)stepRaid(t,quiet)
  assert.equal(t.tick,60)
  assert.equal(t.reason,'时间耗尽')
})

test('R1 · 同步四机输入、变更指令、发射与命中可逐步复演，关键帧可反复跳转',()=>{
  const c=config(2402,'elite',[kit('falcon','laser','PPMMSSSS'),kit('wisp','stream','DDDDMSNB'),kit('orca','heavy','RRMMLLSS')])
  const rec=new Recorder(c),s=createRaid(c),events=[],samples=[]
  while(!s.winner){
    const cmd=s.tick===24?{order:'split'}:s.tick===300?{order:'cover'}:undefined
    stepRaid(s,[undefined,cmd])
    rec.append(s);events.push(...s.events)
    if(s.tick%313===0)samples.push(structuredClone(s))
  }
  assert.ok(events.some(e=>e.type==='launch'))
  assert.ok(events.some(e=>e.type==='hit'))
  for(const [id,d] of s.damage.entries()){
    const tally=events.filter(e=>e.type==='hit'&&e.actor===id&&(!id||e.target===0))
    assert.equal(tally.reduce((n,e)=>n+e.value,0),d)
  }
  const tape=JSON.parse(JSON.stringify(rec.finish(s)))
  const r=new Projection(tape)
  while(!r.index(217)){}
  assert.deepEqual(r.events,events)
  for(const snap of [s,...samples.reverse(),s]){
    const state=r.seek(snap.tick)
    assert.deepEqual(state.p,snap.p)
    assert.deepEqual(state.projectiles,snap.projectiles)
    assert.deepEqual(state.target,snap.target)
    assert.deepEqual(state.damage,snap.damage)
    assert.equal(state.order,snap.order)
  }
})
