import test from 'node:test'
import assert from 'node:assert/strict'
import {shotReview} from '../tools/shot-review.mjs'
import {compare} from '../tools/paired-theatre.mjs'
import {entrant} from '../tools/referee.mjs'
import {runContest} from '../src/contest.ts'
import {skyDist} from '../src/core.ts'

test('按每颗主炮弹离膛时的距离分组，命中时已穿过分界也不换组',()=>{
  const review=shotReview()
  const bolt=(id,owner=0,gun='classic')=>({id,owner,kind:'bolt',gun,born:id})
  const a=bolt(1),b=bolt(2),pod=bolt(3,0,'pod'),c=bolt(4,1),d=bolt(5,1)
  const hit=p=>({...p,part:'engine'})
  const frame=(tick,d,projectiles=[],contacts=[])=>review.frame({tick,projectiles,contacts},d)
  frame(1,300,[a])
  frame(2,299.99,[a,b])
  frame(3,500,[a,b,pod])
  frame(4,600,[a,pod,c],[{...b,surface:'ground'}])
  frame(5,900,[c,d],[hit(a),hit(pod),hit({...d,kind:'chaser'})])
  frame(6,250,[d],[hit(c)])
  assert.deepEqual(review.sides,[
    {shots:[1,1,0,0],hits:[0,1,0,0],pod:1,podHits:1},
    {shots:[0,0,1,1],hits:[0,0,1,0],pod:0,podHits:0}
  ])
  assert.throws(()=>frame(7,400,[],[hit(c)]),/缺少离膛/)
})

test('裁判换座的中距命中由弹丸和机体实际接触计数，观察不改变赛果',async()=>{
  const seats=await Promise.all(['gull','wick'].map(id=>entrant('ace:'+id)))
  const draw='f1844f9f1119a300a0d291b7b843e778'
  const review=shotReview()
  const plain=await runContest(seats,'coast',draw)
  const born=new Map(),mid=[0,0],hits=[0,0]
  const observed=await runContest(seats,'coast',draw,{frame(s){
    const d=skyDist(...s.p)
    review.frame(s,d)
    for(const p of s.projectiles)if(p.kind==='bolt'&&!born.has(p.id)){
      born.set(p.id,d)
      if(d>=300&&d<600)mid[p.owner]++
    }
    for(const h of s.contacts)if(h.kind==='bolt'&&h.part&&born.get(h.id)>=300&&born.get(h.id)<600)hits[h.owner]++
  }})
  assert.deepEqual(observed.failures,[])
  assert.deepEqual(observed.score,plain.score)
  assert.ok(hits.some(n=>n>0))
  assert.deepEqual(review.sides.map(r=>r.shots[1]),mid)
  assert.deepEqual(review.sides.map(r=>r.hits[1]),hits)
})

test('配对比较拒绝丢座、重复开局和悄悄调换的航线',()=>{
  const a={a:'gull',b:'wick',map:'coast',index:0,k:0,draw:'10'.repeat(16),swap:0,win:0,
    hp:[80,0],points:[3,0],rounds:shotReview().sides}
  const b={...a,a:a.b,b:a.a,swap:1}
  const data={queue:'court',mode:'league',base:'test',sampling:'balanced',rows:[a,b]}
  const improved={...b,win:1,hp:[0,20],points:[0,3]}
  const r=compare(data,{...data,rows:[a,improved]})
  assert.equal(r.ranks[0].id,'gull')
  assert.equal(r.ranks[0].changePP,50)
  assert.equal(r.ranks[0].sePP,null)
  for(const rows of [[a],[a,b,a,b],[a,{...b,draw:'00'.repeat(16)}],[a,{...b,index:1}]]){
    assert.throws(()=>compare(data,{...data,rows}))
  }
})
