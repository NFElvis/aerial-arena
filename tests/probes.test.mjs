import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/brain.ts'
import {create,sense,HZ} from '../src/core.ts'
import {matchSetup} from '../src/catalog.ts'
import {aces,play,probes,schedule,sources,tiers} from '../tools/probes/matches.mjs'
import {alerts,interval,observations,summary,table} from '../tools/probes/stats.mjs'
import {flight} from '../tools/probes/watch.mjs'

const scripts=sources('none')
test('八个独立程序可在 QuickJS 中启动，遮挡也能飞，不主动攻击的三名不按开火键',async()=>{
  const state=create(false,14,matchSetup())
  const visible=sense(state,0)
  assert.equal(visible.visible,true)
  const hidden={...visible,visible:false,lastSeen:null,other:null,target:{right:0,up:0,range:14000}}
  const headers=new Set()
  for(const id of probes){
    const src=scripts[id]
    const header=src.match(/^\/\* @aerial-pilot\ncallsign: (.+)\nauthor: Astra\njet: falcon\ngun: classic\npack: MMMMSSLB\nengine: 0.31.1\n\*\//)
    assert.ok(header,id)
    headers.add(header[1])
    const brain=await compile(src)
    try{
      const frames=[hidden,visible,{...visible,time:.1,locked:true,inRange:true,incoming:true}]
      const inputs=frames.map(v=>brain.tick(v))
      if(['ram','coward','peace'].includes(id))assert.ok(inputs.every(c=>!c.fire&&!c.missile))
      if(id==='loop')assert.deepEqual(inputs[0],inputs[2])
    }finally{brain.dispose()}
  }
  assert.equal(headers.size,8)
})

test('赛程仅对内置镜像复用一局，换边完整',()=>{
  const ids=[...tiers,...probes]
  const jobs=schedule(2,ids)
  assert.equal(jobs.length,12*(9+8*6))
  assert.equal(new Set(jobs.map(j=>j.seed)).size,12)
  assert.equal(new Set(jobs.map(j=>[j.seed,j.blue,j.red].join())).size,jobs.length)
})

test('到时、无进展、碰撞与坠毁不混算，95% 区间以开局对为单位',()=>{
  const a={life:94,crash:false,taken:6},b={life:45,crash:false,taken:0}
  const job={seed:33,tick:150*HZ,winner:0,last:120*HZ,contact:true,reason:'时间结束'}
  const games=[
    {...job,blue:'ram',red:'hunter',planes:[a,b]},
    {...job,blue:'hunter',red:'ram',last:job.tick,winner:1,reason:'触地坠毁',planes:[{...b,crash:true},a]}
  ]
  const pair=observations(games)
  assert.throws(()=>summary(pair.slice(0,1)),/换边/)
  const stats=summary(pair)
  assert.deepEqual([stats.win,stats.timeout,stats.quiet,stats.stale,stats.passive],[2,1,1,1,1])
  assert.deepEqual([stats.collision,stats.contact,stats.crash,stats.otherCrash,stats.taken],[0,2,0,1,6])
  assert.deepEqual(stats.ci,interval(1,1))
  const [lo,hi]=interval(0,120)
  assert.equal(lo,0)
  assert.ok(Math.abs(hi-(1-.025**(1/120)))<1e-10)
  const base={id:'hunter',rival:'hunter',rate:.5}
  const check={id:'ram',rival:'hunter',...stats}
  assert.match(alerts([base,check]).flags[0],/胜率.*无进展.*零直接伤害/)
  const plain={...check,stale:0,passive:0,quiet:0}
  assert.deepEqual(alerts([base,{...plain,rate:.39}]).flags,[])
  assert.equal(alerts([base,{...plain,rate:.40}]).flags.length,1)
})

test('加测直接对王牌时复用主赛开局，只统计探针的座次',()=>{
  const ids=['coward','ceiling']
  const jobs=schedule(20,ids,200,aces)
  assert.deepEqual(jobs,schedule(20,ids,200).filter(j=>j.red==='hunter')
    .flatMap(({round,map,seed,blue})=>aces.flatMap(red=>[
      {round,map,seed,blue,red},{round,map,seed,blue:red,red:blue}
    ])))
  const rows=jobs.map(j=>({...j,tick:150*HZ,last:0,winner:2,reason:'时间结束',
    planes:[{taken:0},{taken:0}]}))
  const seats=observations(rows,aces),results=table(seats,ids,aces)
  assert.equal(seats.length,2400)
  assert.equal(results.length,10)
  assert.ok(results.every(r=>r.n===240&&r.draw===r.n&&r.quiet===r.n&&r.timeout===r.n))
})

test('本地观战与无画面判定一致，擦碰单列，飞行特征均为有限数',async()=>{
  const q=new URLSearchParams('silent=1&map=coast&seed=0&blue=ram&red=hunter')
  await assert.rejects(play(Object.fromEntries(q),scripts),/开局编号/)
  const game=await play({...Object.fromEntries(q),seed:0},scripts)
  const replay=await flight(q,scripts)
  const last=replay.frames.at(-1)
  assert.equal(last.time,game.tick/HZ)
  assert.equal(replay.winner,game.winner)
  assert.deepEqual(last.planes.map(p=>p.life),game.planes.map(p=>p.life))
  assert.equal(game.contact,replay.frames.some(f=>f.touch))
  assert.equal(game.planes[1].taken,0)
  for(const p of game.planes){
    assert.ok(Object.values(p.features).every(Number.isFinite))
    if(!p.crash)assert.equal(p.life+p.taken+p.impact,100)
  }
  q.set('blue','invalid')
  assert.equal(await flight(q,scripts),undefined)
})
