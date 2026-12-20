import test from 'node:test'
import assert from 'node:assert/strict'
import {clone,create,orientation,step} from '../src/core.ts'
import {FlightControls} from '../src/controls.ts'
import {touchFlight} from '../src/touchFlight.ts'
import {guns,missiles} from '../src/catalog.ts'
import {bindingFor,defaults,fromSaved,rebind,saveBindings} from '../src/bindings.ts'

class Surface extends EventTarget{
  hidden=false
  clientHeight=390
  style={setProperty:(key,value)=>{this.style[key]=value}}
  attrs={}
  setAttribute(k,v){this.attrs[k]=v}
  capture=new Set()
  hasPointerCapture(id){return this.capture.has(id)}
  setPointerCapture(id){this.capture.add(id)}
  releasePointerCapture(id){this.capture.delete(id)}
  getBoundingClientRect(){return {top:200,left:20,width:100,height:100,bottom:300}}
}
function setup(chase=true,expert=false){
  const nodes=new Map(),get=id=>{
    if(!nodes.has(id))nodes.set(id,new Surface())
    return nodes.get(id)
  }
  const flight=create(true,0,{physics:'realistic'}),a=flight.p[0],c=new FlightControls(),events=[]
  const input=touchFlight(get,c,{
    driving:()=>true,pilot:()=>a,chase:()=>chase,expert:()=>expert,fire:held=>events.push(held),
    launch:()=>events.push('missile'),decoy:()=>events.push('flare'),
    flaps:()=>events.push('flaps'),reload:()=>events.push('reload'),
    group:()=>events.push('group'),pod:()=>events.push('pod')
  })
  input.sync()
  const send=(id,type,pointerId,x=0,y=0)=>get(id).dispatchEvent(Object.assign(new Event(type),
    {pointerId,button:0,clientX:x,clientY:y}))
  const command=()=>c.steer(a,expert,input.stick)
  return {flight,a,c,input,events,send,get,command}
}

test('打杆、开火时点按襟翼或装填，长按和第二根手指不会重复触发',()=>{
  const {get,send,events,command,input}=setup()
  assert.equal(get('touchTrim').hidden,true)
  send('pad','pointerdown',1,88,235)
  send('tf','pointerdown',2)
  for(const id of ['tflaps','treload']){
    send(id,'pointerdown',3)
    send(id,'pointerdown',4)
    send(id,'pointermove',3,42,0)
    send(id,'pointerup',4)
    assert.equal(get(id).attrs['data-held'],'true')
    send(id,'pointerup',3)
    assert.equal(get(id).attrs['data-held'],'false')
  }
  assert.ok(command().right>0)
  assert.deepEqual(events,[true,'flaps','reload'])
  input.clear()
  assert.deepEqual(events,[true,'flaps','reload',false])
  assert.equal(get('tf').attrs['data-held'],'false')
})

test('襟翼键表示实际放出比例，高速待放、减速放出与收回不依赖油门变化',()=>{
  const {get,input,flight,a}=setup()
  const state=()=>get('tflaps').attrs['data-state']
  const press=()=>get('tflaps').attrs['aria-pressed']
  const readout=()=>get('flapRead').textContent
  assert.equal(press(),'false')
  // This fixture flies along -Z. The next frame derives airspeed from velocity.
  Object.assign(a,{speed:250,vz:-250})
  step(flight,[{flaps:true},{}]);input.sync()
  assert.equal(state(),'wait');assert.equal(readout(),'待放');assert.equal(press(),'true')
  Object.assign(a,{speed:145,vz:-145})
  for(let i=0;i<35;i++){
    step(flight,[{flaps:true},{}]);input.sync()
    assert.equal(readout(),Math.round(a.flapPosition*100)+'%')
  }
  assert.equal(readout(),'100%')
  step(flight,[{flaps:false},{}]);input.sync()
  assert.equal(state(),'closing');assert.equal(press(),'false')
  for(let i=0;i<22;i++)step(flight,[{},{}])
  input.sync()
  assert.equal(state(),'idle');assert.equal(readout(),'')
})

