import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {ahead,angle,orientation} from '../../src/core.ts'
import {jetIds} from '../../src/fleet.ts'
import {arenaIds} from '../../src/catalog.ts'
import {windowAxis,sphereOffset,spherePoint} from '../../src/skyDirection.ts'
import {followSky,skyMark} from '../../src/skyView.ts'
import {LockedMotion} from '../../src/mouseLock.ts'
import {chase} from '../../src/chase.ts'
import {scene,pan,flight,deg,rad} from '../../tools/raid/sky-lab.mjs'
import {ridge,ridgeSet} from '../../tools/raid/sky-ridge.mjs'

const d=(a,b)=>a.angleTo(b)*deg
const abs=Math.abs

test('R12.1 · 屏幕宽高不限制白圈，横向、竖直与斜向同角度。反拉能回中',()=>{
 for(const [width,height] of [[1280,720],[1920,1080],[948,940],[3440,1440],[820,1100]]){
   const {a,move,pilot,direction}=scene({width,height})
   for(const directionAngle of [0,30,60,90,120,180,240,270,315]){
     const x=Math.cos(directionAngle*rad)*.64*height,y=Math.sin(directionAngle*rad)*.64*height
     pilot.pilot.resetAim()
     move(x,y)
     const goal=direction()
     assert.ok(d(ahead(a),goal)>115&&d(ahead(a),goal)<171)
     move(-x,-y)
     assert.ok(d(ahead(a),direction())<.0001)
     pilot.pilot.resetAim()
     for(let i=0;i<100;i++)move(x/100,y/100)
     assert.ok(d(goal,direction())<.0001)
   }
   for(const [sign,m] of [[-1,0],[1,1]]){
     pilot.pilot.resetAim()
     move(0,windowAxis(m*height,sign*height/2,height,height))
     assert.ok(abs(d(ahead(a),direction())-171)<.001)
   }
 }
})

test('R12.1 · 球面跨越正上、正下与 ±180° 航向，锁定的方向不因观察和投影而移动',()=>{
 const {a,cursor,direction}=scene()
 const cam=new PerspectiveCamera(56,16/9,.35,48000)
 for(const pitch of [-89.99,-45,55,89.99])for(const yaw of [-179.999,0,179.999])for(const roll of [0,40,179]){
   a.pitch=pitch*rad;a.yaw=yaw*rad;a.horizon=roll*rad
   const q=orientation(a,a.horizon),v=spherePoint(q,1.16,-1.88)
   const p=sphereOffset(q,v)
   assert.ok(abs(p.x-1.16)<1e-8&&abs(p.y+1.88)<1e-8)
   cursor.setDirection(v)
   chase(cam,a,1,1,false,false);followSky(cam,a,cursor,false)
   cam.updateProjectionMatrix();cam.updateMatrixWorld()
   const before=skyMark(cam,a,cursor,1920,1080)
   cam.position.set(-7000,520,2400);cam.updateMatrixWorld()
   assert.deepEqual(skyMark(cam,a,cursor,1920,1080),before)
   assert.ok(before&&before.arc>Math.PI/2&&d(v,direction())<1e-5)
 }
})

test('R12.1 · 连续小移夹入异常大幅跳变，锁鼠过滤只处理一份，连续快速转身保留',()=>{
 for(const gap of [2,8,16,33,50,67,83,100,125]){
   const m=new LockedMotion();m.orbit=true
   const sample=(n,x)=>({movementX:x,movementY:0,timeStamp:n*gap})
   const input=xs=>xs.reduce((s,x,i)=>s+m.read(sample(i,x)).dx,0)
   assert.equal(input([1,1,480,1]),3)
   assert.equal(m.rejected,1)
   m.reset()
   assert.equal(input([1,1,480,255,-210]),527)
   m.reset()
   assert.equal(input([680]),680)
   m.reset()
   const parts=[1,1,490,2].map((x,i)=>sample(i,x))
   m.collect({pointerType:'mouse',timeStamp:parts[3].timeStamp,getCoalescedEvents:()=>parts})
   assert.equal(m.read(sample(3,494)).dx,4)
 }
})

test('R12.1 · 刚锁定时的单次居中异常与连续甩鼠、停顿后起手分开处理',()=>{
 const send=(m,x,t)=>m.read({movementX:x,movementY:0,timeStamp:t}).dx
 const m=new LockedMotion();m.orbit=true
 m.beginCapture(120,1080)
 assert.equal(send(m,-996,122),0)
 assert.equal(send(m,-2,135),-2)
 assert.equal(m.rejected,1)
 m.reset();m.beginCapture(120,1080)
 assert.equal(send(m,920,123)+send(m,235,140),1155)
 assert.equal(m.rejected,0)
 m.reset();m.beginCapture(120,1080)
 assert.equal(send(m,730,121),730)
 m.reset();m.beginCapture(120,1080)
 assert.equal(send(m,990,270),990)
 m.reset();m.beginCapture(120,1080)
 assert.equal(send(m,2,121)+send(m,985,122)+send(m,2,124),4)
 m.reset()
 assert.equal(send(m,1,1)+send(m,1,9)+send(m,675,107),677)
 m.reset();m.beginCapture(120,1080)
 m.reset()
 assert.equal(send(m,995,125),995)
})

