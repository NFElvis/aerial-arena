import test from 'node:test'
import assert from 'node:assert/strict'
import {clone,create,step} from '../src/core.ts'
import {FlightControls} from '../src/controls.ts'
import {jetIds} from '../src/fleet.ts'

test('低油门按住加力先推满，实际推力响应到位再请求，松开恢复滚轮档位',()=>{
  for(const jet of jetIds){
    const s=create(true,0,{physics:'realistic',blue:{jet}}),a=s.p[0]
    const input=new FlightControls()
    a.throttle=a.lever=input.lever=-.8
    input.down('boost',false)
    const initial=a.boost
    let ticks=0
    while(a.throttle<.99&&ticks++<180){
      const command=input.steer(a,false,[0,0])
      assert.equal(command.lever,1)
      assert.equal(command.boost,false)
      step(s,[command,{}])
      assert.equal(a.boost,initial)
    }
    assert.ok(ticks>1&&ticks<180,jet)
    step(s,[input.steer(a,false,[0,0]),{}])
    assert.ok(a.boosting&&a.boost<initial,jet)
    input.keys.delete('boost')
    const released=input.steer(a,false,[0,0])
    assert.equal(released.lever,-.8)
    assert.equal(released.boost,false)
  }
})

test('隼影从 45% 推满需等待约 1.15 秒，回放中途接管继承滚轮预设',()=>{
  const s=create(true,0,{physics:'realistic',blue:{jet:'falcon'}}),a=s.p[0]
  const input=new FlightControls()
  a.throttle=a.lever=input.lever=-.1
  input.down('boost',false)
  for(let i=0;i<69;i++){
    if(i===20)input.wheel(-1)
    step(s,[input.steer(a,false,[0,0]),{}])
    assert.equal(a.savedLever,i<20?-.1:0)
    assert.equal(a.boosting,false)
    if(!i)assert.equal(Math.round(50+50*a.throttle),49)
  }
  step(s,[input.steer(a,false,[0,0]),{}])
  assert.ok(a.boosting)
  const replay=clone(s),next=new FlightControls()
  next.resumePower(replay.p[0])
  step(replay,[next.steer(replay.p[0],false,[0,0]),{}])
  assert.equal(replay.p[0].lever,0)
  assert.equal(replay.p[0].savedLever,null)
  assert.equal(replay.p[0].boosting,false)
  assert.equal(a.lever,1)
  assert.equal(a.savedLever,0)
  next.resumePower({...replay.p[0],lever:.32})
  assert.equal(next.lever,.32)
})

test('满油门立即响应，按住时滚轮继续选档，清空输入或短按均不锁住加力',()=>{
  const a=create(true,0,{physics:'realistic'}).p[0],input=new FlightControls()
  a.throttle=1
  input.down('boost',true)
  input.wheel(-1)
  const held=input.steer(a,true,[0,0])
  assert.equal(held.lever,1)
  assert.equal(held.boost,true)
  input.clear()
  assert.equal(input.steer(a,true,[0,0]).lever,.1)
  a.throttle=0
  input.down('boost',false)
  assert.equal(input.steer(a,false,[0,0]).boost,false)
  input.keys.delete('boost')
  assert.equal(input.steer(a,false,[0,0]).lever,.1)
})
