import {test} from 'node:test'
import assert from 'node:assert/strict'
import {create,clone,step} from '../src/core.ts'
import {matchSetup,kitCapacity} from '../src/catalog.ts'
import {beginGroup} from '../src/armament.ts'
import {secondBeat} from '../src/payload.ts'
import {crossingClip,exhibition} from '../src/exhibition.ts'
import {analyseFlight} from '../src/debrief.ts'
import {weaponLedger,weaponReceipt,weaponTable} from '../src/weaponReport.ts'

test('完整实战的逐件发射、命中和实伤能和两方弹仓、机况逐项对上',()=>{
  const q=new URLSearchParams('map=pillars&gun=stream&pack=PPDDRRMN&red_gun=laser&red_pack=MMSSNNFB')
  const frames=exhibition(10,matchSetup(q),['hunter','hunter'])
  const last=frames.at(-1),before=structuredClone(last)
  const {weapons}=analyseFlight(frames)
  for(const [i,s] of weapons.entries()){
    const p=last.p[i],b=weapons[1-i]
    assert.equal(s.total.shots,p.shots+kitCapacity(p)-p.rockets)
    assert.equal(s.total.hits,p.hits+p.rocketHits)
    assert.equal(s.total.points+b.collision+b.terrain,100-last.p[1-i].life)
    assert.equal(s.total.points,s.joint+Object.values(s.byWeapon).reduce((n,r)=>n+r.points,0))
    assert.equal(s.byWeapon[p.gun].shots,p.shots-p.podShots)
    assert.equal(s.byWeapon.pod?.shots??0,p.podShots)
  }
  const html=weaponTable(weapons,false)
  for(const name of ['双岚','星弦','流光','叠羽','岩鹰','青隼','雨燕','碎云'])assert.ok(html.includes(name))
  assert.doesNotMatch(html,/雷鸣|长空|undefined|NaN/)
  assert.deepEqual(last,before)
})

test('点一次联动有一发主炮、六发双岚，叠羽第二拍按实际离架时间归入接管段',()=>{
  const s=create(false,1,matchSetup(new URLSearchParams('pack=PPDDM&missile=twin')))
  const frames=[clone(s)]
  step(s,[{fire:true},{}])
  beginGroup(s,0)
  frames.push(clone(s))
  for(let i=0;i<secondBeat;i++){
    step(s,[{},{}])
    frames.push(clone(s))
  }
  const last=frames.at(-1)
  last.winner=2;last.reason='时间结束'
  const {byWeapon:w}=analyseFlight(frames).weapons[0]
  assert.deepEqual([w.classic.shots,w.pod.shots,w.twin.shots,w.standard.shots],[1,6,2,0])
  const part=analyseFlight(frames,1,0).weapons[0]
  assert.deepEqual([part.byWeapon.classic.shots,part.byWeapon.pod.shots,part.byWeapon.twin.shots],[0,4,1])
})

const bolt=(id,gun,born=1)=>({id,owner:0,kind:'bolt',born,gun})
const nova=(id,born=1)=>({id,owner:0,kind:'chaser',born,card:'nova'})
function closeFrame(s,contacts,loss){
  const next=clone(s)
  next.tick++;next.projectiles=[];next.contacts=contacts
  next.p[1].life-=loss
  next.strikes={0:{tick:next.tick,loss,fatal:!next.p[1].life}}
  return next
}
function volley(life,left=bolt(1,'classic'),right=bolt(2,'pod')){
  const s=create(false,1,matchSetup(new URLSearchParams('pack=PPN')))
  s.p[1].life=life
  const stats=weaponLedger(s)
  const flying=clone(s)
  flying.tick=1
  flying.projectiles=[left,right]
  stats.record(flying,s)
  const lost=Math.min(life,5)
  const hit=closeFrame(flying,[{...left,part:'port',power:2},{...right,part:'tail',power:3},
    {owner:0,gun:'classic',surface:'ground'},{owner:1,part:'hull',power:5}],lost)
  stats.record(hit,flying)
  const stale=clone(hit);stale.tick++
  stats.record(stale,hit)
  return stats.sides
}

