import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {interpolate} from '../src/interpolate.ts'
import {SkyCursor} from '../src/steering.ts'
import {angle,CLIP,REARM,MAX_ROCKETS,MAX_DECOYS,LOCK_TICKS,FLIGHT_TICKS,create,clone,sense,bot,STEP,step,HZ,LIMIT,BRAIN,relative,ahead,orientation} from '../src/core.ts'
import {guns,missiles} from '../src/catalog.ts'
import {ground} from '../src/terrain.ts'
import {compile} from '../src/brain.ts'
import {Vector3} from 'three'
function closeDuel(){
  const s=create()
  Object.assign(s.p[0],{x:0,y:820,z:1370,yaw:0})
  Object.assign(s.p[1],{x:0,y:820,z:-1240,yaw:Math.PI})
  return s
}
function game(a,b,seed=0) {
  const s=create(false,seed)
  let input
  const timeline=[]
  while(s.winner===null){
    if(s.tick%BRAIN===0)input=[bot(sense(s,0),a),bot(sense(s,1),b)]
    timeline.push(input);step(s,input)
    assert.ok(s.tick<=LIMIT)
  }
  return {s,timeline}
}
test('时钟和三档内置对手均在 150 秒内结算',()=>{
  assert.equal(STEP*HZ,1)
  for(const a of ['rookie','hunter','ace'])for(const b of ['rookie','hunter','ace']){
    const {s}=game(a,b,5)
    assert.ok([0,1,2].includes(s.winner))
    for (const p of s.p)for(const n of Object.values(p))if(typeof n==='number')assert.ok(Number.isFinite(n))
    const copy=clone(s)
    step(s,[{fire:true},{fire:true}]);assert.deepEqual(s,copy)
  }
})
test('回放从头重算、从中间重算和分支接管',()=>{
  const {s,timeline}=game('hunter','ace',813),review=create(false,813)
  const k=Math.floor(s.tick*.45)
  timeline.slice(0,k).forEach(input=>step(review,input))
  const rewind=clone(review),branch=clone(review)
  for (const cmd of timeline.slice(k)){
    step(review,cmd);step(rewind,cmd);step(branch,[{up:1},cmd[1]])
  }
  assert.deepEqual(s,review);assert.deepEqual(s,rewind);assert.notDeepEqual(s,branch)
})
test('模拟时钟、坐标和渲染方向一致，专家操控可完整绕转',()=>{
  const s=create(true)
  for(let k=0;k<1600;k++){
    step(s,[{manual:true,up:.9,right:.32},{}])
    const a=s.p[0]
    assert.ok(new Vector3(0,0,-1).applyQuaternion(orientation(a)).distanceTo(ahead(a))<1e-6)
  }
  assert.equal(s.tick,1600)
})
test('转向、翻滚、加力和回正',()=>{
  const s=create(true)
  step(s,[{roll:1},{}]);for(let n=0;n<40;n++)step(s,[{right:1,up:.2,boost:true},{}])
  assert.ok(s.p[0].yaw<0&&s.p[0].x>0&&s.p[0].pitch>0&&Math.abs(s.p[0].spin)>1)
  assert.ok(s.p[0].boost<100&&s.p[0].speed>185)
  for(let i=0;i<110;i++)step(s,[{level:true},{}])
  assert.ok(Math.abs(s.p[0].bank)<.01&&Math.abs(s.p[0].pitch)<.01)
})
test('一方撞地判负，练习模式触地重新升空',()=>{
  for(const free of [false,true]){
    const s=create(free)
    Object.assign(s.p[0],{x:2530,z:-2300,y:0})
    step(s,[{},{}])
    if(free){assert.equal(s.winner,null);assert.ok(s.p[0].y>ground(s.p[0].x,s.p[0].z))}
    else assert.equal(s.winner,1)
  }
})
test('首次命中造成机体损伤，双方同帧出局、超时按机况判定',()=>{
  const s=closeDuel();Object.assign(s.p[1],{x:0,y:820,z:400,yaw:Math.PI})
  assert.ok(Math.abs(relative(...s.p).right)<.001)
  const cmd=[{fire:true},{fire:true}]
  function volley(){
    const initial=s.p.map(p=>p.life)
    step(s,cmd)
    assert.deepEqual(s.p.map(p=>p.life),initial)
    assert.equal(s.projectiles.length,2)
    for(let i=0;i<60&&!s.contacts.length;i++)step(s,[{},{}])
    assert.equal(s.contacts.length,2)
  }
  volley();assert.deepEqual(s.p.map(p=>p.life),[98,98])
  step(s,[{},{}]);assert.deepEqual(s.p.map(p=>p.life),[98,98])
  for (const p of s.p)Object.assign(p,{life:1,cd:0})
  volley();assert.equal(s.winner,2);assert.equal(s.reason,'战机被击毁')
  const st=create();st.tick=LIMIT-1;st.p[0].life=55;step(st,[{},{}]);assert.equal(st.winner,1)
})
test('鼠标停下后追至指定航向，回平并保持，偏航角可越过 ±π',()=>{
  for(const yaw of [0,-3.12,3.12]){
    const s=create(true),a=s.p[0],dest=new SkyCursor()
    a.yaw=yaw
    dest.move(a,346,-84,900,1)
    assert.ok(Math.abs(angle(a.yaw-dest.yaw))>.35)
    for(let i=0;i<250;i++)step(s,[dest.guide(a),{}])
    assert.ok(Math.abs(angle(a.yaw-dest.yaw))<.002&&Math.abs(a.pitch-dest.pitch)<.002)
    const arrived=a.yaw
    for(let i=0;i<140;i++)step(s,[dest.guide(a),{}])
    assert.ok(Math.abs(a.bank)<.004&&Math.abs(a.yaw-arrived)<.001)
    dest.reset();assert.deepEqual(dest.guide(a),{})
  }
})
test('机炮打空自动装填，提前装填期间无法开火',()=>{
  const s=create(true),a=s.p[0]
  for(let i=0;i<CLIP*guns.classic.beat;i++)step(s,[{fire:true},{}])
  assert.equal(a.ammo,0);assert.ok(a.reload>0);assert.equal(a.shots,CLIP)
  for(let i=0;i<REARM;i++)step(s,[{},{}])
  assert.equal(a.ammo,CLIP);step(s,[{fire:true},{}]);step(s,[{reload:true},{}])
  for(let i=0;i<22;i++)step(s,[{fire:true},{}])
  assert.equal(a.ammo,CLIP-1)
})
test('未锁定时不扣弹，飞行中回放分支可以释放诱饵，命中留下永久损伤',()=>{
  const s=closeDuel()
  for(let i=0;i<LOCK_TICKS-1;i++)step(s,[{missile:true},{}])
  assert.equal(s.p[0].rockets,MAX_ROCKETS)
  step(s,[{missile:true},{}]);assert.equal(s.p[0].rockets,MAX_ROCKETS-1)
  assert.ok(sense(s,1).incoming)
  const alt=clone(s),straightFlare=clone(s),early=clone(s)
  for(let i=0;i<FLIGHT_TICKS;i++){
    step(s,[{missile:true},{}])
    step(early,[{},{flare:i===12}])
    step(straightFlare,[{},{flare:i===50}])
    step(alt,[{},{right:i>=38?1:0,flare:i===50}])
  }
  const afterStd=100-missiles.standard.damage
  assert.equal(s.p[0].rocketHits,1);assert.equal(s.p[1].life,afterStd)
  assert.ok(s.p[1].engine>0);assert.equal(s.p[0].rockets,MAX_ROCKETS-1)
  assert.equal(early.p[1].life,afterStd);assert.equal(early.p[1].flares,MAX_DECOYS-1)
  assert.equal(straightFlare.p[1].life,afterStd);assert.equal(straightFlare.p[1].flares,MAX_DECOYS-1)
  assert.equal(alt.p[1].life,100);assert.equal(alt.p[1].flares,MAX_DECOYS-1)
  for(let i=0;i<360;i++)step(s,[{},{}])
  assert.equal(s.p[1].life,afterStd)
})
test('改变方向会失去锁定，飞越边界后返回空域',()=>{
  const s=closeDuel()
  for(let i=0;i<LOCK_TICKS;i++)step(s,[{},{}])
  assert.equal(sense(s,0).locked,true)
  s.p[0].yaw=Math.PI
  for(let i=0;i<30;i++)step(s,[{},{}])
  assert.equal(s.p[0].lock,0)
  const f=create(true);Object.assign(f.p[0],{x:7030,y:1800,yaw:-Math.PI/2})
  for(let i=0;i<350;i++)step(f,[{},{}])
  assert.ok(f.p[0].x<7000)
})
test('Bot 输入是副本且非法数值不会污染状态',()=>{
  const s=create();const view=sense(s,0)
  view.self.life=0;view.other.y=-10
  assert.equal(s.p[0].life,100);assert.notEqual(s.p[1].y,-10)
  step(s,[{right:NaN,up:Infinity},{}])
  assert.ok(Number.isFinite(s.p[0].x))
})
test('示例脚本在独立的 JS 环境可编译和持续运行',async()=>{
  const bot1=await compile(await readFile('examples/pilot.js','utf8'))
  const s=closeDuel()
  try{for(let j=0;j<60;j++){
    const input=bot1.tick(sense(s,0))
    assert.equal(typeof input.fire,'boolean')
    for(let i=0;i<BRAIN;i++)step(s,[input,{}])
  }}finally{bot1.dispose()}
  assert.ok(s.p[0].shots>0)
})
test('两份内置示例独立运行，交换阵营后都能正常结算',async()=>{
  const source=await Promise.all(['pilot','rival'].map(k=>readFile('examples/'+k+'.js','utf8')))
  for(const seed of [0,1]){
    const crew=await Promise.all(source.map(compile))
    if(seed)crew.reverse()
    const s=create(false,seed)
    try{
      let commands
      while(s.winner===null&&s.tick<LIMIT){
        if(s.tick%BRAIN===0)commands=crew.map((p,i)=>p.tick(sense(s,i)))
        step(s,commands)
      }
      assert.ok(s.p.every(p=>p.hits>0))
      assert.ok(s.reason==='战机被击毁'||(s.tick===LIMIT&&s.reason==='时间结束'))
    }finally{crew.forEach(p=>p.dispose())}
  }
})
test('每份程序有独立的局内记忆，无法接触主页面',async()=>{
  const code='let n=0; function pilot(){return {right:(++n)/10,fire:typeof window!=="undefined"||typeof fetch!=="undefined"}}'
  const a=await compile(code),b=await compile(code)
  const frame=sense(create(),0)
  try{
    assert.deepEqual(a.tick(frame),{right:.1,fire:false})
    assert.equal(a.tick(frame).right,.2)
    assert.equal(b.tick(frame).right,.1)
  }finally{a.dispose();b.dispose()}
})
test('无效返回、语法错误和超时都有明确失败路径',async()=>{
  await assert.rejects(()=>compile('function ('))
  await assert.rejects(()=>compile('while(true){}'))
  for(const src of ['return {fire:4}','return undefined','while(true){}']){
    const b=await compile('function pilot(){'+src+'}')
    try{assert.throws(()=>b.tick(sense(create(),0)))}finally{b.dispose()}
  }
})
test('画面在相邻两帧之间走最短角度，不修改回放或判定',()=>{
  const s=create(),a=s.p[0]
  a.yaw=3.13
  const next=clone(s)
  next.tick++;next.p[0].yaw=-3.13;next.p[0].x=8
  const frame=interpolate(s,next,.5)
  assert.equal(frame.p[0].x,4)
  assert.ok(Math.abs(frame.p[0].yaw-Math.PI)<1e-8)
  assert.equal(next.p[0].x,8)
  frame.p[0].life=1
  assert.equal(next.p[0].life,100)
})
test('连续鼠标移动的结果与事件分组无关，放大后保留精细控制',()=>{
  const a=create().p[0],one=new SkyCursor(),many=new SkyCursor(),zoom=new SkyCursor()
  one.move(a,250,0,900,1)
  for(let i=0;i<25;i++)many.move(a,10,0,900,1)
  assert.ok(Math.abs(one.yaw-many.yaw)<1e-6)
  a.zoom=1;zoom.move(a,250,0,900,1)
  assert.ok(Math.abs(zoom.yaw)<Math.abs(one.yaw)*.5)
})
test('急转时机头先动，运动方向随后赶上，动力和机翼受损会影响机动',()=>{
  const s=create(true)
  for(let k=0;k<20;k++)step(s,[{},{}])
  const hurt=clone(s);Object.assign(hurt.p[0],{engine:1,wing:1})
  for(const f of [s,hurt])for(let k=0;k<25;k++)step(f,[{right:1,boost:true},{}])
  const p=s.p[0]
  assert.ok(p.vx/p.speed<ahead(p).x)
  assert.ok(hurt.p[0].speed<p.speed&&Math.abs(hurt.p[0].yaw)<Math.abs(p.yaw))
  for(let k=0;k<115;k++)step(s,[{},{}])
  assert.ok(Math.abs(p.vx/p.speed-ahead(p).x)<.001)
})
test('旧版脚本兼容基本操作，新字段经过同样的类型校验',async()=>{
  const old=await compile('function pilot(){return {fire:true}}')
  const modern=await compile('function pilot(){return {missile:true,flare:false,reload:true}}')
  const invalid=await compile('function pilot(){return {missile:17}}')
  try{
    const view=sense(create(),0)
    assert.deepEqual(old.tick(view),{fire:true})
    assert.deepEqual(modern.tick(view),{missile:true,flare:false,reload:true})
    assert.throws(()=>invalid.tick(view),/missile/)
  }finally{old.dispose();modern.dispose();invalid.dispose()}
})
