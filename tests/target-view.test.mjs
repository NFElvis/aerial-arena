import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {clone,create,HZ,openView,position,step} from '../src/core.ts'
import {chase} from '../src/chase.ts'
import {FlightControls,followVisible} from '../src/controls.ts'
import {interpolate} from '../src/interpolate.ts'
import {bindingFor,defaults,fromSaved,rebind,saveBindings} from '../src/bindings.ts'
import {TargetView,ViewHold} from '../src/targetView.ts'

const camera=()=>new PerspectiveCamera(56,16/9,.35,48000)
const match=()=>create(false,0,{physics:'realistic',map:'coast',blue:{jet:'falcon'}})

test('按住观察时可先 S 后 D 或先 D 后 S，松开任意一键不影响另一轴',()=>{
  for(const code of ['KeyY','KeyT'])for(const expert of [false,true])
  for(const order of [['KeyS','KeyD'],['KeyD','KeyS']]){
    const map={...defaults(),targetView:code},s=match(),plain=clone(s),cam=camera(),view=new TargetView()
    const ctl=new FlightControls(),other=new FlightControls()
    ctl.down(bindingFor(map,code,false),expert)
    const first=bindingFor(map,order[0],false),second=bindingFor(map,order[1],false)
    for(let i=0;i<54;i++){
      for(const input of [ctl,other]){
        if(i===5)input.down(first,expert)
        if(i===21)input.down(second,expert)
        if(i===41)input.keys.delete(first)
      }
      const cmd=ctl.steer(s.p[0],expert,[0,0])
      if(i>=21&&i<41){assert.equal(cmd.up,1);assert.equal(cmd.bankKey,1)}
      if(i>=41){assert.equal(cmd.up,Number(second==='pull'));assert.equal(cmd.bankKey,Number(second==='bankRight'))}
      step(s,[cmd,{}])
      step(plain,[other.steer(plain.p[0],expert,[0,0]),{}])
      draw(view,cam,s,i/HZ,ctl.keys.has('targetView'))
      assert.ok(view.active)
      assert.deepEqual(s.p[0],plain.p[0])
    }
    assert.ok(s.p[0].bank<-.4)
  }
})
function draw(view,cam,s,t,held=true){
  const [a,b]=s.p
  chase(cam,a,t,1,false,false)
  view.apply(cam,a,b,t,held)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
  const screen=p=>{
    const q=position(p).project(cam)
    return new Vector3(q.x*640,q.y*360,0)
  }
  return [screen(a),screen(b)]
}

test('目标视角与回放接管按场景分开，旧存档的 Y 可保留，新键可改绑',()=>{
  const keys=defaults()
  assert.equal(bindingFor(keys,'KeyY',false),undefined)
  assert.equal(bindingFor(keys,'KeyY',true),undefined)
  assert.equal(bindingFor(keys,'KeyT',false),'targetView')
  assert.equal(bindingFor(keys,'KeyT',true),'take')
  const old={...keys,look:'KeyY'}
  delete old.targetView
  const restored=fromSaved(JSON.stringify(old))
  assert.equal(restored.look,'KeyY')
  assert.equal(bindingFor(restored,restored.targetView,false),'targetView')
  const edited=rebind(keys,'targetView','Mouse1').map
  assert.equal(fromSaved(saveBindings(edited)).targetView,'Mouse1')
})

test('手柄 Y 短按不切镜头，长按触发，松开、暂停、断连后不残留',()=>{
  const input=new ViewHold(),pad={index:0,buttons:[{},{},{},{pressed:false}]}
  const press=(pressed,t)=>{pad.buttons[3].pressed=pressed;return input.held(pad,t)}
  assert.equal(press(false,0),false)
  assert.equal(press(true,20),false)
  assert.equal(press(true,239),false)
  assert.equal(press(true,240),true)
  assert.equal(input.active,true)
  assert.equal(press(false,250),false)
  assert.equal(input.cycleTarget,false)
  assert.equal(press(true,260),false)
  assert.equal(press(true,500),true)
  input.reset()
  assert.equal(press(true,800),false)
  assert.equal(input.held(null,900),false)
  assert.equal(press(true,1200),false)
  assert.equal(press(false,1250),false)
  assert.equal(input.cycleTarget,false)
})

