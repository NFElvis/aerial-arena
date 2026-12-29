import test from 'node:test'
import assert from 'node:assert/strict'
import {clone,HZ,toDeg} from '../src/core.ts'
import {FlightControls} from '../src/controls.ts'
import {FlightPad} from '../src/gamepad.ts'
import {jetIds} from '../src/fleet.ts'
import {defaultPack} from '../src/payload.ts'
import {stallSpeed,wing} from '../src/e2/model.ts'
import {availableFlap,flapCommand,flapLabel} from '../src/e5/flaps.ts'
import {e4Step as old,e5Step as fly} from '../tools/envelope/physical.mjs'
import {start} from '../tools/envelope/e2-bench.mjs'
import {flapPass,pedal} from '../tools/envelope/e5-bench.mjs'

const ready=(jet,kmh=916)=>start(jet,kmh,1500,defaultPack,fly)
function advance(s,input={},ticks=1){
  for(let i=0;i<ticks;i++)fly(s,[{lever:1,...input},{}])
}

test('E5 · 左右脚蹬松开后机头收住，侧滑逐渐减小，航迹不会瞬间对齐',()=>{
  for(const jet of jetIds)for(const sign of [-1,1]){
    const cfg={jet,sign},before=pedal(cfg,old),now=pedal(cfg,fly)
    const id=JSON.stringify({cfg,before,now})
    assert.ok(now.held>4&&now.held-now.path>3,id)
    assert.ok(now.drop<.12&&now.drop<.1*before.drop&&now.drift<.3,id)
    assert.ok(now.slip>1&&now.slip<now.held-now.path&&now.endSlip<.5,id)
    assert.ok(Math.abs(now.after-now.held)<.3&&now.travel>0&&now.travel<=1,id)
  }
})

test('E5 · 短点、长按、专家模式和受损重载均限制松舵回摆与过冲',()=>{
  for(const jet of jetIds)for(const sign of [-1,1])for(const ticks of [1,6,60]){
    for(const kmh of [350,1200]){
      const damage=kmh===350
      const cfg={jet,kmh,ticks,sign,expert:sign<0,damage,pack:damage?'RRMSLLNB':defaultPack}
      const r=pedal(cfg,fly)
      assert.ok(r.held>0&&r.drop<.12&&r.drift<.55&&r.travel<=1,JSON.stringify({cfg,r}))
    }
  }
})

test('E5 · 触屏脚蹬和模拟手柄肩键走同一套松舵控制',()=>{
  for(const sign of [-1,1]){
    const pad={index:0,connected:true,mapping:'standard',axes:[0,0],buttons:[]}
    const source={getGamepads:()=>[pad]},reader=new FlightPad()
    reader.poll(source,false,.08,0)
    const shoulder=sign<0?4:5,foot=sign<0?'left':'right'
    pad.buttons[shoulder]={pressed:true}
    reader.poll(source,false,.08,10) // 等过双肩同时按下的回平识别窗口
    const byPad=ready('falcon'),byTouch=clone(byPad)
    const gamepad=new FlightControls(),touch=new FlightControls()
    gamepad.lever=touch.lever=1
    touch.touchTrim(foot,true)
    for(let i=0;i<90;i++){
      if(i===30){
        pad.buttons[shoulder].pressed=false
        touch.touchTrim(foot,false)
      }
      const sample=reader.poll(source,false,.08,80+i*1000/HZ)
      advance(byPad,gamepad.steer(byPad.p[0],false,[0,0],sample))
      advance(byTouch,touch.steer(byTouch.p[0],true,[0,0]))
      const a=byPad.p[0],b=byTouch.p[0]
      assert.equal(a.yawCenter,i<30?1:2)
      assert.equal(a.yawCenter,b.yawCenter)
      assert.equal(a.rudder,b.rudder)
      // 肩键松开后辅助模式会恢复自动回平，专家模式保留微小坡度。
      assert.ok(Math.abs(a.yaw-b.yaw)*toDeg<.01)
    }
    assert.ok(-sign*byPad.p[0].yaw*toDeg>4)
  }
})

test('E5 · 松舵中反打或切换操控立刻接手，复制快照后可复演襟翼和脚蹬动作',()=>{
  for(const jet of jetIds){
    const s=ready(jet,550),a=s.p[0]
    advance(s,{bodyAxes:true,rudder:1},18)
    advance(s,{bodyAxes:true,rudder:1,flaps:true},12)
    assert.equal(a.yawCenter,1)
    advance(s,{flaps:true})
    assert.equal(a.yawCenter,2)
    assert.ok(a.flapTrim>0&&a.flapTrim<a.flapPosition&&a.flapPosition<1)
    const reverse=clone(s)
    advance(reverse,{bodyAxes:true,rudder:-1})
    assert.equal(reverse.p[0].yawCenter,1)
    advance(reverse,{bodyAxes:true,rudder:-1},12)
    assert.ok(reverse.p[0].yawVelocity<-.1&&reverse.p[0].yaw>a.yaw)
    for(const action of [{right:.3},{level:true},{roll:1},{cursorX:.12,cursorY:0,skyTarget:true}]){
      const branch=clone(s)
      advance(branch,action)
      assert.equal(branch.p[0].yawCenter,0,JSON.stringify(action))
    }
    const copy=clone(s)
    for(let i=0;i<2*HZ;i++){
      const action={flaps:i<4||i>=HZ}
      advance(s,action)
      advance(copy,action)
      if(i===5||i===HZ||i===2*HZ-1)assert.deepEqual(copy,s)
    }
  }
})

