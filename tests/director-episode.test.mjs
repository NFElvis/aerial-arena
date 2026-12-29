import test from 'node:test'
import assert from 'node:assert/strict'
import {options,produce,leaders,noteResult} from '../tools/director/episode.mjs'
import {students,schedule,stats,board,archives} from '../tools/director/episode-arena.mjs'
import {counts,checkBoard} from '../tools/director/episode-check.mjs'
import {fixtures,hash,historical} from '../tools/director/lesson-judge.mjs'
import {scripted} from '../tools/director/episode-cast.mjs'
import {escapeHtml} from '../tools/director/episode-page.mjs'
import {picks} from '../tools/director/episode-films.mjs'
import {transcript} from '../tools/director/episode-report.mjs'

test('整期排练与重建报告都不调用模型，不能混用或省略模式',()=>{
  for(const a of [[],['abc'],['../abc','--offline'],['a','--offline','--live'],['a','--report','--resume'],['a','--offline','--resume','--live']])assert.throws(()=>options(a))
  for(const mode of ['--offline','--report'])assert.equal(options(['e',mode]).live,false)
  assert.equal(options(['demo','--offline','--resume']).resume,true)
  assert.equal(options(['a','--offline','--reuse=old']).reuse,'old')
  assert.throws(()=>options(['a','--live','--reuse=old']))
  assert.throws(()=>options(['a','--offline','--reuse=../demo']))
  assert.equal(archives().A,historical())
})
const fakeRow=(g,winner=2)=>({...g,points:winner===2?[1,1]:winner?[0,3]:[3,0],winner,tick:110,life:[25,25],faults:[],reason:winner===2?'平局':'战机被击毁',verdict:winner===2?'draw':'elimination'})
test('四项考核合计 3024 局，同一考官跨班同题，红蓝对调。篡改开局或成绩会被拒收',()=>{
  const key='test'
  for(const [name,count] of Object.entries(counts)){
    const rows=schedule(name,key).map(g=>fakeRow(g))
    assert.equal(rows.length,count)
    assert.notEqual(rows[0].draw,schedule(name,key+'2')[0].draw)
    for(let i=0;i<rows.length;i+=2){
      assert.equal(rows[i].draw,rows[i+1].draw)
      assert.deepEqual([rows[i].seat,rows[i+1].seat],[0,1])
    }
    const groups=new Map()
    for(const g of rows){
      const key=g.vs+g.map+g.draw+g.seat
      if(!groups.has(key))groups.set(key,new Set())
      groups.get(key).add(g.id)
    }
    for(const ids of groups.values())assert.equal(ids.size,name==='duel'?1:name==='masters'?3:4)
    const scores=board(rows)
    if(name==='duel')scores.Opus=stats(rows,true)
    const record={stage:name,rows,scores,count}
    checkBoard(name,record,key)
    rows[0].points[0]++
    assert.throws(()=>checkBoard(name,record,key))
    rows[0].points[0]--
    rows[1].draw=null
    assert.throws(()=>checkBoard(name,record,key))
  }
})
test('首胜和首个武器击毁可以出现在不同局，教练奖与全场第一分开，平分不强行指定',()=>{
  const rows=schedule('masters','k').map(g=>fakeRow(g))
  rows[0]={...fakeRow(rows[0],0),reason:'撞上石峰'}
  rows[1]=fakeRow(rows[1],1)
  const s=stats(rows)
  assert.equal(s.first,1);assert.equal(s.firstKill,2)
  assert.equal(s.kills,1)
  assert.ok(picks('masters',rows).some(x=>x.g.no===2&&x.reason==='首次武器击毁'))
  const scores={Astra:{points:12},Opus:{points:12},Self:{points:14},Base:{points:99}}
  assert.deepEqual(leaders(scores,students),['Self'])
  assert.deepEqual(leaders(scores,students.slice(0,2)),['Astra','Opus'])
  assert.deepEqual(noteResult([{id:1},{id:2},{id:3}],3,[{}, {parent:0},{parent:0},{parent:1}]).map(n=>n.status),['由此继续改','未选入交卷路线','交卷版'])
})
test('全期流程隔离学生程序与封信，模拟师生、白板、独立交卷、采访，隐去代写信息',async()=>{
  const stages=[],timeline=[],saved={}
  const judge={
    practice:(file,seed)=>({source:hash(file),seed,rows:fixtures(seed).map((g,i)=>({...g,id:i+1,points:1,damage:0,outcome:'D'})),
      stats:Object.fromEntries(['all','rookie','intercept','circle','pressure'].map(k=>[k,{win:0,draw:48,loss:0,points:48,gun:{shots:12,hits:1},penalties:0}]))}),
    grade:(n,key)=>{stages.push(n);return schedule(n,key).map(g=>fakeRow(g))}
  }
  const result=await produce({id:'unit',key:'test',live:false,judge,stage:()=>{},save:(n,d)=>{saved[n]=d},
    call:async(lane,role,prompt,ms,meta)=>{
      timeline.push([lane,role,meta.scene])
      if(role==='teacher'){
        assert.notEqual(lane,'Self')
        assert.doesNotMatch(prompt,/@aerial-pilot|function pilot|var ps=/)
        if(meta.scene==='teach')assert.notEqual(meta.round,4)
      }else{
        assert.match(prompt,/function pilot\(view\)/)
        if(meta.scene!=='interview')assert.doesNotMatch(prompt,/我怕她为了省子弹|怕她又在最后/)
      }
      return scripted(lane,role,prompt,meta)
    }})
  assert.deepEqual(stages,['mid','duel','exam','masters'])
  assert.equal(result.practiceCount,1200)
  assert.equal(result.letters.Astra.actual,'原样保留')
  assert.equal(result.letters.Opus.actual,'独立改稿')
  assert.equal(result.bets.length,15)
  assert.equal(result.notes.length,7)
  const events=n=>result.events.filter(x=>x.type===n)
  assert.equal(events('break').length,5)
  assert.equal(events('interview').length,5)
  assert.ok(events('seal').at(-1).id<events('pick')[9].id)
  assert.ok(events('open')[0].id>events('pick').at(-1).id)
  assert.equal(timeline.filter(x=>x[1]==='code').length,13)
  assert.equal(saved['Self/r1-start.pilot.js'],historical())
  assert.doesNotMatch(transcript(result),/@aerial-pilot|【收工|function pilot/)
  assert.doesNotMatch(escapeHtml('<img src="x"><script>'),/[<>"]/)
})
