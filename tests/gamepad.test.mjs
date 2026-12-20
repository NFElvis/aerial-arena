import {test} from 'node:test'
import assert from 'node:assert/strict'
import {FlightPad,padFlareChord,padLaunchHint} from '../src/gamepad.ts'
import {FlightControls} from '../src/controls.ts'
import {create,step,toDeg} from '../src/core.ts'

function setup(){
  const pad={index:1,connected:true,mapping:'standard',axes:[0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))}
  const source={getGamepads:()=>[null,pad]}
  const reader=new FlightPad()
  const read=(invert=false,now=0)=>reader.poll(source,invert,.08,now)
  read()
  return {pad,reader,read}
}

test('X 和方向键只在按下时换组或开关双岚联动，接管时按住不重复生效',()=>{
  assert.match(padLaunchHint,/← 双岚联动/)
  const {pad,reader,read}=setup()
  for(const [index,name] of [[2,'cycleStore'],[14,'swapPod'],[15,'cycleStore']]){
    pad.buttons[index].pressed=true
    assert.equal(read()[name],true)
    assert.equal(read()[name],false)
    reader.clear()
    assert.equal(read(),undefined)
    pad.buttons[index].pressed=false
    assert.equal(read(),undefined)
    pad.buttons[index].pressed=true
    assert.equal(read()[name],true)
    pad.buttons[index].pressed=false
    read()
  }
})

test('X 和十字键右重叠只换一组，松开再按后可继续切换',()=>{
  const {pad,read}=setup()
  for(const [x,right,cycle] of [[true,false,true],[true,true,false],[false,true,false],[false,false,false],[false,true,true]]){
    pad.buttons[2].pressed=x
    pad.buttons[15].pressed=right
    const sample=read()
    assert.equal(!!sample?.cycleStore,cycle)
    assert.ok(!sample?.missile&&!sample?.swapPod&&!sample?.flare)
  }
})

test('标准手柄忽略漂移和不支持的布局，前推俯冲，反转选项只影响俯仰',()=>{
  const {pad,read,reader}=setup()
  pad.axes=[.07,-.08]
  assert.equal(read(),undefined)
  pad.axes=[1,-1]
  assert.equal(read().right,1)
  assert.equal(read().up,-1)
  assert.equal(read(true).up,1)
  pad.buttons[4].pressed=true
  assert.equal(read().yaw,0)
  assert.equal(read(false,60).yaw,-1)
  pad.mapping=''
  assert.equal(read(),undefined)
  assert.equal(reader.poll({},false),undefined)
  assert.equal(reader.poll({getGamepads(){throw new Error('blocked')}},false),undefined)
})

test('诱饵只由同时按下两侧摇杆触发，十字键下仅收放襟翼',()=>{
  assert.equal(padFlareChord,'同按 L3 + R3')
  assert.ok(padLaunchHint.includes(padFlareChord+' 释放诱饵'))
  assert.doesNotMatch(padLaunchHint,/↓\s*诱饵/)
  const {pad,read}=setup()
  for(const index of [13,10,11]){
    pad.buttons[index].pressed=true
    assert.ok(!read()?.flare)
    pad.buttons[index].pressed=false
    read()
  }
  pad.buttons[10].pressed=pad.buttons[11].pressed=true
  assert.equal(read().flare,true)
  assert.equal(read().flare,false)
  pad.buttons[10].pressed=false
  read()
  pad.buttons[10].pressed=true
  assert.equal(read().flare,true)
})

test('十字键下收放襟翼、上装填，按住不连发，接管与重连后先松开',()=>{
  assert.match(padLaunchHint,/↑ 装填 · ↓ 襟翼/)
  for(const [key,field] of [[12,'reload'],[13,'toggleFlaps']]){
    const {pad,reader,read}=setup()
    pad.buttons[key].pressed=true
    assert.ok(read()[field])
    for(let i=0;i<180;i++)assert.ok(!read()[field])
    reader.clear()
    assert.equal(read(),undefined)
    assert.equal(reader.ready,false)
    pad.buttons[key].pressed=false
    read()
    assert.ok(reader.ready)
    pad.buttons[key].pressed=true
    const cmd=read()
    assert.equal(cmd.toggleFlaps,key===13)
    assert.equal(cmd.reload,key===12)
    assert.ok(!cmd.flare&&!cmd.missile&&!cmd.fire&&!cmd.cycleStore&&!cmd.swapPod)
  }
})

