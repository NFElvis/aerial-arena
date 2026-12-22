import {spotlight,topMoments} from '../src/cupMoments.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {register} from '../src/contest.ts'
import {assemble} from '../src/challengers.ts'
import {roundName,createCup,ties,table,progress,champions,upcoming,settle,resolution,fieldError,report,titleReason} from '../src/tournament.ts'
import {CupArchive,unpackFilm} from '../src/cupArchive.ts'
import {nextFlight,flightQueue,cupWorkers} from '../src/cupRunner.ts'
import {recordContest,reviewSortie} from '../src/sortie.ts'

const cards=n=>Array.from({length:n},(_,i)=>({callsign:'选手'+i,identity:'id:'+i,sha256:'sha'+i}))
const start=(n,format='league')=>createCup(cards(n),format,'rotation','test')
const result=(winner,life=winner===2?[50,50]:winner?[0,60]:[60,0])=>({
  failures:[],score:{tick:60,verdict:winner===2?'stalemate':'elimination',winner,life,points:winner===2?[1,1]:winner?[0,3]:[3,0]}
})
const play=(c,d)=>{
  const t=upcoming(c),g=t.games.find(g=>!g.decision)
  settle(c,t,g,d)
  return t
}
test('2 至 16 人单循环，每轮至多出赛一次，所有选手相遇且对调座次',()=>{
  for(let n=2;n<=16;n++){
    const cup=start(n),seen=new Set()
    for(const round of cup.rounds){
      const players=new Set()
      for(const t of round){
        assert.equal(t.map,round[0].map)
        assert.equal(t.games[0].draw,t.games[1].draw)
        assert.deepEqual(t.games.map(g=>g.swap),[0,1])
        seen.add([...t.seats].sort().join('/'))
        for(const id of t.seats){assert(!players.has(id));players.add(id)}
      }
    }
    assert.equal(seen.size,n*(n-1)/2)
    assert.equal(ties(cup).length,seen.size)
  }
})
test('首局结束不计半组分，不允许重记，同分同净机况可并列',()=>{
  const cup=start(2),t=play(cup,result(0))
  assert.deepEqual(table(cup).map(p=>p.played),[0,0])
  assert.throws(()=>settle(cup,t,t.games[0],result(0)),/重复/)
  play(cup,result(0))
  assert.deepEqual(table(cup).map(p=>p.rank),[1,1])
  assert.equal(champions(cup).length,2)
  const c=start(2),m=play(c,result(0,[91,0]))
  play(c,result(0,[22,0]))
  assert.equal(table(c)[0].id,m.seats[0])
  assert.match(titleReason(c),/同积 3 分.*净机况领先 138 点/)
  assert.equal(table(c)[0].delta,69)
  assert.equal(table(c)[1].delta,-69)
})
test('任意人数淘汰赛，轮空不计胜，整轮打完才生成对阵，冠军路径连贯',()=>{
  for(let n=2;n<=16;n++){
    const c=start(n,'knockout')
    assert.equal(c.rounds[0].filter(t=>!t.games.length).length,2**Math.ceil(Math.log2(n))-n)
    while(upcoming(c)){
      const t=upcoming(c),first=t.seats[0]<t.seats[1]?0:1
      play(c,result(first));play(c,result(first^1))
    }
    assert.equal(roundName(c,c.rounds.length-1),'决赛')
    assert.deepEqual(champions(c),[0])
    assert.deepEqual(progress(c),{total:n-1,done:n-1,games:2*(n-1)})
  }
})
test('淘汰赛同分只追加一次全新双局，按原选手累计；绝对平局采用预先抽好的签位',()=>{
  const c=start(2,'knockout'),t=play(c,result(1))
  play(c,result(1))
  assert.equal(t.games.length,4)
  assert.notEqual(t.games[0].draw,t.games[2].draw)
  assert.equal(t.games[2].draw,t.games[3].draw)
  play(c,result(2));play(c,result(2))
  assert.deepEqual(champions(c),[t.seats[t.lot]])
  assert.equal(resolution(t).reason,'同分同机况 · 赛前抽签')
  assert.deepEqual(report(c).fixtures[0].points,[5,5])
})
test('全员连续双判负不产生虚假冠军，空签能传递到决赛',()=>{
  for(const mode of ['knockout','league']){
    const c=start(8,mode)
    while(upcoming(c))play(c,{failures:[{seat:0},{seat:1}],score:{...result(2).score,verdict:'doubleFault',points:[0,0]}})
    assert.deepEqual(champions(c),[])
    assert.equal(table(c).every(t=>t.wins===0),true)
  }
})
test('批量报名拒绝同一个文件、换皮身份、重名和超额名单',()=>{
  const [one,two]=cards(2)
  assert.match(fieldError([one],one),/文件/)
  assert.match(fieldError([one],{...two,identity:one.identity}),/身份/)
  assert.match(fieldError([one],{...two,callsign:one.callsign}),/呼号/)
  assert.throws(()=>start(1),/至少/)
  assert.throws(()=>start(17),/最多/)
})
test('中断、技术失败与写盘失败均保留原抽签，比赛录像可核验且无程序正文',async()=>{
  const pilots=await Promise.all([
    readFile('examples/probes/full.pilot.js','utf8').then(register),
    readFile('examples/challenge/flight.template.js','utf8').then(body=>register(assemble('wick',body)))
  ])
  const judge={commit:'a'.repeat(40),fingerprint:'0'.repeat(64),runtime:'Node'}
  const registry=new Map(pilots.map(p=>[p.card.sha256,p]))
  const archive=new CupArchive()
  await archive.save(createCup(pilots.map(p=>p.card),'league','coast',judge.fingerprint))
  const c=archive.current,draw=upcoming(c).games[0].draw
  const ac=new AbortController(),noop=()=>{}
  let tries=0
  const fail=async()=>{tries++;throw Error('unavailable')}
  await assert.rejects(nextFlight(archive,registry,fail,ac.signal,noop),/已重试/)
  assert.equal(tries,2)
  ac.abort()
  await assert.rejects(nextFlight(archive,registry,fail,ac.signal,noop))
  assert.equal(tries,2)
  assert.equal(upcoming(archive.current).games[0].draw,draw)
  const original=await recordContest(upcoming(c).seats.map(i=>pilots[i]),'coast',draw,judge)
  const work=()=>nextFlight(archive,registry,async()=>original,new AbortController().signal,noop)
  const save=archive.save
  archive.save=async()=>{throw Error('模拟磁盘已满')}
  await assert.rejects(work(),/磁盘/)
  assert.equal(c.revision,0)
  archive.save=save
  const match=await work()
  assert.equal(archive.current.revision,1)
  const r=await unpackFilm(await archive.read([c.id,0,0,draw,0].join('.')),judge)
  assert.equal(r.fixture.draw,match.games[0].draw)
  assert.doesNotThrow(()=>reviewSortie(r,judge,false))
  assert(!JSON.stringify(report(archive.current)).includes('function pilot'))
  assert(!JSON.stringify(r).includes('function pilot'))
})