test('E5 · 侧倾 75° 松脚蹬时保留重力引起的转动，侧滑消退后退出松舵控制',()=>{
  for(const jet of jetIds)for(const sign of [-1,1]){
    const s=ready(jet),a=s.p[0]
    a.bank=sign*75/toDeg
    advance(s,{manual:true,rudder:1},30)
    const pitch=a.pitch
    advance(s,{manual:true},HZ)
    assert.ok(-sign*a.yawVelocity*toDeg>1&&a.pitch<pitch-1/toDeg,jet)
    advance(s,{manual:true},5*HZ)
    assert.ok(Math.abs(a.beta)*toDeg<.1&&!a.crashed&&!a.respawned,jet)
    assert.equal(a.yawCenter,0)
  }
})

test('E5 · 平杆放襟翼短时增升，部分拉杆持续增升，两者都付出速度代价',()=>{
  for(const jet of jetIds)for(const up of [0,.35]){
    const clean=flapPass(jet,550,up,false),before=flapPass(jet,550,up,true,old)
    const open=flapPass(jet,550,up,true,fly),id=JSON.stringify({jet,up,clean,before,open})
    assert.ok(open.position===1&&!open.stalls,id)
    assert.ok(open.mean>Math.max(clean.mean,before.mean)+(up?.35:.1),id)
    assert.ok(open.height>clean.height+3&&open.exit<clean.exit-5,id)
    if(up)assert.ok(open.end>clean.end+.3,id)
    else assert.ok(open.peak>1.3&&Math.abs(open.end-1)<.12,id)
  }
})

test('E5 · 轻移一次鼠标保留白圈，放襟翼仍有可测增升，大弯付出速度代价',()=>{
  for(const jet of jetIds)for(const turn of [false,true]){
    const [clean,open]=[false,true].map(flaps=>{
      const s=ready(jet,550),a=s.p[0],c=new FlightControls()
      c.lever=1
      let sum=0
      for(let i=0;i<2*HZ;i++){
        if(!i||turn)c.pointer(a,turn?60:1,0,720,1,0,false,true,1280)
        advance(s,{...c.steer(a,false,[0,0]),flaps})
        assert.ok(a.mouseAim)
        sum+=a.normalG
      }
      return {mean:sum/(2*HZ),height:a.y,speed:a.speed,course:Math.atan2(a.vx,-a.vz)*toDeg}
    })
    const id=JSON.stringify({jet,turn,clean,open})
    assert.ok(open.speed<clean.speed&&open.mean>clean.mean+.08,id)
    if(turn)assert.ok(open.course>clean.course+1,id)
    else assert.ok(open.height>clean.height+2,id)
  }
})

test('E5 · 平杆长放后的配平、收回和高速行程保护由实际襟翼位置决定',()=>{
  for(const jet of jetIds){
    const s=ready(jet,550),a=s.p[0]
    advance(s,{flaps:true},4*HZ)
    assert.ok(a.flapPosition>.9&&Math.abs(a.normalG-1)<.06,jet)
    advance(s)
    assert.equal(flapLabel(a),'襟翼收回中')
    advance(s,{},HZ)
    assert.equal(a.flapPosition,0)
    assert.ok(Math.abs(a.normalG-1)<.06)
    const fast=ready(jet),b=fast.p[0]
    assert.ok(availableFlap({...b,y:3000})>availableFlap({...b,y:500}))
    advance(fast,{flaps:true},30)
    assert.ok(b.flapPosition>.01&&b.flapPosition<.25)
    const protectedFlight=ready(jet,1450)
    advance(protectedFlight,{flaps:true},30)
    assert.equal(protectedFlight.p[0].flapPosition,0)
    assert.equal(flapLabel(protectedFlight.p[0]),'襟翼待放')
  }
})

test('E5 · 翼损降低襟翼效能，失速时取消增升指令并允许压头恢复',()=>{
  for(const jet of jetIds){
    const s=ready(jet,350),a=s.p[0]
    const opened={...a,flapPosition:1},damaged={...opened,wing:.45}
    const gain=p=>wing(p,.1,0).lift-wing({...p,flapPosition:0},.1,0).lift
    assert.ok(gain(opened)>gain(damaged)&&gain(damaged)>0)
    assert.ok(stallSpeed(opened)<stallSpeed(a)&&stallSpeed(opened)<stallSpeed(damaged))
    assert.ok(flapCommand(opened,1,1,0,true)>1)
    assert.equal(flapCommand({...opened,stalled:true},1,1,0,true),1)
    assert.equal(flapCommand(opened,1,1,-.1,true),1)
    assert.equal(flapCommand(opened,1,1,0,false),1)
    a.wing=.45
    advance(s,{manual:true,flaps:true,up:1},30)
    assert.ok(a.stalled&&a.flapPosition===1,jet)
    advance(s,{manual:true,flaps:true,up:-.08},24)
    advance(s,{manual:true,flaps:true},HZ)
    assert.ok(!a.stalled&&!a.respawned&&Math.abs(a.alpha)*toDeg<10,jet)
  }
})