test('斜按十字键不同时触发两项操作，滑过相邻方向须先松开，摇杆和扳机不受影响',()=>{
  const {pad,read}=setup()
  pad.axes[0]=.7
  pad.buttons[7].value=1
  const act=keys=>{
    for(const i of [12,13,14,15])pad.buttons[i].pressed=keys.includes(i)
    const sample=read()
    assert.ok(sample.right>0&&sample.power===1)
    return ['toggleFlaps','reload','cycleStore','swapPod'].filter(k=>sample[k])
  }
  assert.deepEqual(act([12,15]),[])
  assert.deepEqual(act([12]),[])
  act([])
  assert.deepEqual(act([15]),['cycleStore'])
  assert.deepEqual(act([13,15]),[])
  assert.deepEqual(act([13]),[])
  act([])
  assert.deepEqual(act([13]),['toggleFlaps'])
})

test('手柄按钮区分按住和按下，暂停和断连后须先回中',()=>{
  const {pad,read,reader}=setup()
  for(const i of [0,1,10])pad.buttons[i].pressed=true
  const first=read()
  assert.ok(first.fire&&first.missile&&!first.flare)
  // L3 alone or the D-pad down does not release flares; the L3+R3 chord does, once.
  pad.buttons[13].pressed=true
  assert.equal(read().flare,false)
  pad.buttons[11].pressed=true
  const second=read()
  assert.ok(second.fire&&!second.missile&&second.flare)
  assert.equal(read().flare,false)
  reader.clear()
  assert.equal(read(),undefined)
  pad.connected=false
  assert.equal(read(),undefined)
  pad.connected=true
  assert.equal(read(),undefined)
  for(const b of pad.buttons)b.pressed=false
  read()
  pad.buttons[1].pressed=true
  assert.equal(read().missile,true)
})

test('对向按键相抵、双扳机同时压住或长按观察时，均不算已回中',()=>{
  for(const buttons of [[6,7],[4,5],[2],[3],[9],[10],[11]]){
    const {pad,reader,read}=setup()
    reader.clear()
    for(const i of buttons)Object.assign(pad.buttons[i],{value:1,pressed:true})
    assert.equal(read(),undefined)
    assert.equal(reader.ready,false)
    for(const i of buttons){
      Object.assign(pad.buttons[i],{value:0,pressed:false})
      assert.equal(read(),undefined)
    }
    assert.equal(reader.ready,true)
  }
})

test('手柄只能在进入或继续时选定，设备顺序变动或断开不能直接换人',()=>{
  const {pad,reader}=setup()
  const pads=[null,pad],source={getGamepads:()=>pads}
  assert.equal(reader.connect({}),false)
  assert.ok(reader.connect(source))
  reader.poll(source,false)
  pads[0]={...pad,index:0,axes:[1,1]}
  pad.axes[0]=.14
  assert.equal(reader.poll(source,false,.15),undefined)
  assert.ok(reader.poll(source,false,.05).right<.1)
  assert.equal(reader.current,pad)
  pads[1]=null
  assert.equal(reader.poll(source,false),undefined)
  assert.equal(reader.index,-1)
  assert.equal(reader.current,undefined)
  assert.ok(reader.connect(source))
  assert.equal(reader.index,0)
  assert.equal(reader.poll(source,false),undefined)
  assert.equal(reader.ready,false)
})

test('单按肩键和 Q/E 一致，带杆偏航仍保留普通转向辅助',()=>{
  const {pad,read}=setup()
  const c=new FlightControls(),keys=new FlightControls(),a=create(true,0,{physics:'realistic'}).p[0]
  pad.buttons[5].pressed=true
  keys.down('yawRight',false)
  assert.equal(read().yaw,0)
  assert.equal(read(false,59).yaw,0)
  assert.deepEqual(c.steer(a,false,[0,0],read(false,60)),keys.steer(a,false,[0,0]))
  pad.axes[0]=.7
  const combined=c.steer(a,false,[0,0],read(false,80))
  assert.ok(!combined.bodyAxes&&combined.right>0&&combined.rudder===1)
  pad.buttons[5].pressed=false
  assert.equal(read(false,90).yaw,0)
})

