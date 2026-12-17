import {test} from 'node:test'
import assert from 'node:assert/strict'
import {MenuPad} from '../src/padMenu.ts'
import {FlightPad,standardPad} from '../src/gamepad.ts'
import {create} from '../src/core.ts'
import {activeCount,nextType,recipes,specials} from '../src/payload.ts'
import {setStores} from '../src/stores.ts'

function setup(){
  const menu=new MenuPad()
  const pad={index:1,connected:true,mapping:'standard',axes:[0,0],buttons:Array.from({length:17},()=>({pressed:false}))}
  const poll=(screen='lobby',now=0)=>menu.poll(standardPad({getGamepads:()=>[null,pad]}),screen,now)
  poll()
  return {pad,poll}
}

test('菜单只连发方向键，A / B / 肩键 / Start 每次按下一次',()=>{
  const {pad,poll}=setup()
  for(const [i,key] of [[0,'Enter'],[1,'Escape'],[4,'Previous'],[5,'Next'],[9,'Start'],
    [12,'ArrowUp'],[13,'ArrowDown'],[14,'ArrowLeft'],[15,'ArrowRight']]){
    pad.buttons[i].pressed=true
    assert.equal(poll(),key)
    assert.equal(poll('lobby',350),undefined)
    assert.equal(poll('lobby',400),i>=12?key:undefined)
    assert.equal(poll('lobby',450),undefined)
    pad.buttons[i].pressed=false
    poll()
  }
})

test('左摇杆过滤漂移，斜推只走主轴，回中后可以再移',()=>{
  const {pad,poll}=setup()
  pad.axes=[.23,-.14]
  assert.equal(poll(),undefined)
  pad.axes=[.61,-.88]
  assert.equal(poll(),'ArrowUp')
  pad.axes=[-.8,.24]
  assert.equal(poll(),'ArrowLeft')
  pad.axes=[0,0]
  assert.equal(poll(),undefined)
  pad.axes=[0,.9]
  assert.equal(poll(),'ArrowDown')
})

test('摇杆临界抖动与斜向摆动不会跳格，持续推杆按 380 / 135 毫秒连发',()=>{
  const {pad,poll}=setup()
  const move=(x,y,t)=>{pad.axes=[x,y];return poll('lobby',t)}
  assert.equal(move(0,.54,0),undefined)
  assert.equal(move(0,.56,10),'ArrowDown')
  for(const t of [26,42,58,74])assert.equal(move(0,t===42?.56:.54,t),undefined)
  assert.equal(move(.69,.65,100),undefined)
  assert.equal(move(.62,.71,200),undefined)
  assert.equal(move(0,.9,389),undefined)
  assert.equal(move(0,.9,390),'ArrowDown')
  assert.equal(move(0,.9,524),undefined)
  assert.equal(move(0,.9,525),'ArrowDown')
  assert.equal(move(0,.3,550),undefined)
  assert.equal(move(0,.9,560),'ArrowDown')
  pad.buttons[0].pressed=true
  assert.equal(poll('lobby',570),'Enter')
  pad.buttons[0].pressed=false
  assert.equal(poll('lobby',580),undefined)
  assert.equal(move(0,.9,1200),undefined)
  move(0,0,1220)
  assert.equal(move(-.9,0,1240),'ArrowLeft')
})

test('飞行、暂停、断连和切页之间按住的键不穿透，非标准布局不触发',()=>{
  const {pad,poll}=setup()
  pad.buttons[9].pressed=true
  assert.equal(poll(),'Start')
  assert.equal(poll('paused',500),undefined)
  pad.buttons[9].pressed=false
  poll('paused')
  pad.buttons[0].pressed=true
  assert.equal(poll('paused'),'Enter')
  assert.equal(poll('flight'),undefined)
  pad.mapping=''
  assert.equal(poll('lobby'),undefined)
  pad.mapping='standard'
  assert.equal(poll('lobby'),undefined)
  pad.buttons[0].pressed=false
  poll()
  pad.buttons[13].pressed=true
  assert.equal(poll(),'ArrowDown')
  assert.equal(poll('settings',600),undefined)
})

test('飞行中带杆或持续按 A 仍能按 Start 暂停，松开前不重复',()=>{
  const {pad,poll}=setup()
  pad.axes[0]=.9
  pad.buttons[0].pressed=true
  assert.equal(poll('flight'),undefined)
  pad.buttons[9].pressed=true
  assert.equal(poll('flight'),'Start')
  assert.equal(poll('flight',600),undefined)
  assert.equal(poll('paused',610),undefined)
})

test('整备确认不穿透到飞行，X 在所有预设和混合挂载中跳过空组',()=>{
  const {pad,poll}=setup(),reader=new FlightPad()
  const sample=()=>reader.poll({getGamepads:()=>[pad]},false)
  poll('prep')
  for(const [i,key] of [[5,'Next'],[13,'ArrowDown'],[15,'ArrowRight'],[0,'Enter']]){
    pad.buttons[i].pressed=true
    assert.equal(poll('prep'),key)
    assert.equal(poll('prep',100),undefined)
    pad.buttons[i].pressed=false
    poll('prep')
  }
  pad.buttons[0].pressed=true
  assert.equal(poll('prep'),'Enter')
  assert.equal(poll('flight'),undefined)
  assert.equal(sample(),undefined)
  pad.buttons[0].pressed=false
  sample()
  for(const {pack} of [...recipes,{pack:'PPDDRRMN'}]){
    const groups=specials.filter(id=>activeCount(pack,id))
    for(const [start,missile] of groups.entries()){
      const plane=create(false,0,{blue:{pack,missile}}).p[0]
      for(let i=1;i<=groups.length;i++){
        pad.buttons[2].pressed=true
        assert.equal(poll('flight'),undefined)
        assert.equal(sample().cycleStore,true)
        setStores(plane,{select:nextType(plane.stock,plane.missile)})
        assert.equal(plane.missile,groups[(start+i)%groups.length])
        assert.equal(plane.stock,pack)
        assert.equal(sample().cycleStore,false)
        pad.buttons[2].pressed=false
        sample()
      }
    }
  }
})