test('同分先比较处罚，再按胜场、净机况，没有处罚的胜者不会因对手判负赚取虚假机况',()=>{
  const cup=start(2),first=play(cup,{...result(0,[100,100]),failures:[{seat:1}]})
  play(cup,result(0,[100,0]))
  assert.equal(table(cup)[0].id,first.seats[0])
  assert.equal(table(cup)[0].delta,-100)
  assert.match(titleReason(cup),/违规更少/)
})

test('精彩段来自真实机况落后和命中记录，同一组最多入选一次，技术判负不入选',()=>{
  const frame=(blue,red,hits)=>({p:[{life:blue,rocketHits:0},{life:red,rocketHits:hits}]})
  const checkpoints=Array.from({length:21},()=>frame(100,100,0))
  checkpoints[8]=frame(100,39,0)
  checkpoints[20]=frame(0,39,2)
  const decision={...result(1,[0,39]),lastDamage:1200}
  decision.score.tick=1200
  const pick=spotlight({decision,checkpoints})
  assert.equal(pick.tag,'逆转取胜')
  assert.match(pick.detail,/61/)
  assert.equal(pick.tick,600)
  assert.equal(pick.view,'trail')
  assert.equal(pick.focus,1)
  assert.equal(spotlight({decision:{...decision,failures:[{}]},checkpoints}),undefined)
  const cup=start(4)
  for(const [i,t] of ties(cup).entries())for(const g of t.games)g.pick={...pick,weight:i}
  const best=topMoments(cup)
  assert.deepEqual(best.map(b=>b.point.weight),[5,4,3])
})

