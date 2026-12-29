import test from 'node:test'
import assert from 'node:assert/strict'
import {HZ,clone} from '../src/core.ts'
import {matchSetup} from '../src/catalog.ts'
import {setRange} from '../src/e6/range.ts'
import {inventory} from '../src/conditionHud.ts'
import {defenseCue} from '../src/threatHud.ts'
import {warningBand} from '../src/warning.ts'
import {missiles,railTicks,pointsByCard,runs} from '../src/e8/weapons.ts'
import {e7Step,e8Step as fly} from '../tools/envelope/physical.mjs'
import {salvo} from '../tools/envelope/e8-salvo.mjs'

test('E8 · 各组共用 3 秒恢复，再次取得锁定才能发射，旧挂架仍按原节拍',()=>{
  assert.equal(railTicks,3*HZ)
  for(const [pack,id] of [['MMMM----','standard'],['LLLL----','horizon'],['SSSS----','swift'],
    ['DDDD----','twin'],['RRRR----','comet'],['NN------','nova']]){
    const {groups,locks}=salvo(pack,id)
    assert.equal(missiles[id].cycle,railTicks)
    assert.ok(groups.length>=2)
    for(const [i,g] of groups.entries()){
      assert.equal(g.tick,36+215*i)
      assert.equal(g.count,id==='twin'?2:1)
      assert.equal(g.wait,railTicks)
      assert.equal(g.tick-locks[i],35)
    }
  }
  const swapped=salvo('MSSS----','standard',fly,'swift')
  assert.deepEqual(swapped.groups.map(g=>[g.id,g.tick]),[['standard',36],['swift',251],['swift',466]])
  assert.deepEqual(salvo('MMMM----','standard',e7Step).groups.map(g=>g.tick),[36,171,306])
})
test('E8 · 叠羽同时离架，两轮四枚正中仍留 4 点机况，重弹正中两次仍致命',()=>{
  assert.equal(pointsByCard.twin,24)
  assert.deepEqual(salvo('DDDD----','twin').hits.map(h=>h.life),[52,4])
  assert.deepEqual(salvo('RRRR----','comet').hits.map(h=>h.life),[42,0])
})
test('E8 · 挂架等待和重新锁定分段倒计时，失去目标时不能积累锁定',()=>{
  const s=fly.create(false,91,matchSetup(new URLSearchParams('jet=falcon&pack=MMMM----&missile=standard')))
  setRange(s,'trail',fly.trim)
  const a=s.p[0],state=()=>inventory(a,520,false)[1].status
  const step=()=>fly(s,[{lever:.26,missile:true},{lever:.26}])
  while(s.tick<36)step()
  assert.equal(state(),'挂架 3.0s')
  while(s.tick<215)step()
  assert.equal(a.lock,0)
  step()
  assert.equal(state(),'锁定 0.6s')
  const other=clone(s)
  other.p[1].x+=1350
  for(let i=0;i<50;i++)fly(other,[{missile:true},{}])
  assert.equal(other.p[0].lock,0)
  assert.equal(other.p[0].departure,36)
})
test('E8 · 诱饵冷却仍提示变向，近距长空开始追踪后才提示放诱饵',()=>{
  const a=fly.create(false,62,matchSetup()).p[0]
  assert.equal(warningBand(2.7,'horizon',a),'turn')
  assert.equal(warningBand(2.4,'standard',a),'turn')
  assert.equal(warningBand(2.4,'swift',a),'far')
  const age=runs.horizon.guide
  assert.equal(defenseCue(a,.48,'G',false,'horizon',age-1),'变向')
  assert.equal(defenseCue(a,.48,'G',false,'horizon',age),'G 诱饵')
  a.flareCD=150
  assert.match(defenseCue(a,.6,'G',false,'standard'),/变向.*2.5/)
  a.flares=0;a.bank=1.2;a.normalG=1
  assert.match(defenseCue(a,1,'G',false,'standard'),/拉杆转弯.*无诱饵/)
})
