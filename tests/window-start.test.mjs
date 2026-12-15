import assert from 'node:assert/strict'
import {test} from 'node:test'
import {FlightMouse,WindowStart} from '../src/mouseLock.ts'
import {markerLabel} from '../src/hud.ts'
import {create,step,HZ} from '../src/core.ts'
import {FlightControls} from '../src/controls.ts'

test('菜单回到画面中心的整段移动不应改变航向，到达后第一步立即有效',()=>{
  for(const start of [220,1060])for(const steps of [1,4,14,70]){
    const handoff=new WindowStart(),controls=new FlightControls()
    const s=create(true,0,{physics:'realistic'}),a=s.p[0]
    handoff.reset()
    const delta=(640-start)/steps
    for(let i=1;i<=steps;i++){
      if(handoff.steer(start+delta*i,360,delta,0,1280,720))
        controls.pointer(a,delta,0,720,1,0,false,true,1280)
      step(s,[controls.steer(a,false,[0,0]),{}])
    }
    assert.equal(a.yaw,0)
    assert.equal(controls.cursor.active,false)
    assert.ok(handoff.steer(652,360,12,0,1280,720))
    controls.pointer(a,12,0,720,1,0,false,true,1280)
    for(let i=0;i<HZ;i++)step(s,[controls.steer(a,false,[0,0]),{}])
    assert.ok(a.yaw<-.01)
  }
})
test('直接从中央起手、点击接管和重新进入窗口',()=>{
  const h=new WindowStart()
  h.reset();assert.equal(h.steer(820,400,180,40,1280,720),true)
  h.reset();assert.equal(h.steer(950,620,25,-12,1280,720),false)
  h.accept();assert.equal(h.steer(970,600,20,-20,1280,720),true)
  h.reset();assert.equal(h.steer(655,354,180,0,1280,720),false)
  assert.equal(h.steer(675,355,20,1,1280,720),true)
})
test('从暂停和下方接管按钮纵向回中，最后一段也不能误触发俯仰',()=>{
  for(const sign of [1,-1]){
    const h=new WindowStart()
    h.reset()
    for(let i=24;i>=0;i--)assert.equal(h.steer(640,360+sign*i*10,0,-sign*10,1280,720),false)
    assert.ok(h.steer(640,351,0,-9,1280,720))
  }
})
test('窗口激活只消耗首次定位点击，锁鼠待定、失败、重试都不再阻断绑定输入',()=>{
  const start=new WindowStart(),doc=new EventTarget()
  doc.hasFocus=()=>true
  let attempts=0
  const mouse=new FlightMouse({ownerDocument:doc,focus(){},requestPointerLock(){attempts++}},()=>{},()=>{})
  try{
    mouse.enter(false)
    start.reset()
    assert.ok(start.activate(mouse))
    assert.equal(mouse.state,'pending')
    assert.equal(start.activate(mouse),false)
    doc.dispatchEvent(new Event('pointerlockerror'))
    assert.equal(mouse.state,'failed')
    assert.equal(start.activate(mouse),false)
    mouse.request()
    assert.equal(start.activate(mouse),false)
    assert.equal(attempts,2)
    mouse.enter(false)
    start.reset()
    assert.ok(start.steer(650,360,10,0,1280,720))
    assert.equal(start.activate(mouse),false)
    assert.equal(attempts,2)
  }finally{mouse.leave()}
})
test('目标文字近仪表时移向内侧，正常位置仍沿用原来的上下排版',()=>{
  const tapes=[{x:238,y:360},{x:1042,y:360}]
  const left=markerLabel(249,331,24,1280,tapes)
  const right=markerLabel(1031,331,24,1280,tapes)
  assert.ok(left.x-238>=80&&left.dir===1)
  assert.equal(left.x,1280-right.x)
  assert.equal(right.dir,-1)
  assert.equal(markerLabel(640,331,24,1280,tapes),undefined)
  assert.equal(markerLabel(239,150,24,1280,tapes),undefined)
})