test('Y 只在短按松开时请求一次换目标，跨过 220 毫秒的掉帧不会误判',()=>{
  for(const duration of [30,219,220,400]){
    const input=new ViewHold(),pad={index:1,buttons:[{},{},{},{pressed:false}]}
    input.held(pad,0)
    pad.buttons[3].pressed=true
    assert.equal(input.held(pad,10),false)
    assert.equal(input.cycleTarget,false)
    pad.buttons[3].pressed=false
    assert.equal(input.held(pad,10+duration),false)
    assert.equal(input.cycleTarget,duration<220)
    input.held(pad,11+duration)
    assert.equal(input.cycleTarget,false)
  }
})

test('两机使用同一插值帧，翻滚变速时本机投影稳定、对手居中且不改写快照',()=>{
  const state=match(),view=new TargetView(),cam=camera()
  state.p[0].y=2200;state.p[1].y=2530
  let last,peak=0,centre=0
  for(let i=0;i<300;i++){
    const prev=clone(state)
    step(state,[{manual:true,right:Math.sin(i/43)*.85,up:.42*Math.sin(i/74),lever:1},{right:-.7,up:.2,lever:.6}])
    for(const f of [.02,.37,.91]){
      const s=interpolate(prev,state,f),copy=i===150?clone(s):null
      const [own,rival]=draw(view,cam,s,(i+f)/HZ)
      if(copy)assert.deepEqual(s,copy)
      if(i>HZ){
        peak=Math.max(peak,own.distanceTo(last))
        centre=Math.max(centre,rival.length())
        assert.ok(own.y< -140&&own.y> -195)
      }
      last=own
    }
  }
  assert.ok(peak<.1&&centre<.1,JSON.stringify({peak,centre}))
})

test('R 或触屏辅助跟随在遮挡时交还方向，同按 Y 也不读取山后位置',()=>{
  const [a,b]=create(false,0,{physics:'realistic',map:'pillars'}).p
  const input=new FlightControls()
  input.down('targetView',false)
  input.down('follow',false)
  const steer=()=>input.steer(a,false,[0,0],followVisible(a,b))
  const first=steer()
  assert.equal(input.following,false)
  assert.equal(first.right,0)
  b.x+=400
  assert.deepEqual(steer(),first)
  b.y=3100
  assert.ok(steer().right>0&&input.following)
  b.life=0
  assert.deepEqual(steer(),first)
})

test('山后按住 T 无法跟踪，遮挡后两条不同的隐藏航迹产生同一组镜头',()=>{
  const s=create(false,0,{physics:'realistic',map:'pillars'}),[a,b]=s.p
  const view=new TargetView(),cam=camera()
  assert.equal(openView(a,b),false)
  for(let i=0;i<60;i++)draw(view,cam,s,i/HZ)
  assert.equal(view.active,false)
  function track(dx){
    const scene=clone(s),v=new TargetView(),c=camera(),other=scene.p[1]
    other.y=3100
    assert.ok(openView(scene.p[0],other))
    for(let i=0;i<60;i++)draw(v,c,scene,i/HZ)
    assert.ok(v.active)
    other.y=b.y
    const frames=[]
    for(let i=60;i<100;i++){
      other.x=b.x+dx*(i-59)/40
      assert.equal(openView(scene.p[0],other),false)
      draw(v,c,scene,i/HZ)
      frames.push([...c.position.toArray(),...c.quaternion.toArray()])
    }
    assert.equal(v.active,false)
    return frames
  }
  assert.deepEqual(track(0),track(400))
})

test('越顶和近距离交错不翻镜，松开后回到原追尾机位',()=>{
  const s=match(),[a,b]=s.p,view=new TargetView(),cam=camera()
  Object.assign(a,{x:0,y:3000,z:0})
  let prev
  for(let i=0;i<270;i++){
    const z=i<150?(i-90)*4:0
    Object.assign(b,{x:i<150?0:200-i,y:a.y+(i<150?350:2),z})
    draw(view,cam,s,i/HZ)
    if(prev)assert.ok(prev.angleTo(cam.quaternion)<.18,'镜头跳变 '+i)
    prev=cam.quaternion.clone()
  }
  for(let i=270;i<=330;i++)draw(view,cam,s,i/HZ,false)
  const normal=camera()
  chase(normal,a,330/HZ,1,false,false)
  assert.equal(view.active,false)
  assert.ok(cam.position.distanceTo(normal.position)<1e-6)
  assert.ok(cam.quaternion.angleTo(normal.quaternion)<1e-6)
})
