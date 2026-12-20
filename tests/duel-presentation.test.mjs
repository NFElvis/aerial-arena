import {contactPoint} from '../src/contactArt.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {HZ,LIMIT,clone,create,step} from '../src/core.ts'
import {spawnPiece} from '../src/projectiles.ts'
import {closingTime} from '../src/duelHud.ts'
import {advanceEnding,endingOffset,endingPlan,endingShot,practiceDuration} from '../src/duelEnd.ts'
import {edgeMarkerY} from '../src/flightLabels.ts'
import {Hud} from '../src/hud.ts'
import {exhibition} from '../src/exhibition.ts'
import {configure} from '../src/catalog.ts'
import {Effects} from '../src/effects.ts'
import {PerspectiveCamera,Scene} from 'three'
import {defaults,legends} from '../src/bindings.ts'
import {reviewLayers,stepRate} from '../src/reviewInterface.ts'

test('慢放读数区分接触前后几毫秒与准确的出局时刻',()=>{
  assert.equal(endingOffset(-.0046),'−5 毫秒')
  assert.equal(endingOffset(-.00002),'−1 毫秒')
  assert.equal(endingOffset(0),'出局瞬间')
  assert.equal(endingOffset(.075),'+75 毫秒')
  assert.equal(endingOffset(.325),'+0.33 秒')
})

test('末段 30 秒进入，最后 10 秒强调，回拨、暂停与自由飞行各自独立',()=>{
  const s=create()
  s.tick=LIMIT-30*HZ-1
  assert.equal(closingTime(s),null)
  s.tick++
  assert.deepEqual(closingTime(s),{ticks:1800,entering:true,urgent:false})
  const before=clone(s)
  s.tick=LIMIT-10*HZ
  assert.deepEqual(closingTime(s),{ticks:600,entering:false,urgent:true})
  assert.deepEqual(closingTime(before),{ticks:1800,entering:true,urgent:false})
  s.tick=LIMIT
  assert.equal(closingTime(s).ticks,0)
  s.free=true
  assert.equal(closingTime(s),null)
})

function drawAt(s,x,y,focus=0){
  const labels=[],gradient=()=>({addColorStop(){}})
  let dx=0,dy=0
  const stack=[]
  const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,
    save(){stack.push([dx,dy])},restore(){[dx,dy]=stack.pop()},translate(x,y){dx+=x;dy+=y},
    fillText:(t,x,y)=>labels.push([t,dx+x,dy+y])},{get:(o,k)=>o[k]??(()=>{})})
  const hud=new Hud({getContext:()=>ctx},legends(defaults()))
  const view={width:1280,height:720,glance:false,goal:null,
    project:v=>Math.abs(v.z-s.p[1-focus].z)<.1?{x,y,back:false}:{x:640,y:318,back:false}}
  hud.draw(s,view,focus,0,['蓝方','红方'],false,false,false,[],0,false)
  return labels
}
test('机况跟随敌机并保留离屏读数，换席显示另一架，末段只显示一只居中时钟',()=>{
  const s=create(false,0,{physics:'realistic'})
  s.p[0].life=72;s.p[1].life=43
  const pos=(x,focus)=>drawAt(s,x,255,focus).find(([v])=>v===(focus?'72%':'43%'))
  // Keep the whole label on its own side, even when avoiding a speed tape.
  assert.ok(pos(390,0)[1]<560&&pos(930,0)[1]>800)
  assert.ok(pos(1400,0)[1]>1100&&pos(390,1)[1]<560)
  assert.ok(drawAt(s,930,255).find(([t])=>t==='02:30')[1]<100)
  s.tick=LIMIT-30*HZ
  const labels=drawAt(s,930,255)
  assert.ok(labels.some(([t,x])=>t==='30'&&x===640)&&!labels.some(([t])=>t==='00:30'))
  assert.ok(labels.some(([t])=>t==='最后')&&labels.some(([t])=>t==='秒'))
  s.tick+=21*HZ
  assert.deepEqual(drawAt(s,930,255).filter(([t])=>t==='00:09').map(p=>p[1]),[640])
})