test('双肩键任意顺序回正，判定期间、分开松手和补帧都没有偏航',()=>{
  for(const [first,last] of [[4,5],[5,4]])for(const delay of [0,59,60]){
    const {pad,read}=setup()
    const c=new FlightControls(),s=create(true,0,{physics:'realistic'}),a=s.p[0]
    a.bank=1
    pad.buttons[first].pressed=true
    for(let t=0;t<delay;t++)assert.equal(read(false,t).yaw,0)
    pad.buttons[last].pressed=true
    for(let i=0;i<150;i++){
      const cmd=c.steer(a,true,[0,0],read(false,delay))
      assert.ok(cmd.level&&!cmd.manual)
      assert.equal(cmd.rudder,0)
      step(s,[cmd,{}])
    }
    assert.ok(Math.abs(a.bank)*toDeg<10)
    pad.buttons[first].pressed=false
    assert.equal(read(false,500).level,false)
    assert.equal(read(false,700).yaw,0)
    pad.buttons[last].pressed=false
    assert.equal(read(false,710),undefined)
  }
})

test('单肩轻点在松开时偏航一步，断连丢弃未决的轻点',()=>{
  for(const [index,yaw] of [[4,-1],[5,1]]){
    const {pad,read}=setup()
    pad.buttons[index].pressed=true
    assert.equal(read().yaw,0)
    pad.buttons[index].pressed=false
    assert.equal(read(false,30).yaw,yaw)
    assert.equal(read(false,31),undefined)
    pad.buttons[index].pressed=true
    assert.equal(read(false,40).yaw,0)
    pad.connected=false
    assert.equal(read(false,45),undefined)
    pad.connected=true
    pad.buttons[index].pressed=false
    assert.equal(read(false,50),undefined)
    assert.equal(read(false,60),undefined)
  }
})

test('轻按扳机只调整临时油门，深按 RT 先推满后加力，松手恢复滚轮设定',()=>{
  const {pad,read}=setup()
  const controls=new FlightControls()
  controls.lever=-.4
  const s=create(true,0,{physics:'realistic'}),a=s.p[0]
  function tick(){
    const input=read()
    const action=controls.steer(a,false,[0,0],input)
    if(input?.power)assert.equal(action.savedLever,controls.lever)
    step(s,[action,{}])
    return action
  }
  pad.buttons[6].value=1
  assert.equal(tick().lever,-1)
  pad.buttons[6].value=0
  pad.buttons[7].value=.525
  assert.ok(Math.abs(tick().lever-.3)<1e-6)
  const resumed=new FlightControls()
  resumed.resumePower(a)
  assert.equal(resumed.lever,-.4)
  pad.buttons[7].value=1
  const initial=tick()
  assert.equal(initial.lever,1)
  assert.equal(initial.boost,false)
  for(let i=0;i<110;i++)tick()
  assert.equal(a.boosting,true)
  pad.buttons[7].value=0
  const released=tick()
  assert.equal(released.lever,-.4)
  assert.equal(released.boost,false)
  assert.equal(a.savedLever,null)
})

test('普通横推辅助转向，专家横推滚转；倒飞松杆不强制回正，回正键能接管',()=>{
  const {pad,read}=setup()
  const controls=new FlightControls()
  const s=create(true,0,{physics:'realistic',blue:{jet:'falcon'}}),a=s.p[0]
  a.y=2500
  pad.axes[0]=1
  const normal=controls.steer(a,false,[0,0],read())
  assert.ok(!normal.manual&&normal.right===1)
  function tick(){step(s,[controls.steer(a,true,[0,0],read()),{}])}
  for(let i=0;i<120&&Math.abs(a.bank)*toDeg<151;i++)tick()
  pad.axes[0]=0
  for(let i=0;i<90;i++)tick()
  assert.ok(Math.abs(a.bank)*toDeg>145,String(a.bank*toDeg))
  controls.down('level',true)
  for(let i=0;i<150;i++)tick()
  assert.ok(Math.abs(a.bank)*toDeg<10)
})

test('扳机不抢鼠标目标，摇杆转向时清除原有指向',()=>{
  const {pad,read}=setup()
  const c=new FlightControls(),a=create(true,0,{physics:'realistic'}).p[0]
  c.pointer(a,120,0,720,1,0,false)
  pad.buttons[6].value=.6
  assert.ok(c.steer(a,false,[0,0],read()).cursorX>0)
  pad.axes[0]=-1
  const command=c.steer(a,false,[0,0],read())
  assert.equal(command.right,-1)
  assert.ok(!c.cursor.active)
})