test('同帧超额只合并不可拆的实伤，命中照计，碰地与残留回执不重复算',()=>{
  const [exact]=volley(5)
  assert.deepEqual([exact.byWeapon.classic.points,exact.byWeapon.pod.points,exact.joint],[2,3,0])
  const [same]=volley(4,bolt(1,'pod'))
  assert.deepEqual([same.byWeapon.pod.hits,same.byWeapon.pod.points,same.joint],[2,4,0])
  for(const sides of [volley(4),volley(4,bolt(1,'pod'),bolt(2,'classic'))]){
    const [p]=sides
    assert.deepEqual([p.byWeapon.pod.points,p.byWeapon.classic.points,p.joint],[0,0,4])
    assert.equal(p.total.hits,2)
    assert.equal(p.total.points,4)
    assert.match(weaponTable(sides,false),/合击/)
  }
})

test('近炸纳入命中，只用这一次的机况损失，击毁溢出和连续命中累计值不加分',()=>{
  const s=create(false,2,matchSetup(new URLSearchParams('pack=NN')))
  s.p[1].life=6
  const stats=weaponLedger(s),flying=clone(s)
  flying.tick++;flying.projectiles=[nova(55)]
  stats.record(flying,s)
  const hit=closeFrame(flying,[{...nova(55),part:'hull',power:14,splash:true}],6)
  hit.strikes[0].total=90
  const receipt=weaponReceipt(hit,0,c=>c.card)
  assert.equal(receipt.fatal,true)
  assert.equal(receipt.contacts[0].points,6)
  stats.record(hit,flying)
  const row=stats.sides[0].byWeapon.nova
  assert.deepEqual([row.shots,row.hits,row.graze,row.points],[1,1,1,6])
  assert.match(weaponTable(stats.sides,false),/碎云命中含 1 次近炸/)
})

test('段前弹在接管后命中只单列，段前与段内弹同帧过量无法拆分时双方都不冒领',()=>{
  for(const life of [22,12]){
    const s=create(false,7,matchSetup(new URLSearchParams('pack=NN')))
    s.tick=35;s.projectiles=[nova(7,21)];s.p[1].life=life
    const stats=weaponLedger(s),flying=clone(s)
    flying.tick++;flying.projectiles.push(bolt(10,'classic',36))
    stats.record(flying,s)
    const hit=closeFrame(flying,[{...s.projectiles[0],part:'hull',power:14,splash:true},
      {...flying.projectiles[1],part:'tail',power:2}],Math.min(life,16))
    stats.record(hit,flying)
    const p=stats.sides[0],mixed=life===12
    assert.deepEqual([p.total.shots,p.total.hits,p.total.points,p.joint],[1,1,mixed?0:2,0])
    assert.equal(p.byWeapon.nova.hits,0)
    assert.deepEqual([p.prior.hits,p.prior.points,p.mixed],[1,mixed?0:14,mixed?12:0])
    assert.match(weaponTable(stats.sides,true),/仅统计本段发射.*段前发射/)
  }
})

test('真实迎头相撞与触地损失计在本机，不记作对手的武器伤害',()=>{
  const crash=analyseFlight(crossingClip(false))
  for(const side of crash.weapons){
    assert.equal(side.collision,100)
    assert.equal(side.total.points,0)
  }
  const s=create(false,3,matchSetup()),frames=[clone(s)]
  s.p[0].y=-50
  step(s,[{},{}])
  const {weapons}=analyseFlight([...frames,s])
  assert.equal(weapons[0].terrain,100)
  assert.equal(weapons[1].total.points,0)
  assert.match(weaponTable(weapons,false),/蓝方另因撞击地形损失 100 点/)
})
