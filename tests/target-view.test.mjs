import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {clone,create,HZ,position,step} from '../src/core.ts'
import {chase} from '../src/chase.ts'
import {interpolate} from '../src/interpolate.ts'
import {bindingFor,defaults,fromSaved,rebind,saveBindings} from '../src/bindings.ts'
import {TargetView,ViewHold} from '../src/targetView.ts'

const camera=()=>new PerspectiveCamera(56,16/9,.35,48000)
const match=()=>create(false,0,{physics:'realistic',map:'coast',blue:{jet:'falcon'}})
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

test('目标视角不占用缓转和回放接管，旧存档的 Y 可保留，新键可改绑',()=>{
  const keys=defaults()
  assert.equal(bindingFor(keys,'KeyY',false),'targetView')
  assert.equal(bindingFor(keys,'KeyY',true),undefined)
  assert.equal(bindingFor(keys,'KeyT',false),'ease')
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
  assert.equal(press(false,250),false)
  assert.equal(press(true,260),false)
  assert.equal(press(true,500),true)
  input.reset()
  assert.equal(press(true,800),false)
  assert.equal(input.held(null,900),false)
  assert.equal(press(true,1200),false)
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
