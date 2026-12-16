import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BRAIN,bot,clone,create,HZ,sense,step} from '../src/core.ts'
import {trimStart} from '../src/aero.ts'
import {difficulties,duelOpening,playerOpening} from '../src/exhibition.ts'
import {jetIds} from '../src/fleet.ts'
import {readFile} from 'node:fs/promises'
import {trials} from '../src/pilotProfile.ts'

function scene(self={},other={}){
  const s=create(false,3,{physics:'realistic',map:'coast'})
  Object.assign(s.p[0],{x:0,z:0,y:1250,speed:185,yaw:0},self)
  Object.assign(s.p[1],{x:0,z:-1100,y:1250,speed:185,yaw:0},other)
  for(const a of s.p)trimStart(a)
  return s
}

test('标定来自实际飞行的转速、半圈出口、滚转、反打和加速记录',async()=>{
  const {samples}=JSON.parse(await readFile(new URL('../docs/reports/flight-v30.json',import.meta.url)))
  for(const jet of jetIds){
    const r=samples.find(x=>x.heightM===1000&&x.jet===jet)
    assert.deepEqual(trials[jet],[r.sustainedKmh,r.exit180Kmh,r.roll90Sec,r.mouseReverseTicks,r.gain3Kmh])
  }
})

test('三档五机双向正面相遇均分道，换装不切回旧驾驶，错身后释放',()=>{
  for(const jet of jetIds)for(const other of jetIds)for(const level of difficulties){
    const s=scene({jet},{jet:other,z:-350,yaw:Math.PI})
    for(const i of [0,1]){
      const a=bot(sense(s,i),level)
      assert.ok(a.right>.75&&a.cursorX===undefined)
      const m=clone(s)
      Object.assign(m.p[1-i],{gun:'pod',missile:'twin'})
      const b=bot(sense(m,i),level)
      assert.deepEqual([b.right,b.up,b.thrust],[a.right,a.up,a.thrust])
    }
    s.p[1].z=350
    for(const a of s.p)a.turn=-.84
    for(const i of [0,1])assert.ok(bot(sense(s,i),level).right<0)
  }
})

test('同一间距下逐电留速，飞萤可慢转，苍鲸给交错提前留量',()=>{
  const fly=jet=>bot(sense(scene({jet,speed:168},{z:-330,speed:168}),0),'hunter')
  assert.ok(fly('volt').thrust>fly('falcon').thrust+.07)
  assert.ok(fly('wisp').thrust<fly('falcon').thrust-.25)
  const cross=jet=>bot(sense(scene({jet},{z:-744,yaw:Math.PI}),0),'hunter')
  assert.equal(cross('orca').right,1)
  assert.ok(Math.abs(cross('falcon').right)<.1)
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

test('低档在平行缠绕时提前留出一段直飞，正常交会仍然转弯',()=>{
  const s=scene({turn:-.82,bank:.9,hitAge:20},{x:25,z:515,hitAge:20})
  s.tick=40*HZ
  const o=sense(s,0)
  assert.equal(bot(o,'rookie').right,0)
  assert.ok(bot(o,'hunter').right<-.4)
  o.self.hitAge=1
  assert.ok(bot(o,'rookie').right<-.4)
})

test('云岬开局 5 的隼影与逐电通过旧版相撞时刻，换边也不靠关闭碰撞过关',()=>{
  for(const [blue,red] of [['falcon','volt'],['volt','falcon']]){
    const s=create(false,5,{map:'coast',physics:'realistic',blue:{jet:blue},red:{jet:red}})
    let c
    while(s.tick<30*HZ&&s.winner===null){
      if(s.tick%BRAIN===0)c=[0,1].map(i=>bot(sense(s,i),'hunter'))
      step(s,c)
      assert.notEqual(s.collision?.tick,s.tick)
    }
    assert.ok(s.tick>1704)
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