test('观战速度双向逐档切换，到顶到底都不会循环，中间恢复原速',()=>{
  const rates=[.25,.5,1,2,4]
  for(const [i,rate] of rates.entries()){
    assert.equal(stepRate(rate,1),rates[Math.min(i+1,4)])
    assert.equal(stepRate(rate,-1),rates[Math.max(i-1,0)])
    assert.equal(stepRate(rate,0),1)
  }
})

test('观战显示偏好仅接受已知项，旧记录和损坏数据默认显示原有界面',()=>{
  const defaults=reviewLayers()
  assert.ok(Object.values(defaults).every(Boolean))
  assert.deepEqual(reviewLayers('null'),defaults)
  assert.deepEqual(reviewLayers('{'),defaults)
  assert.deepEqual(reviewLayers('{"frame":false,"name":"false","foreign":false}'),{...defaults,frame:false})
})

test('观察镜头拉远后，距离条绕开前景机身，敌机框仍锚定敌机',()=>{
  const s=create(false,12,{map:'coast'})
  const gradient=()=>({addColorStop(){}})
  const bars=[],anchors=[]
  const g=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,
    fillRect(x,y,w,h){if(this.fillStyle==='#071424be')bars.push({x,y,w,h})},
    translate(x,y){anchors.push([x,y])}
  },{get:(obj,k)=>obj[k]??(()=>{})})
  const hud=new Hud({getContext:()=>g},legends(defaults()))
  hud.review=reviewLayers('{"aim":false,"radar":false}')
  const view={width:1120,height:630,glance:true,goal:null,rivalVisible:true,
    project:v=>Math.abs(v.z-s.p[1].z)<.1?{x:564,y:322,back:false}:{x:560,y:357,back:false}}
  hud.draw(s,view,0,8,['界鸥','旅者'],true,true,false,[],0,false)
  assert.ok(anchors.some(([x,y])=>x===564&&y===322))
  assert.equal(bars.length,1)
  const {x,y,w,h}=bars[0]
  assert.ok(x>600||x+w<520||y+h<336||y>378)
})

test('观战框、名称、距离、机况独立，临时全隐藏和真人接管不覆盖偏好',()=>{
  const s=create(false,0,{physics:'realistic'})
  s.p[1].life=26
  const gradient=()=>({addColorStop(){}})
  const labels=[],corners=[]
  const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,
    fillText:t=>labels.push(t),moveTo(x,y){
      if(x<=-20&&x>=-44&&Math.abs(y-x*.49)<1e-6)corners.push([x,y])
    }
  },{get:(obj,k)=>obj[k]??(()=>{})})
  const hud=new Hud({getContext:()=>ctx},legends(defaults()))
  const view={width:1280,height:720,glance:false,goal:null,rivalVisible:true,
    project:v=>Math.abs(v.z-s.p[1].z)<.1?{x:930,y:255,back:false}:{x:640,y:318,back:false}}
  const draw=(watch,replay,hidden=false)=>{
    labels.length=corners.length=0
    hud.draw(s,view,0,0,['游隼','夜枭'],watch,replay,hidden,[],0,false)
    return [corners.length,labels.some(t=>t.startsWith('夜枭')),labels.includes('26%'),
      labels.some(t=>/^\d+(\.\d+)? km$/.test(t))]
  }
  assert.deepEqual(draw(true,false),[4,true,true,true])
  for(const replay of [false,true])for(let mask=0;mask<16;mask++){
    const [frame,name,health,distance]=[1,2,4,8].map(bit=>!!(bit&mask))
    Object.assign(hud.review,{frame,name,health,distance,radar:false,status:false})
    assert.deepEqual(draw(true,replay),[frame?4:0,name,health,distance])
  }
  hud.review.frame=false
  draw(true,true,true);assert.equal(labels.length,0)
  assert.deepEqual(draw(true,true),[0,true,true,true])
  for(const key of Object.keys(hud.review))hud.review[key]=false
  draw(true,false);assert.equal(labels.length,0);assert.equal(corners.length,0)
  assert.deepEqual(draw(false,false),[4,true,true,true])
  assert.equal(hud.review.frame,false)
})