test('装填进度、剩余弹量、导弹锁定、诱饵恢复与联动均随当前战机更新',()=>{
  const {get,input,flight,a}=setup()
  const state=id=>get(id).attrs['data-state']
  const clip=guns[a.gun].clip
  assert.equal(state('treload'),'full')
  step(flight,[{fire:true},{}]);input.sync()
  assert.equal(get('roundsRead').textContent,String(clip-1))
  assert.equal(state('treload'),'idle')
  step(flight,[{reload:true},{}]);input.sync()
  assert.ok(a.reload>0);assert.equal(state('treload'),'busy')
  assert.match(get('reloadRead').textContent,/^\d\.\ds$/)
  while(a.reload)step(flight,[{},{}])
  input.sync()
  assert.equal(get('roundsRead').textContent,String(clip))
  assert.equal(state('treload'),'full')
  assert.equal(get('reloadRead').textContent,'')
  Object.assign(a,{flareCD:91,flares:1,lock:missiles[a.missile].lock,flight:0,recycle:0,podLinked:true})
  input.sync()
  assert.equal(get('decoyRead').textContent,'1.6s')
  assert.equal(state('tm'),'locked')
  assert.equal(get('tswap').attrs['aria-pressed'],'true')
  Object.assign(a,{flight:15,flares:0,podLinked:false})
  input.sync()
  assert.equal(state('tm'),'away')
  assert.equal(state('td'),'empty')
  assert.equal(get('tswap').attrs['aria-pressed'],'false')
})

test('触控专家可同时滚转、俯仰和踩舵，按住回正不退出专家，取消触点无残留',()=>{
  const {get,input,send,command,c}=setup(true,true)
  assert.equal(get('touchTrim').hidden,false)
  send('pad','pointerdown',1,102,220)
  send('tyawLeft','pointerdown',2)
  const combined=command()
  assert.ok(combined.manual&&combined.right>0&&combined.up>0&&combined.rudder===-1)
  send('tyawLeft','pointercancel',2)
  assert.equal(command().rudder,0)
  send('tyawRight','pointerdown',3);send('tyawRight','pointerup',3)
  assert.equal(command().rudder,1);assert.equal(command().rudder,0)
  send('tlevel','pointerdown',4)
  const recovering=command()
  assert.ok(!recovering.manual&&recovering.level)
  send('tlevel','lostpointercapture',4)
  assert.ok(command().manual&&!command().level)
  send('tyawLeft','pointerdown',5);input.clear()
  assert.equal(command().rudder,0)
  c.down('yawRight',true)
  send('tyawRight','pointerdown',6);send('tyawRight','pointerup',6)
  assert.equal(command().rudder,1);assert.equal(command().rudder,1)
})

test('滑杆从怠速到满油门可保持，临时加速保留中途改过的预设',()=>{
  const {flight,a,c,input,send,get,command}=setup()
  const shown=()=>get('touchPower').attrs['aria-valuenow']
  assert.equal(shown(),'50')
  send('touchPower','pointerdown',1,20,300)
  assert.equal(command().lever,-1)
  send('touchPower','pointermove',1,20,170)
  assert.equal(command().lever,1)
  send('touchPower','pointermove',1,20,273)
  send('touchPower','pointerup',1)
  for(let i=0;i<90;i++)step(flight,[command(),{}])
  assert.equal(shown(),'27')
  assert.equal(a.lever,-.46)
  send('tb','pointerdown',2)
  assert.equal(command().boost,false)
  for(let i=0;i<160;i++)step(flight,[command(),{}])
  assert.ok(a.boosting)
  assert.equal(a.savedLever,-.46)
  send('touchPower','pointerdown',3,28,218)
  send('touchPower','pointerup',3)
  assert.equal(command().lever,1)
  assert.equal(command().savedLever,.64)
  assert.equal(shown(),'82')
  send('tb','pointerup',2)
  assert.equal(command().lever,.64)
  assert.equal(command().boost,false)
  input.clear();c.clear()
  assert.equal(command().lever,.64)
  c.wheel(-1);input.sync()
  assert.equal(shown(),'87')
  c.resumePower(a);input.sync()
  assert.equal(shown(),'27')
})

