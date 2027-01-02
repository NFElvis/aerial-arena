import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {settings,buildEngine,loadEngine,play} from '../../tools/raid/train.mjs'
import {arenaIds} from '../../src/catalog.ts'
import {ground,obstacle} from '../../src/terrain.ts'
import {roof} from '../../src/regions.ts'
import {pursue} from '../../src/e6/guidance.ts'
import {buildPilotView} from '../../src/raid/coop.ts'
import {formations} from '../../src/raid/rules.ts'
const engine=await loadEngine(await buildEngine())
const pair=(await settings(['--rules','R15B','--red','2'])).config
test('AA-R15B 新普通战、余烬、旧局时限独立。编队选项不能漏入旧局或单机。',async()=>{
  assert.equal(pair.limit,9000)
  for(const args of [['--rules','R15B'],['--rules','R15','--red','2']]){
    assert.equal((await settings(args)).config.limit,14400)
    await assert.rejects(settings([...args,'--entry','cover']))
  }
  for(const c of [{...pair,rules:'R15',entry:'trail'},{...pair,redEntry:'__proto__'},
    {...pair,team:[pair.team[0]],entry:'cover'},{...pair,redEntry:['cover']}]){
    assert.throws(()=>engine.createRaid(c))
  }
  const old=engine.createRaid({...pair,rules:'R15'}),fresh=engine.createRaid(pair)
  for(let i=0;i<4;i++)assert.deepEqual([old.p[i].x,old.p[i].y,old.p[i].z],[fresh.p[i].x,fresh.p[i].y,fresh.p[i].z])
  const view=buildPilotView(engine.senseRaid(fresh,3),'R15B')
  assert.equal(view.timeLimit,150);assert.equal(view.teamSize,2);assert.equal(view.side,'red')
  assert.equal(view.leaderId,1);assert.ok(!('redEntry' in view))
})
test('六战区与四种进场。二、三机编队均能平飞五秒，改变对侧部署不移动己方',()=>{
  for(const map of arenaIds)for(const entry of Object.keys(formations))for(const n of [2,3]){
    for(let seed=65110;seed<65118;seed++){
      const c={...pair,map,entry,redEntry:entry,seed}
      if(n===3){c.team=[...pair.team,pair.team[0]];c.rivals=[...pair.rivals,pair.rivals[0]]}
      const s=engine.createRaid(c)
      for(const [i,a] of s.p.entries()){
        for(let j=0;j<i;j++){
          const b=s.p[j];assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)>90)
        }
        for(let k=0;k<=300;k+=3){
          const x=a.x+a.vx*k/60,z=a.z+a.vz*k/60
          assert.ok(a.y-Math.max(ground(x,z,map),map==='city'?roof(x,z,12):0)>=149.9)
          assert.ok(!obstacle(x,a.y,z,map))
        }
      }
      if(seed===65110){
        const alt=engine.createRaid({...c,redEntry:entry==='trail'?'cover':'trail'})
        for(let j=1;j<=n;j++)assert.deepEqual([s.p[j].x,s.p[j].y,s.p[j].z],[alt.p[j].x,alt.p[j].y,alt.p[j].z])
      }
    }
  }
})
test('山脊后暂失导引、不读被遮挡的热诱弹。开阔处允许恢复。旧版保留原判定',()=>{
  function trace(tactical,y,flare=false){
    const b={...engine.createRaid(pair).p[0],map:'caldera',x:3400,y,z:-1060,vx:0,vy:0,vz:190,speed:190,
      tactical15:tactical,clouded:false,flareAge:flare?.02:3}
    const p={card:'standard',owner:0,x:0,y,z:-1060,born:0,pace:15}
    pursue({tick:50,p:[{},b]},p,new Vector3(0,y,-1060),new Vector3(1,0,0))
    return p
  }
  assert.ok(ground(1700,-1060,'caldera')>250)
  assert.ok(trace(false,250).arc>0)
  const coast=trace(true,250,true)
  assert.equal(coast.arc,0);assert.equal(coast.lured,undefined);assert.ok(coast.engineOn)
  assert.ok(trace(true,2500).arc>0);assert.ok(trace(true,2500,true).lured)
})
test('同侧来弹享有相同的完整诱饵窗口，交叉方向仍可被诱开但更早恢复',()=>{
 const b={...engine.createRaid(pair).p[0],x:0,y:2800,z:0,flareDir:[1,0,0],flareAge:.01}
 const lure=(x,z)=>{
   const p={owner:0,card:'swift',x,y:b.y,z,born:0,pace:13}
   pursue({tick:30,p:[{},b]},p,new Vector3(x,b.y,z),new Vector3(-x,0,-z).normalize())
   assert.ok(p.lured)
   return p.flareHold
 }
 assert.equal(lure(400,0),lure(400,5))
 assert.ok(lure(0,400)<lure(400,0))
 assert.ok(lure(-400,0)>0)
})
test('R15B 余烬无战术分支。九种人数复算、两种新飞行员、旧版录像隔离',async()=>{
  const old=(await settings(['--rules','R15','--seconds','6'])).config
  const ace=await play(engine,old,[],true),same=await play(engine,{...old,rules:'R15B'},[],true)
  assert.equal(ace.tape.signature,same.tape.signature)
  for(const n of [1,2,3])for(const m of [1,2,3]){
    const {config,pilots}=await settings(['--rules','R15B','--team',String(n),'--red',String(m),'--seconds','4',
      '--all','examples/raid/ridge15b.js','--redAll','examples/raid/hook15b.js',
      ...n>1?['--entry','pincer']:[],...m>1?['--redEntry','trail']:[]])
    const {tape}=await play(engine,config,pilots,true)
    assert.equal(tape.format,'AA-R15B')
    assert.throws(()=>new engine.Projection({...tape,format:'AA-R15'}))
  }
})

test('同选且都能目视才有协同测角。侧向优于同线，切目标、山后和单飞没有加成',async()=>{
 const {sharedTrack}=await import('../../src/raid/sharedTrack15b.ts')
 const s=engine.createRaid(pair)
 for(const [i,[x,z]] of [[0,0],[0,1500],[1500,0],[0,-3000]].entries()){
   const p=s.p[i]
   Object.assign(p,{x,y:2400,z,yaw:0,pitch:0,vx:0,vy:0,vz:-185,clouded:false})
 }
 const see=(i,j)=>{s.network.lines[i][j].sight={tick:s.tick}}
 see(1,0);see(2,0)
 assert.equal(sharedTrack(s,1),1)
 s.target[2]=3;assert.equal(sharedTrack(s,1),0);s.target[2]=0
 s.p[2].x=0;s.p[2].z=2700;assert.equal(sharedTrack(s,1),0)
 s.p[2].x=1500;s.p[2].z=0;s.network.lines[1][0].sight=null
 assert.equal(sharedTrack(s,1),0)
 see(1,0);s.p[2].life=0;assert.equal(sharedTrack(s,1),0)
 s.p[2].life=100
 // Real movement and weapon logic; the wing can see but isn't aiming.
 for(const row of s.network.lines)for(const line of row)line.sight=null
 engine.stepRaid(s,[{}, {targetId:0},{targetId:0},{}])
 assert.equal(s.p[1].lock,2)
 assert.equal(s.p[2].lock,0)
 assert.equal(buildPilotView(engine.senseRaid(s,1),'R15B').sharedTrack,1)
})
