import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {HZ,clone,openView} from '../src/core.ts'
import {assigned,assemble} from '../src/challengers.ts'
import {runContest} from '../src/contest.ts'
import {terrainBreak} from '../src/terrainBreak.ts'
import {analyseFlight} from '../src/debrief.ts'
import {highlights} from '../src/chapters.ts'
import {duelOpening,exhibition} from '../src/exhibition.ts'
import {matchSetup} from '../src/catalog.ts'

const body=readFileSync('examples/challenge/flight.template.js','utf8')
async function fly(map,blue,red){
  const entries=[blue,red].map(id=>({card:{kit:assigned(id)},source:assemble(id,body)}))
  const frames=[]
  const result=await runContest(entries,map,'335d681d8662060c732ec32e7935294e',{frame:s=>frames.push(clone(s))})
  assert.deepEqual(result.failures,[])
  return frames
}

test('维港 · 接敌后地形挡住两机并耗尽锁定进度，战报与回放回到同一刻',async()=>{
  const f=await fly('city','gull','shear')
  const m=terrainBreak(f,0)
  assert.equal(m.reset,0)
  assert.equal(m.at,m.tick-2*HZ)
  assert.ok(m.duration>=.8*HZ)
  assert.ok(f[m.tick-1].p[0].lock>=12)
  assert.equal(f[m.tick+m.duration-1].p[0].lock,0)
  assert.equal(openView(...f[m.tick].p),false)
  assert.ok(openView(...f[m.tick+m.duration].p))
  const note=analyseFlight(f).moments.find(e=>e.title==='地形遮挡')
  assert.match(note.note,/蓝方锁定进度归零/)
  assert.equal(note.rewind,m.at)
  assert.equal(highlights(f,0).find(e=>e.label==='遮挡').at,m.at)
  assert.ok(!highlights(f.slice(0,m.tick+m.duration+1),0,m.tick).some(e=>e.label==='遮挡'))
})

test('地形回看 · 排除开局未见、云中、不完整、超距和短暂闪断，不猜测导弹脱锁',async()=>{
  const f=await fly('canyon','echo','gull')
  const m=terrainBreak(f,0)
  assert.equal(m.reset,undefined)
  assert.ok(m.duration>HZ)
  assert.match(analyseFlight(f).moments.find(e=>e.title==='地形遮挡').note,/重见时相距/)
  const end=m.tick+m.duration
  const short=f.slice(0,end+1)
  assert.equal(terrainBreak(short,m.tick),undefined)
  assert.equal(terrainBreak(f.slice(0,end),0),undefined)
  for(const patch of [s=>{s.p[0].clouded=true},s=>{s.p[1].x+=17000},s=>{s.tick++}]){
    const copy=short.slice()
    copy[m.tick+1]=clone(short[m.tick+1])
    patch(copy[m.tick+1])
    assert.equal(terrainBreak(copy,0),undefined)
  }
  const last=short.slice()
  last[end-15]=clone(last[end-15])
  last[end-15].sight={...last[end].sight,tick:end-15}
  assert.equal(terrainBreak(last,end-15),undefined)
})

test('玩家入口 · 维港战报和峡湾的遮挡章节使用同一段可重新接管的实飞',()=>{
  for(const [map,seed,rewind,seat] of [['city',597,807,0],['fjord',585,459,1]]){
    const params=new URLSearchParams({map,seed,blue:'hunter',red:'ace'})
    const f=exhibition(seed,matchSetup(params),duelOpening(params).pilots)
    const cover=terrainBreak(f,0)
    assert.equal(cover.reset,seat)
    assert.equal(cover.at,rewind)
    assert.ok(f[rewind].sight?.tick===rewind)
    const note=analyseFlight(f).moments.find(e=>e.title==='地形遮挡')
    assert.equal(note.rewind,rewind)
    assert.equal(highlights(f,0).find(e=>e.label==='遮挡').at,rewind)
  }
})
