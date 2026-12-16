import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BRAIN,HZ,LIMIT,bot,clone,create,sense,step} from '../src/core.ts'
import {duelOpening,exhibition} from '../src/exhibition.ts'
import {configure} from '../src/catalog.ts'
import {interpolate} from '../src/interpolate.ts'

const setup=configure({map:'canyon',physics:'realistic',blue:{jet:'falcon'}})
const opening=q=>duelOpening(new URLSearchParams(q))
test('观战链接可选择开局零、换边和指定开局，旧链接和无效输入保留默认席位与编号',()=>{
  const normal={seed:1237,pilots:['hunter','ace']}
  for(const q of ['','seed=','seed=-1','seed=1.1','seed=2e4','seed=9007199254740992&swap=2']){
    assert.deepEqual(opening(q),normal)
  }
  assert.deepEqual(opening('seed=0&swap=1'),{seed:0,pilots:['ace','hunter']})
})

function quiet(seconds,straight,hit=60){
  const s=create(false,0,setup)
  s.tick=seconds*HZ-1
  Object.assign(s.p[0],{turnArc:4,straightTime:straight,hitAge:60})
  s.p[1].hitAge=hit
  step(s,[{},{}])
  return s
}

test('新交锋和短暂停手保留转弯记录，平直段完成后才消耗旧圈，原观察值仍可读取',()=>{
  for(const s of [quiet(20,4.2),quiet(35,4.2,1),quiet(35,2)]){
    assert.equal(s.p[0].postBreakArc,null)
  }
  const s=quiet(35,4.2)
  assert.equal(s.p[0].postBreakArc,0)
  assert.equal(s.p[0].turnArc,4)
  assert.equal(s.p[1].postBreakArc,null)
  const saved=clone(s),before=clone(s)
  step(s,[{},{}])
  interpolate(saved,s,.25)
  assert.deepEqual(saved,before)
  for(let i=0;i<60;i++)step(s,[{},{}])
  assert.equal(s.p[0].turnArc,0)
  assert.equal(s.p[0].postBreakArc,null)
})

test('换边后的赤砂峡谷双方都有机况变化，局中从保留了转弯记录的帧重算与原局逐段一致',()=>{
  const {seed,pilots}=opening('seed=12&swap=1')
  const frames=exhibition(seed,setup,pilots)
  const at=frames.findIndex(f=>f.tick%BRAIN===0&&f.p.some(a=>a.postBreakArc===0))
  assert.ok(at>=30*HZ&&at<frames.length-1)
  assert.ok(frames.at(-1).p.every(a=>a.life<100))
  const s=create(false,seed,setup)
  let actions
  const advance=f=>{
    if(f.tick%BRAIN===0)actions=pilots.map((p,i)=>bot(sense(f,i),p))
    step(f,actions)
  }
  while(s.tick<at)advance(s)
  assert.deepEqual(s,frames[at])
  const fork=clone(frames[at])
  while(fork.winner===null&&fork.tick<LIMIT){
    advance(fork)
    if(fork.tick%HZ===0)assert.deepEqual(fork,frames[fork.tick])
  }
  assert.deepEqual(fork,frames.at(-1))
  assert.deepEqual(s,frames[at])
})
