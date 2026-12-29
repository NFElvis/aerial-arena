import test from 'node:test'
import assert from 'node:assert/strict'
import {hash,historical,fixtures} from '../tools/director/lesson-judge.mjs'
import {lessons,selectionMinutes} from '../tools/director/lesson-policy.mjs'
import {teach} from '../tools/director/lesson-flow.mjs'
import {studyRoom,studyCommand} from '../tools/director/study-room.mjs'

const base=historical()
const trial=(file=base)=>({source:hash(file),seed:1,rows:fixtures(1).map((g,j)=>({...g,id:j+1,damage:0,points:1,outcome:'D'})),
  stats:Object.fromEntries(['all','rookie','intercept','circle','pressure'].map(k=>[k,{points:48,penalties:0}]))})
const defaults={base,initial:trial(),name:'Self',run:async f=>trial(f),save:()=>{},log:()=>{}}
const patch=JSON.stringify([{from:'var ps=1560',to:'var ps=1563'}])

test('四阶段共120分钟，时间用完后四次都能再用完整5分钟，无额外开发权限',async()=>{
  assert.equal(lessons.reduce((n,x)=>n+x.minutes,0),120)
  assert.equal(selectionMinutes,5)
  for(let round=1;round<=4;round++){
    let clock=0,selection=0,work=0
    const {report}=await teach({...defaults,round,now:()=>clock,call:async(kind,prompt,ms,meta)=>{
      assert.equal(kind,'student')
      if(!meta.selecting){work+=ms;clock+=ms;return '我先想一想。【聊】'}
      assert.equal(ms,300000)
      selection++
      clock+=ms
      return '保留当前版本。【收工0】'
    }})
    assert.equal(work,[30,30,40,20][round-1]*60000)
    assert.equal(report.spentMs,work)
    assert.equal(report.selectionMs,300000)
    assert.equal(report.selectedByStudent,true)
    assert.equal(selection,1)
  }
})
test('有效工时排除故障、试飞、老师回复和点播等待，独立选稿仅能选已验证的稿',async()=>{
  let clock=0,attempt=0,finals=0,teachers=0,orders=0
  const {report}=await teach({...defaults,name:'Astra',now:()=>clock,
    run:async file=>{clock+=800000;return trial(file)},
    study:async ({role,index,order})=>{
      clock+=400000;orders++
      return {order,role,index,clips:[],text:'裁判细节：已复核第16局'}
    },
    call:async(kind,prompt,ms,m)=>{
      if(kind==='teacher'){
        assert.doesNotMatch(prompt,/function pilot|AA_MEM|@aerial-pilot/)
        clock+=500000;teachers++
        if(teachers===1)return '先查一下。【回放 0 16】'
        assert.match(prompt,/已复核第16局/)
        return '你自己怎么看？'
      }
      assert.match(prompt,/function pilot/)
      if(m.selecting){
        assert.match(prompt,/选稿期间关闭点播/)
        assert.equal(teachers,3)
        finals++;clock+=3000
        if(finals===1)return '再看一遍。【回放 0 16】'
        if(finals===2)return '再改一次。【试飞1】'
        return '还是第一稿。【收工1】'
      }
      clock+=1000
      if(kind==='code')return patch
      attempt++
      if(attempt===1)throw Error('模型响应超时')
      if(attempt===2)return '老师，我想研究前半程。'
      if(attempt===3)return '我去改。【试飞0】'
      if(attempt===4)return '回来看一下。【对比 0 1 16】'
      if(attempt===5)return '先听老师说。'
      return '行，先收工。【交卷】'
    }})
  assert.equal(report.failedMs,1000)
  assert.equal(report.spentMs,6000)
  assert.equal(report.selectionMs,9000)
  assert.equal(report.pick,1)
  assert.equal(orders,2)
  assert.deepEqual(report.requests.map(t=>t.role),['教练','学生'])
  assert.equal(report.requests[1].after,'先听老师说。')
})
test('只能读本班已有版本，越界点播和非法加练均不会运行裁判或读取考题',async()=>{
  const drafts=[{file:base,trial:trial()}]
  const room=studyRoom({lane:'Astra',round:1,save:()=>assert.fail(),capture:()=>assert.fail()})
  for(const order of ['【回放 1 1】','【回放 0 49】','【回放 0 1 0 150 0.1】','【回放 0 1 0 1 0】',
    '【回放 2.1 8】','【回放 加1.1】','【对比 0 Opus 2】','【加练 0 维港 exam 1】','【加练 0 天柱峰林 pressure 4】',
    '【加练 0 ../abc pressure 1】','【回放 毕业赛 1】','【回放 下999999】']){
    assert.equal((await room({drafts,role:'学生',order,index:1})).error,true,order)
  }
  const archive=await room({drafts,role:'学生',order:'【目录 上 E J 1】',index:1})
  assert.match(archive.text,/首届上半场/)
  const list=await room({drafts,role:'学生',order:'【目录 0】',index:2})
  assert.equal(list.text.split('\n').length,49)
  assert.equal(studyCommand('这句只是说到【回放 1 3】，还在讨论。'),null)
  assert.equal(studyCommand('放大一下。【回放 下626 17.6 18.4 0.1】').kind,'回放')
})
test('选稿时无有效回复可恢复一次，未选不伪称主动退稿',async()=>{
  let clock=0
  const {report}=await teach({...defaults,now:()=>clock,call:async(k,p,ms,m)=>{
    if(m.selecting){clock+=ms;throw Error('模型响应超时')}
    clock+=ms;return '再想想。【聊】'
  }})
  assert.equal(report.spentMs,1800000)
  assert.equal(report.selectionMs,0)
  assert.equal(report.failedMs,600000)
  assert.equal(report.selectedByStudent,false)
  assert.match(report.result,/未选稿/)
})