function rehearsal(n,format='league'){
  const archive=new CupArchive()
  archive.current=start(n,format)
  const pilots=new Map(archive.current.players.map(card=>[card.sha256,{card,source:'fixture'}]))
  const record=(order,g,winner=0)=>({fixture:{map:g.map,draw:g.draw,players:order.map(p=>p.card)},
    checkpoints:[],actions:[],decision:result(winner)})
  return {archive,pilots,record}
}

test('网页联赛并算、按序落盘，首局未完成时限制预取数，暂停不提交后续局',async()=>{
  assert.equal(cupWorkers(32,8),12)
  assert.equal(cupWorkers(8,1),2)
  assert.equal(cupWorkers(1),1)
  const {archive,pilots,record}=rehearsal(4)
  const order=ties(archive.current).flatMap(t=>t.games)
  const calls=[],finished=[]
  const ac=new AbortController(),front=Promise.withResolvers(),signal=Promise.withResolvers()
  const next=flightQueue(archive,pilots,async(pair,g)=>{
    const index=calls.push(g)-1
    if(!index)await front.promise
    if(index===3)signal.resolve()
    finished.push(index)
    return record(pair,g)
  },ac.signal,2)
  const task=next(()=>{})
  await signal.promise
  assert.equal(calls.length,4)
  assert.equal(archive.current.revision,0)
  assert.deepEqual(calls,order.slice(0,4))
  assert.deepEqual(finished,[1,2,3])
  await assert.rejects(next(()=>{}),/变更/)
  front.resolve()
  await task
  assert.equal(archive.current.revision,1)
  assert(table(archive.current).every(p=>p.played===0))
  await next(()=>{})
  assert.equal(archive.current.revision,2)
  assert.equal(table(archive.current).reduce((n,p)=>n+p.played,0),4)
  ac.abort()
  await assert.rejects(next(()=>{}),{name:'AbortError'})
  assert.equal(archive.current.revision,2)
  const rest=flightQueue(archive,pilots,async(p,g)=>record(p,g),new AbortController().signal,3)
  while(upcoming(archive.current))await rest(()=>{})
  assert.equal(archive.current.revision,12)
  assert(table(archive.current).every(p=>p.played===6))
})

test('并行淘汰赛插入加赛，决赛等两场晋级后再启动，只赛一组不预跑下一组',async()=>{
  for(const width of [1,2,3,8]){
    const {archive,pilots,record}=rehearsal(4,'knockout')
    const calls=new Set()
    const referee=async(p,g)=>{
      const key=g.draw+'/'+g.swap
      assert(!calls.has(key))
      calls.add(key)
      return record(p,g,2)
    }
    const ac=new AbortController()
    const first=flightQueue(archive,pilots,referee,ac.signal,width,true)
    for(let i=0;i<4;i++)await first(()=>{})
    assert.equal(calls.size,4)
    assert.equal(archive.current.rounds.length,1)
    const rest=flightQueue(archive,pilots,referee,ac.signal,width)
    for(let i=4;i<12;i++)await rest(()=>{})
    assert.equal(calls.size,12)
    assert.equal(upcoming(archive.current),undefined)
    assert.equal(champions(archive.current).length,1)
  }
  const {archive,pilots,record}=rehearsal(8,'knockout')
  const next=flightQueue(archive,pilots,async(p,g)=>record(p,g,2),new AbortController().signal,3)
  while(upcoming(archive.current))await next(()=>{})
  assert.equal(archive.current.revision,28)
})