test('只提示命中，移除未命中和脱险文字，倒回、停止及独立命中开关可复现',()=>{
  const s=create(false,0,{physics:'realistic'}),pilot=s.p[0]
  const gradient=()=>({addColorStop(){}})
  const labels=[]
  const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,fillText:t=>labels.push(t)},
    {get:(obj,k)=>obj[k]??(()=>{})})
  const hud=new Hud({getContext:()=>ctx},legends(defaults()))
  const view={width:1280,height:720,glance:false,goal:null,rivalVisible:true,project:()=>({x:940,y:293,back:false})}
  const draw=(watch=false)=>{
    labels.length=0
    hud.draw(s,view,0,0,['游隼','夜枭'],watch,watch,false,[],0,false)
    return labels.join(' ')
  }
  for(const evadeKind of [0,1,2,3]){
    Object.assign(pilot,{evadeAge:.1,evadeKind,diverted:true,recycle:20,exitFrame:s.tick})
    for(const watch of [true,false])assert.doesNotMatch(draw(watch),/机动摆脱|来袭结束|干扰后脱险|撞击地形|未命中/)
  }
  spawnPiece(s,0,0)
  const target=s.p[1]
  Object.assign(s.projectiles[0],{x:target.x,y:target.y,z:target.z})
  step(s,[{},{}])
  pilot.scoreAge=1.24
  assert.match(draw(),/命中 机身受损/)
  assert.doesNotMatch(draw(),/机况.*−|阻力增大/)
  hud.review.alerts=false
  assert.match(draw(true),/命中 机身/)
  hud.review.hit=false
  assert.doesNotMatch(draw(true),/命中 机身|机况 −28/)
  assert.match(draw(),/命中 机身/)
  hud.review.hit=true
  const original=s.strikes
  for(const [age,visible] of [[1.5,false],[.85,true],[.4,true],[1.24,true]]){
    pilot.scoreAge=age
    assert.equal(draw(true).includes('命中 机身'),visible)
  }
  spawnPiece(s,0,-1)
  Object.assign(s.projectiles[0],{x:target.x,y:target.y,z:target.z})
  step(s,[{},{}])
  pilot.scoreAge=.85
  assert.match(draw(true),/命中 机身/)
  assert.doesNotMatch(draw(true),/机况.*−/)
  pilot.scoreAge=1.02
  assert.doesNotMatch(draw(true),/命中 机身/)
  s.strikes=original
  assert.match(draw(true),/命中 机身受损/)
})
test('上方画外箭头、下方读数和飞行警告不叠在一起',()=>{
  const lane={top:99,bottom:360}
  assert.equal(edgeMarkerY(518,58,960,lane),99)
  for(const height of [18,28]){
    const alert={y:106,half:94,height}
    const y=edgeMarkerY(518,58,960,lane,alert)
    assert.ok(y-16>alert.y+height)
    assert.equal(edgeMarkerY(80,58,960,lane,alert),99)
  }
})
test('时间到展示真实机况，比分相等和接管红方的判定独立',()=>{
  assert.equal(practiceDuration(1),'不足 0.1 秒')
  assert.equal(practiceDuration(6),'0.1 秒')
  assert.equal(practiceDuration(480),'8.0 秒')
  const s=create()
  s.tick=LIMIT-1;s.p[0].life=56;s.p[1].life=58
  step(s,[{},{}])
  const frames=[];frames[s.tick]=s
  const plan=endingPlan(s,0,1)
  assert.equal(plan.verdict,'胜利')
  assert.equal(endingPlan(s,0,null).verdict,'红方获胜')
  assert.equal(endingPlan(s,0,0).verdict,'落败')
  assert.ok(plan.timed&&plan.detail.includes(' 2 '))
  const still=endingShot(plan,frames,1)
  assert.ok(still.reveal&&!still.close&&!still.effect&&still.image===s)
  s.p[0].life=58;s.winner=2
  assert.equal(endingPlan(s,0,1).verdict,'平局')
  assert.equal(endingPlan(s,0,0).detail,'双方剩余机况相同')
})
test('终场只读最后 42 帧，从 0.4 倍平顺放慢至接触点，片段再短也不会越界',()=>{
  const s=create(false,31,{physics:'realistic'}),frames=[clone(s)]
  for(let i=0;i<82;i++){step(s,[{},{}]);frames.push(clone(s))}
  s.p[1].life=0
  step(s,[{},{}]);frames.push(clone(s))
  const before=structuredClone(frames),plan=endingPlan(s,0,0)
  assert.ok(!plan.timed&&plan.subject===1&&plan.pre===1.9)
  const a=endingShot(plan,frames,0),b=endingShot(plan,frames,.51)
  assert.equal(a.renderTick,s.tick-42)
  assert.ok(Math.abs(b.renderTick-a.renderTick-.51*HZ*.4)<1e-6)
  assert.ok(!b.reveal&&b.effect===0&&b.image.p[1].life>0)
  const mid=endingShot(plan,frames,plan.pre-.035)
  assert.ok(mid.renderTick>s.tick-1&&mid.renderTick<s.tick)
  assert.ok(mid.image.p[1].life>0&&mid.image.winner===null&&!mid.effect)
  const instant=endingShot(plan,frames,plan.pre)
  assert.ok(!instant.effect&&!instant.reveal&&instant.image===frames.at(-1))
  const approach=advanceEnding(plan,plan.pre-.2,.75)
  assert.ok(approach<plan.pre)
  const stop=advanceEnding(plan,approach,.75)
  assert.equal(stop,plan.pre)
  assert.equal(advanceEnding(plan,stop,.75),plan.burst)
  const hit=endingShot(plan,frames,plan.pre+.3)
  assert.ok(hit.effect>0&&!hit.reveal&&hit.image.p[1].life===0)
  assert.ok(endingShot(plan,frames,plan.burst+.36).reveal)
  for(const n of [0,1,3]){
    const first=s.tick-n
    const short=endingPlan(s,first,0)
    assert.equal(endingShot(short,frames,0).image.tick,first)
  }
  assert.deepEqual(frames,before)
  assert.throws(()=>endingPlan(frames[0],0,0))
})

