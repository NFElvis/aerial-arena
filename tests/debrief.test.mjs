import test from 'node:test'
import assert from 'node:assert/strict'
import {clone,create,HZ} from '../src/core.ts'
import {analyseFlight,healthPath,momentStart} from '../src/debrief.ts'
import {duelOpening,exhibition} from '../src/exhibition.ts'
import {matchSetup} from '../src/catalog.ts'

function example(changes,seconds=20,reason='战机被击毁'){
  const shape=create(false,42,matchSetup()),frames=[]
  for(let tick=0;tick<=seconds*HZ;tick++){
    shape.tick=tick
    const [a,b]=shape.p
    if(changes[tick/HZ])[a.life,b.life]=changes[tick/HZ]
    a.x=0;b.x=1200;a.z=b.z=0;a.y=b.y=900
    frames.push(clone(shape))
  }
  const final=frames.at(-1),[a,b]=final.p
  final.winner=a.life>b.life?0:a.life<b.life?1:2
  final.reason=reason
  return frames
}

test('先落后再追平再反超，合并相同时间的两个机况变化，曲线只在真实发生时下降',()=>{
  const frames=example({2:[22,85],7:[22,22],13:[18,9],20:[16,0]})
  const keep=structuredClone(frames)
  const r=analyseFlight(frames)
  assert.equal(r.deficit,63)
  assert.match(r.headline,/蓝方曾落后 63 点/)
  assert.equal(r.curve.length,5)
  assert.equal(r.moments.find(p=>p.title==='蓝方反超').tick,13*HZ)
  assert.deepEqual(r.moments.map(x=>x.tick),[2*HZ,13*HZ,20*HZ])
  assert.match(healthPath(r,0),/^M0 8H54\.00V/)
  assert.equal(momentStart(r,2*HZ),0)
  assert.equal(momentStart(r,13*HZ),10*HZ)
  assert.deepEqual(frames,keep)
})

test('接管独立统计，不能把之前的翻盘、速度、自动回场和换组算到玩家身上',()=>{
  const frames=example({2:[10,80],5:[10,6],16:[9,6],20:[9,0]})
  frames[5].p[1].speed=460
  frames[4].p[1].returnTurn=1
  frames[3].p[1].gun='laser'
  const r=analyseFlight(frames,12*HZ,1)
  assert.equal(r.deficit,0)
  assert.equal(r.flight[1].peak,Math.round(frames.at(-1).p[1].speed*3.6))
  assert.equal(r.flight[1].returns,0)
  assert.equal(r.flight[1].changes,0)
  assert.doesNotMatch(r.headline,/翻盘/)
  assert.ok(r.moments.every(m=>momentStart(r,m.tick)>=12*HZ))
  assert.deepEqual(r.curve[0].life,[10,6])
  assert.ok(r.moments.some(m=>m.title==='本方损失最大'&&m.seat===1))
})

test('到时无变化、同归于尽、只有一边掉机况的接触都没有虚构的反超',()=>{
  const quiet=example({},38,'时间结束')
  const report=analyseFlight(quiet)
  assert.match(report.headline,/未变/)
  assert.equal(report.quiet,38)
  assert.equal(report.moments.length,1)
  const late=analyseFlight(example({2:[66,77]},34,'时间结束'))
  assert.match(late.headline,/红方以 11 点/)
  assert.ok(late.moments.some(m=>m.title==='最后一次机况变化'))
  const tie=example({20:[0,0]},20,'空中相撞')
  tie.at(-1).collision={tick:20*HZ,loss:[100,100]}
  const d=analyseFlight(tie)
  assert.equal(d.moments.filter(m=>m.title==='两机相撞').length,1)
  assert.equal(d.headline,'两机同时出局')
  const one=example({20:[100,0]},20,'空中相撞')
  one.at(-1).collision={tick:20*HZ,loss:[0,100]}
  assert.equal(analyseFlight(one).moments[0].title,'两机相撞')
})

test('连续近距、重复擦过和断帧按可用记录处理，无终局不制作报告',()=>{
  const f=example({20:[90,0]})
  for(const [i,frame] of f.entries()){
    const a=frame.p[1]
    a.x=i<2*HZ||i>=5*HZ&&i<8*HZ?440:i<5*HZ?920:1200
  }
  const all=analyseFlight(f)
  assert.equal(all.passes,2)
  assert.ok(Math.abs(all.near-5)<.02)
  delete f[3*HZ]
  const s=analyseFlight(f)
  assert.equal(s.from,3*HZ+1)
  assert.equal(s.passes,1)
  assert.equal(analyseFlight(f.slice(0,-1)),undefined)
  assert.equal(analyseFlight([],0),undefined)
  assert.equal(analyseFlight(f,f.length-1),undefined)
})

test('实际整局的曲线首尾、两方平均速度和跳转时间均对应模拟记录',()=>{
  const q=new URLSearchParams('map=pillars&jet=orca&red_jet=volt&blue=hunter&red=hunter&seed=10')
  const {seed,pilots}=duelOpening(q)
  const frames=exhibition(seed,matchSetup(q),pilots)
  const r=analyseFlight(frames)
  assert.deepEqual(r.curve[0].life,[100,100])
  assert.deepEqual(r.curve.at(-1).life,frames.at(-1).p.map(p=>p.life))
  for(const i of [0,1]){
    assert.equal(r.flight[i].mean,Math.round(frames.reduce((s,f)=>s+f.p[i].speed,0)*3.6/frames.length))
    assert.ok(r.flight[i].peak>=r.flight[i].mean)
  }
  assert.ok(r.moments.length>0&&r.moments.length<=3)
  for(const m of r.moments){
    assert.ok(m.tick<=r.end&&m.tick>=r.from)
    assert.equal(frames[momentStart(r,m.tick)].winner,null)
  }
})
