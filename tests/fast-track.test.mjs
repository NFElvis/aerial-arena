import {test} from 'node:test'
import assert from 'node:assert/strict'
import {bot,clone,create,sense,step,BRAIN} from '../src/core.ts'
import {matchSetup} from '../src/catalog.ts'
import {recordSight} from '../src/sight.ts'
import {contestView} from '../src/contestView.ts'
import {trimStart} from '../src/aero.ts'
import {fastTrack,fastWeight} from '../src/fastTrack.ts'

function scene(){
  const game=create(false,318,matchSetup())
  const [a,b]=game.p
  Object.assign(a,{x:0,y:1500,z:450,yaw:0,speed:179})
  Object.assign(b,{x:50,y:1500,z:-430,yaw:-.41,speed:271})
  trimStart(a);trimStart(b)
  recordSight(game)
  return game
}

test('高速平行追击按弹速预留提前量，同一目标星弦较少，重炮更远',()=>{
  const s=scene(),view=sense(s,0),snapshot=structuredClone(view)
  const aim=gun=>fastTrack({...view,self:{...view.self,gun}},0)
  assert.ok(fastWeight(view)>.97)
  assert.ok(aim('stream').right>aim('laser').right+.04)
  assert.ok(aim('heavy').right>aim('stream').right+.018)
  assert.ok(aim('heavy').range>view.target.range)
  assert.deepEqual(view,snapshot)
})

test('夜枭只记得上一次看见的速度，数据在换座恢复时可重算，失去目视和接管都清除',()=>{
  const s=scene()
  const a=bot(sense(s,0),'ace')
  assert.ok(a.track&&Object.isFrozen(a.track))
  assert.equal(bot(sense(s,0),'hunter').track,undefined)
  assert.equal(bot(sense(s,0),'rookie').track,undefined)
  for(let t=0;t<BRAIN;t++)step(s,[a,{}])
  const before=clone(s),v=sense(s,0)
  assert.deepEqual(bot(sense(before,0),'ace'),bot(v,'ace'))
  assert.deepEqual(s,before)
  assert.ok(!Object.hasOwn(contestView(v).self,'track'))
  const hidden=clone(s)
  hidden.p[1].x=12000
  const out=bot(sense(hidden,0),'ace')
  step(hidden,[out,{}])
  assert.equal(hidden.p[0].track,undefined)
  step(s,[{},{}])
  assert.equal(s.p[0].track,undefined)
  assert.equal(before.p[0].track,a.track)
})

test('敌机被遮挡后仍按公开来弹警报防御，避障优先，普通档保留操作差异',()=>{
  const s=scene()
  s.p[1].x=12345
  const v=sense(s,0)
  assert.equal(v.visible,false)
  Object.assign(v,{incoming:true,incomingTime:.45,incomingCount:1,incomingType:'standard'})
  const a=bot(v,'ace'),b=bot(v,'hunter')
  assert.ok(a.flare&&b.flare&&!a.missile&&!a.fire)
  assert.ok(Math.abs(a.right)>Math.abs(b.right))
  assert.ok(!bot(v,'rookie').flare)
  assert.deepEqual(bot({...v,other:{...v.other,life:1,missile:'twin'}},'ace'),a)
  const rock=bot({...v,terrainAhead:v.self.y+45},'ace')
  assert.ok(rock.up>0&&Math.abs(rock.right)<.4&&rock.flare)
  assert.ok(!bot({...v,self:{...v.self,flareCD:120}},'ace').flare)
})