test('按住摇杆时环视能越过正后方，镜头保持天空方向，飞行轨迹与不环视完全一致',()=>{
  const {flight,a,c,input,send,command}=setup()
  const reference=clone(flight),other=new FlightControls()
  send('pad','pointerdown',1,96,235)
  send('hud','pointerdown',2,250,192)
  send('hud','pointermove',2,252,193)
  assert.equal(c.freeLook,false)
  send('hud','pointermove',2,411,182)
  assert.ok(c.look[0]<-2&&c.look[1]<0)
  send('hud','pointermove',2,490,182)
  assert.ok(c.look[0]>2)
  const aim=()=>orientation(a,a.horizon).multiply(c.viewAngles(a).relative)
  const original=aim()
  for(let i=0;i<64;i++){
    c.center(1/60,false)
    step(flight,[command(),{}])
    step(reference,[other.steer(reference.p[0],false,[26/42,15/42]),{}])
    assert.ok(original.angleTo(aim())<1e-6)
  }
  assert.deepEqual(flight,reference)
  send('hud','pointerup',2)
  assert.ok(!c.freeLook&&input.stick[0]>0)
  c.center(1/60,false)
  assert.ok(c.viewAngles(a).returning)
  send('pad','pointerup',1)
  for(let i=0;i<60;i++)c.center(1/60,false)
  assert.deepEqual(c.viewAngles(a),[0,0])
  assert.deepEqual(input.stick,[0,0])
})

test('三个触点互不抢占，转屏或失去捕获后旧手指无法再次打杆、开火或转动镜头',()=>{
  const {c,input,events,send,get,command}=setup(false)
  send('pad','pointerdown',10,105,235)
  send('hud','pointerdown',11,230,200)
  send('hud','pointermove',11,125,20)
  send('tf','pointerdown',12)
  assert.ok(c.look[0]>0&&c.look[1]===-1.49)
  send('pad','pointerdown',20,20,210)
  send('pad','pointerup',20)
  send('hud','pointermove',12,0,800)
  assert.ok(command().right>0&&c.look[1]===-1.49)
  send('tf','lostpointercapture',12)
  send('tf','pointerup',12)
  send('tb','pointerdown',13)
  send('tf','pointerdown',14)
  assert.ok(c.freeLook&&command().lever===1)
  assert.match(get('stickKnob').style.transform,/^translate/)
  input.clear();c.clear()
  assert.deepEqual(events,[true,false,true,false])
  assert.equal(get('stickKnob').style.transform,'')
  send('pad','pointermove',10,113,200)
  send('hud','pointermove',11,300,140)
  send('tf','pointerup',14)
  assert.deepEqual(input.stick,[0,0])
  assert.equal(c.freeLook,false)
  assert.equal(command().lever,0)
  send('hud','pointerdown',17,360,210)
  send('hud','pointermove',17,260,150)
  send('hud','pointercancel',17)
  assert.equal(c.freeLook,false)
  for(const id of ['tm','td','tgroup','tswap']){
    send(id,'pointerdown',18);send(id,'pointerup',18)
  }
  assert.deepEqual(events,[true,false,true,false,'missile','flare','group','pod'])
})

test('R 装填主武器，旧默认键位释放 B，已有自定义 R 和新选的 B 都能保留',()=>{
  const prior={...defaults(),reload:'KeyB',follow:'KeyR',layoutVersion:4}
  for(const map of [defaults(),fromSaved(JSON.stringify(prior))]){
    assert.ok(!Object.hasOwn(map,'follow'))
    assert.equal(bindingFor(map,'KeyR',false),'reload')
    assert.equal(bindingFor(map,'KeyB',false),undefined)
    assert.equal(bindingFor(map,'KeyR',true),undefined)
    assert.equal(bindingFor(map,'KeyT',false),'targetView')
    const state=create(false,4,{physics:'realistic'}),a=state.p[0]
    step(state,[{fire:true},{}])
    step(state,[{[bindingFor(map,'KeyR',false)]:true},{}])
    assert.ok(a.reload>0)
  }
  const custom=fromSaved(JSON.stringify({...prior,follow:'KeyG',flare:'KeyR',look:'KeyU'}))
  assert.equal(custom.flare,'KeyR')
  assert.equal(custom.reload,'KeyB')
  assert.equal(custom.look,'KeyU')
  assert.equal(fromSaved(JSON.stringify({...prior,reload:'KeyU'})).reload,'KeyU')
  const next=rebind(defaults(),'reload','KeyB').map
  assert.deepEqual(fromSaved(saveBindings(next)),next)
})
