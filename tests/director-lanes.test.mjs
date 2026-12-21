import test from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdirSync,mkdtempSync,realpathSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {Director,readProgress} from '../tools/director/director.mjs'
import {save,exclusive} from '../tools/director/meet.mjs'
import {Station} from '../tools/duet/station.mjs'
import {limits,policy,mode} from '../tools/duet/cup-policy.mjs'
import {pair,secret} from '../tools/duet/seal.mjs'
import {sha} from '../tools/invite/draw.mjs'

function fixture(){
  const home=realpathSync.native(mkdtempSync(join(tmpdir(),'aa-lanes-')))
  const seats=[...'ABCDEFGH']
  const meet={home,meta:{name:'offline-lanes'},seats,seat:id=>join(home,'stations',id)}
  const plan={players:Object.fromEntries(seats.map(id=>[id,{tool:'dsh'}])),concurrency:4,
    lanes:[['A','B'],['C','D'],['E','F'],['G','H']]}
  const ctl=new Director(meet,plan,{print(){}})
  ctl.state=readProgress(meet,plan)
  return ctl
}

test('独立队列 · C 故障不占用 B、F、H 的接棒机会，D 不得越过 C',async()=>{
  const ctl=fixture(),order=[]
  let unlock
  const failure=new Promise(resolve=>{unlock=resolve})
  ctl.followRecovery=async id=>{
    order.push(id)
    if(id==='C'){unlock();throw Error('网关拒绝请求')}
    await failure
    return true
  }
  await assert.rejects(ctl.pool('first',ctl.meet.seats.slice()),/C 席.*网关拒绝/)
  assert.deepEqual(order.slice(0,4),['A','C','E','G'])
  assert.deepEqual(order.slice(4).sort(),['B','F','H'])
  assert.equal(ctl.state.seats.C.status,'待处理')
  assert.equal(ctl.state.seats.D.status,'等待发令')
})
test('独立队列 · 已有三份交卷时只旁听原 C 席，其他队列立即运行，C 封卷才启动 D',async()=>{
  const ctl=fixture(),order=[]
  let finish
  const later=new Promise(resolve=>{finish=resolve})
  ctl.followRecovery=async id=>{
    order.push(id)
    if(id==='C')await later
    return true
  }
  const pool=ctl.pool('first',[...'BCDFH'])
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(order,['B','C','F','H'])
  finish()
  await pool
  assert.deepEqual(order,['B','C','F','H','D'])
})
test('接续 · 同一会话与原裁判签名一致才接收，保留原时限、练习和稿件',async()=>{
  const ctl=fixture(),id='C',meet=ctl.meet
  const workspace=meet.seat(id),dir=join(meet.home,'resume-C')
  for(const p of [dir,join(meet.home,'private'),join(workspace,'Judge'),join(workspace,'Return')])mkdirSync(p,{recursive:true})
  const keys=pair(),access=secret(),session='lane-fixture',kitHash='local',judge={test:1},commitments={}
  Object.assign(meet.meta,{session,kitHash,judge,commitments,config:policy(8),seats:{C:{access,pub:keys.pub}}})
  meet.dir=meet.home
  save(join(meet.home,'private','event.json'),meet.meta)
  const slot=ctl.state.seats.C
  Object.assign(slot,{status:'待处理',phase:'first',thread:'unchanged_thread',firstCalls:2})
  const station=new Station({dir:workspace,config:{id,limits,mode,session,kitHash,judge,keys,access,commitments}})
  const now=Date.now(),start=now-3600000,hash=sha('fixture')
  Object.assign(station.current,{start,deadline:now,used:48,file:'fixture',receipt:{phase:'first',received:now-3000,verified:now-2000,version:3,hash}})
  station.tick()
  const unlock=exclusive(dir)
  const checkpoint=join(dir,'checkpoint.json')
  const write=thread=>save(checkpoint,{binding:ctl.state.binding,seat:{...slot,first:{hash},firstCalls:3,thread,status:'已封卷'}})
  write('wrong_thread')
  await assert.rejects(ctl.followRecovery(id,'first'),/接续会话或报名表不一致/)
  assert.equal(slot.thread,'unchanged_thread')
  write(slot.thread)
  const result=ctl.followRecovery(id,'first')
  unlock()
  assert(await result)
  assert.equal(slot.status,'已封卷')
  assert.equal(slot.first.began,start)
  assert.equal(slot.first.deadline,now)
  assert.equal(slot.first.version,3)
  assert.equal(slot.first.used,48)
  assert.equal(slot.first.hash,hash)
  assert.equal(slot.thread,'unchanged_thread')
})
