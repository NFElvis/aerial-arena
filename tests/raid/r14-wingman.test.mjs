import test from 'node:test'
import assert from 'node:assert/strict'
import {wingman14} from '../../src/raid/wingman14.ts'
import {buildEngine,loadEngine} from '../../tools/raid/train.mjs'
const e=await loadEngine(await buildEngine())
const kit={jet:'falcon',gun:'classic',missile:'standard',pack:'MMMMSSLB'}
const config={rules:'R14',seed:51001,map:'coast',team:[kit,kit,kit],rivals:[kit,kit,kit],limit:360,boss:'spar'}
function scene(){
 const v=e.senseRaid(e.createRaid(config),2)
 const unit=(x,z,id)=>({x,y:1200,z,vx:0,vy:0,vz:-200,speed:200,bank:0,pitch:0,yaw:0,life:100,id})
 Object.assign(v.self,unit(550,980,2),{lowAssist:false,returnTurn:0,returnDive:false,stalled:false})
 const friend={...v.allies[0],...unit(0,0,1)}
 Object.assign(v,{allies:[friend],allyStates:[{id:1,targetId:0}],time:8,
  visible:true,obstacleAhead:false,clearance:1000,terrainAhead:50,edge:5500,incomingTime:null,
  targetId:0,requests:[{from:1,kind:'help',targetId:0,age:.1}],
  enemies:[{...unit(0,-2300,0),visible:true,range:3300,right:0},{...unit(0,600,4),visible:true,range:670,right:-1}]})
 return v
}
test('R14 求援检查追击方向，红二正在咬住队友时优先截击，集火和射击窗口另判',()=>{
 for(const role of ['rookie','ace','guest']){
  const v=scene()
  const r=wingman14(v,{missile:false,fire:false},role)
  assert.equal(r.targetId,4)
  assert.equal(r.radio.intent,'cover')
  assert.equal(r.radio.data[1],0)
  assert.equal(r.fire,false)
  assert.equal(r.missile,false)
  const shot={missile:true}
  assert.deepEqual(wingman14(v,shot,role),shot)
  v.requests[0].kind='focus'
  assert.equal(wingman14(v,{},role).targetId,0)
 }
})
test('R14 缺少目视时不能靠集火请求透视瞄准或开火，僚机能接收共享航迹',()=>{
 const v=scene()
 v.enemies[1]={id:4,visible:false,life:100}
 v.requests=[{from:1,kind:'focus',targetId:4,age:.1}]
 const unseen=wingman14(v,{},'ace')
 assert.equal(unseen.targetId,undefined)
 assert.equal(unseen.radio.tag,'搜索红二')
 v.enemies[1].shared={from:1,x:0,y:1000,z:-1400,vx:0,vy:0,vz:-195,age:0}
 const shared=wingman14(v,{},'ace')
 assert.equal(shared.targetId,4)
 assert.ok(!shared.fire&&!shared.missile)
})
test('R14 有来弹、地形或失速威胁时保留原规避，另一位已接应时避免重复抢单',()=>{
 const v=scene()
 for(const hazard of [{incomingTime:1},{clearance:105},{obstacleAhead:true},{self:{...v.self,stalled:true}}]){
   const r=wingman14({...v,...hazard},{right:-.6,up:1,flare:true},'ace')
   assert.equal(r.radio.intent,'evade')
   assert.deepEqual([r.right,r.up,r.flare],[-.6,1,true])
 }
 v.allies.push({...v.allies[0],id:3,x:2200})
 v.allyStates.push({id:3,radio:{intent:'cover',tag:'接应一号',tick:474,sentAt:474}})
 assert.equal(wingman14(v,{},'rookie').targetId,undefined)
 v.requests[0].age=1.3
 v.allyStates[1].radio.sentAt=400
 assert.equal(wingman14(v,{},'rookie').targetId,4)
})
test('R14 只有队友实际切入同一追兵才带离，不能接管人类或参赛程序的操纵',()=>{
 const v=scene()
 v.requests=[]
 Object.assign(v.self,{x:0,z:0})
 Object.assign(v.allies[0],{x:500,z:-800,vz:200})
 v.allyStates[0]={id:1,targetId:4,radio:{intent:'cover',tag:'掩护二号',tick:479}}
 assert.equal(wingman14(v,{},'ace').radio.intent,'bait')
 v.allyStates[0].targetId=0
 assert.notEqual(wingman14(v,{},'ace').radio?.intent,'bait')
 const s=e.createRaid(config)
 for(let i=0;i<25;i++){
   const custom={thrust:.33,up:.07,targetId:0}
   e.stepRaid(s,[undefined,{request:'focus',targetId:4},custom])
   assert.deepEqual(s.actions[2],custom)
 }
})
test('R14 3 对 3 同一求援只有一个首响，保留原片、可逆序寻帧、红蓝独立',()=>{
 const s=e.createRaid(config),r=new e.Recorder(s.config,s)
 let served=false
 while(!s.winner){
   e.stepRaid(s,s.tick===60?[{request:'focus',targetId:5},{request:'help'}]:[])
   r.append(s)
   if(s.tick===79){
     assert.equal(s.comms.slice(2,4).filter(m=>m?.tag==='接应一号').length,1)
     assert.equal(s.comms.slice(4).filter(m=>m?.tag==='集火蓝三'||m?.tag==='搜索蓝三').length,1)
     served=true
   }
 }
 assert.ok(served)
 const tape=r.finish(s),local=r.playback(tape),film=new e.Projection(JSON.parse(JSON.stringify(tape)))
 assert.ok(film.index())
 for(const t of [355,79,3,120,360]){
   const stored=local.seek(t),rebuilt=film.seek(t)
   assert.deepEqual(stored.requests,rebuilt.requests)
   assert.deepEqual(stored.comms,rebuilt.comms)
   assert.deepEqual(stored.target,rebuilt.target)
 }
})