test('R12.1 · 真实机位起手，五机斜下可稳定捕获，左右镜像，不靠近地辅助',()=>{
 for(const jet of jetIds){
   const a=flight({jet,full:true,clock:5}),b=flight({jet,full:true,clock:7})
   for(const m of [a,b]){
     assert.ok(m.held>0&&m.held<1.3,JSON.stringify({jet,m}))
     assert.ok(m.peakAfter<2.2&&m.assist===0&&!m.stall&&!m.reason)
   }
   assert.ok(abs(a.held-b.held)<.04)
 }
})

test('R12.1 · 复飞逆翎横切后 1 像素微调，不触发反向整滚',()=>{
 function rerun(original,sign,fine){
   const {a,move,tick}=scene({original,full:true}),bank=[]
   for(let i=0;i<86;i++){
     move(sign*(i<13?17:i<39?0:i<59?-2:i===59?fine:0),i<13?19:0)
     tick();bank.push(a.bank)
   }
   return bank
 }
 for(const sign of [-1,1]){
   for(const original of [true,false]){
     const a=rerun(original,sign,0),b=rerun(original,sign,1)
     assert.deepEqual(a.slice(0,59),b.slice(0,59))
     const diff=Math.max(...a.map((x,i)=>abs(angle(x-b[i]))*deg))
     assert.ok(original?diff>100:diff<1,JSON.stringify({sign,original,diff}))
   }
 }
})

test('R12.1 · 五机跟瞄，分帧输入和停手，机翼不为小幅修正反复大摆',()=>{
 for(const jet of jetIds)for(const fps of [12,20,60]){
   const r=pan({jet,fps,v:235,rate:9})
   assert.ok(r.mean<.5&&r.stop<.65&&r.backtrack<4,JSON.stringify({jet,fps,r}))
 }
})

test('R12.1 · 五机 135° 后向指令在原动力与受力下完成，越顶、反向、侧向、斜下能重新瞄稳',()=>{
 for(const jet of jetIds)for(const clock of [12,3,5,6,7,9]){
   const r=flight({jet,clock,angle:135,y:2200,v:218,duration:1,time:13,boost:true,throttle:1,settle:3})
   assert.ok(r.held&&r.held<10&&r.stall<3&&!r.reason,JSON.stringify({jet,clock,r}))
 }
})

test('R12.1 · 六张地图关闭低空辅助、近山重生、受迫转向穿过正后方和边界收回白圈',()=>{
 const routes=ridgeSet()
 const examples=arenaIds.map(map=>routes.find(q=>q.map===map&&q.dx===13))
 for(const route of [...examples,
    {map:'canyon',x:1846.16,z:-1278.08,y:468.4,heading:122.84,v:185,jet:'wisp',dx:13,protect:true},
    {map:'coast',x:-2738.7,z:558.24,y:513.9,heading:.046,v:265,jet:'raven',dx:-9,protect:true,view:'cockpit'},
    {map:'coast',x:180,z:-7720,y:1200,v:265,dx:21,protect:false}]){
   const r=ridge(route)
   assert.equal(r.n,360)
   assert.equal(r.jumps,0,JSON.stringify(r))
   assert.ok(r.peakHeld<.0001)
   if(route.protect)assert.ok(r.assists>0)
   else assert.equal(r.assists,0)
   if(route.z===-7720)assert.ok(r.auto>0)
 }
})

test('R12.1 · 飞控只输出既有操纵轴，AI 规则和接管前缀可复算',async()=>{
 const {loadEngine,buildEngine}=await import('../../tools/raid/train.mjs')
 const archive=await loadEngine(await buildEngine())
 const {a,move,tick,s,pilot}=scene({full:true})
 const rec=new archive.Recorder(s.config)
 for(let i=0;i<360;i++){
   move(i<30?21:i<100?0:-1,i<30?-10:0)
   if(i===120||i===160)pilot.input('KeyA',i===120)
   const cmd=tick();rec.append(s)
   assert.equal(cmd.lowAssist,false)
   assert.ok(!cmd.manual)
 }
 const tape=rec.finish(s),p=new archive.Projection(tape)
 assert.ok(p.index())
 assert.equal(tape.format,'AA-R12')
 for(const i of [300,128,18,349,50,tape.ticks])assert.equal(p.seek(i).tick,i)
 assert.equal(p.state.p[1].life,a.life)
 assert.ok(abs(p.state.p[1].x-a.x)<.00001)
})
