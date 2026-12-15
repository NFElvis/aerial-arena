import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BRAIN,bot,clone,create,HZ,sense,step} from '../src/core.ts'
import {trimStart} from '../src/aero.ts'
import {difficulties,duelOpening,playerOpening} from '../src/exhibition.ts'
import {standardPair} from '../src/falconPilot.ts'

function scene(self={},other={}){
  const s=create(false,3,{physics:'realistic',map:'coast'})
  Object.assign(s.p[0],{x:0,z:0,y:1250,speed:185,yaw:0},self)
  Object.assign(s.p[1],{x:0,z:-1100,y:1250,speed:185,yaw:0},other)
  for(const a of s.p)trimStart(a)
  return s
}

test('只有拟真、双标准隼影对局使用新驾驶，旧分享与混合配置保持原规则',()=>{
  const s=scene()
  assert.ok(standardPair(sense(s,0)))
  for(const i of [0,1])for(const delta of [{jet:'orca'},{gun:'pod'},{missile:'twin'},{realistic:false}]){
    const m=clone(s)
    Object.assign(m.p[i],delta)
    assert.equal(standardPair(sense(m,0)),false)
  }
  assert.equal(standardPair(sense(create(false,1),0)),false)
})

test('同一开局可以直达三档对战或两个指定观战席位，不允许从链接执行自编程序',()=>{
  for(const level of difficulties){
    const q=new URLSearchParams({level,seed:'0',blue:level,red:'hunter',swap:'1'})
    assert.deepEqual(playerOpening(q),{seed:0,opponent:level})
    assert.deepEqual(duelOpening(q),{seed:0,pilots:['hunter',level]})
  }
  const bad=new URLSearchParams('seed=-1&level=custom&blue=user&red=customB')
  assert.deepEqual(playerOpening(bad),{seed:1237,opponent:'rookie'})
  assert.deepEqual(duelOpening(bad),{seed:1237,pilots:['hunter','ace']})
})

test('三档都有低速恢复，平行飞行时对前机拉远和靠近作出不同的油门选择',()=>{
  const slow=scene({speed:115,turn:.9},{x:400,z:-400})
  const away=scene({speed:185},{speed:270,z:-975})
  const close=scene({speed:185},{speed:126,z:-345})
  for(const skill of difficulties){
    const c=bot(sense(slow,0),skill)
    assert.ok(c.thrust>.93&&c.boost&&Math.abs(c.right)<.23&&c.up<0)
    assert.ok(bot(sense(away,0),skill).thrust>bot(sense(close,0),skill).thrust+.5)
  }
})

test('正面接近时主动分道，错身后不困在回避状态，地面危险优先',()=>{
  const near=scene({},{z:-334,yaw:Math.PI})
  const clear=scene({},{z:-334,yaw:0})
  const ground=scene({y:65,vy:-60},{z:-334,yaw:Math.PI,y:65})
  ground.p[0].vy=-60
  for(const skill of difficulties){
    for(const i of [0,1])assert.ok(bot(sense(near,i),skill).right>.75)
    assert.ok(Math.abs(bot(sense(clear,0),skill).right)<.02)
    const pull=bot(sense(ground,0),skill)
    assert.ok(pull.up>.87&&Math.abs(pull.right)<.2&&pull.cursorX===undefined)
  }
})

test('另一架从正后方穿过时保持已有转向，短距离反复换向陷入僵局也能主动拉开',()=>{
  for(const skill of difficulties)for(const dir of [1,-1]){
    const s=scene({turn:dir*.8,bank:-dir*.92,hitAge:1},{x:-dir,z:200})
    assert.ok(bot(sense(s,0),skill).right*dir>.45)
    s.tick=48*HZ;s.p[0].hitAge=22
    const c=bot(sense(s,0),skill)
    assert.equal(c.right,0)
    assert.ok(c.thrust>.5)
  }
})

test('操控只读当前快照，换位及回放中段重算与逐帧飞行完全一致',()=>{
  for(const skill of difficulties){
    const s=scene({},{x:65,z:-780,speed:175})
    s.tick=25*HZ
    const before=clone(s),o=sense(s,0),copy=structuredClone(o)
    const c=bot(o,skill)
    assert.deepEqual(o,copy)
    const swapped=clone(s);swapped.p.reverse()
    assert.deepEqual(bot(sense(swapped,1),skill),c)
    assert.deepEqual(s,before)
    const run=g=>{
      let actions
      for(let tick=0;tick<3*HZ&&g.winner===null;tick++){
        if(g.tick%BRAIN===0)actions=[bot(sense(g,0),skill),bot(sense(g,1),'hunter')]
        step(g,actions)
      }
    }
    run(s)
    const fork=clone(s)
    run(s);run(fork)
    assert.deepEqual(s,fork)
  }
})

test('旧转弯记录饱和时仍能识别近期同向绕行，转向分开或重新交锋后停止反转',()=>{
  const s=scene({turnArc:-6,recentTurn:2.7,style:.25},{x:880,z:-490})
  s.tick=45*HZ
  const o=sense(s,0)
  Object.assign(o.observed,{arc:6,recent:2.2})
  for(const level of difficulties){
    assert.ok(bot(o,level).right<-.8)
    const clear=structuredClone(o)
    clear.observed.recent=-2
    assert.ok(bot(clear,level).right>0)
    const active=structuredClone(o)
    active.self.hitAge=1
    assert.ok(bot(active,level).right>0)
  }
})