test('云岬群岛实录在最后两帧之间连续变化，接触后才出现爆炸，拉远镜头不重复绘制尾迹',()=>{
  const frames=exhibition(1,configure({map:'coast',physics:'realistic'}))
  const final=frames.at(-1),plan=endingPlan(final,0,null)
  assert.equal(plan.wide,1)
  assert.equal(plan.lead,84)
  assert.equal(endingShot(plan,frames,0).renderTick,final.tick-84)
  const cut=advanceEnding(plan,.85,.34)
  assert.equal(cut,1)
  assert.equal(endingShot(plan,frames,cut).renderTick,final.tick-42)
  assert.equal(endingShot(plan,frames,cut-.01).establish,true)
  assert.equal(endingShot(plan,frames,cut).establish,false)
  let previous=-1
  for(let i=0;i<=360;i++){
    const at=plan.pre*i/360
    const shot=endingShot(plan,frames,at)
    assert.ok(shot.renderTick>=previous&&shot.renderTick<=final.tick)
    assert.deepEqual(shot,endingShot(plan,frames,at))
    previous=shot.renderTick
  }
  assert.ok(Math.abs(endingShot(plan,frames,plan.pre-.3).renderTick-(final.tick-.3*HZ*.04))<1e-6)
  const baseline=structuredClone(frames.slice(-2))
  const mark=final.contacts.find(m=>1-m.owner===plan.subject)
  assert.ok(mark)
  const anchor=contactPoint(mark,final.p[plan.subject])
  const d=[]
  for(const offset of [-.075,-.05,-.025,-.002]){
    const shot=endingShot(plan,frames,plan.pre+offset)
    assert.equal(shot.image.contacts.length,0)
    assert.ok(!shot.effect&&shot.image.p[plan.subject].life>0)
    const point=shot.image.projectiles.find(p=>p.id===mark.id)
    d.push(Math.hypot(point.x-anchor.x,point.y-anchor.y,point.z-anchor.z))
  }
  assert.ok(d.every((v,i)=>v>0&&(!i||v<d[i-1])))
  const impact=endingShot(plan,frames,plan.pre)
  assert.ok(impact.image.contacts.length&&!impact.effect)
  const fx=new Effects(new Scene()),cam=new PerspectiveCamera()
  for(const age of [.01,.25,.7]){
    const shot=endingShot(plan,frames,plan.burst+age)
    fx.draw(shot.image,frames,cam,720,shot.effect)
    assert.equal(fx.traces.count,0)
    assert.equal(fx.vapour.visible,false)
  }
  assert.deepEqual(frames.slice(-2),baseline)
})
