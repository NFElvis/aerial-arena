import test from 'node:test'
import assert from 'node:assert/strict'
import {parse} from '../tools/director/lesson.mjs'
import {screen,edit,relay,lessons,instruction} from '../tools/director/lesson-policy.mjs'
import {settings,visibleText} from '../tools/director/lesson-model.mjs'
import {historical,hash,fixtures,paired,validateHomework} from '../tools/director/lesson-judge.mjs'
import {teach} from '../tools/director/lesson-flow.mjs'

test('课堂命令默认不计费，错误班级、越界课号和未知选项不启动',()=>{
  assert.equal(parse(['rehearse','demo']).live,false)
  for(const a of [['run','demo','Astra'],['run','demo','Other','--live'],['run','../x','Opus','--live'],['rehearse','a','--live'],['run','ok','Self','--wrong','--live']])
    assert.throws(()=>parse(a))
  assert.equal(parse(['run','d1','Astra','--live']).rounds,1)
  assert.equal(parse(['run','d1','Self','--live','--course']).rounds,4)
})
test('老师配置仅允许纯文字，豆包只取可见回复',()=>{
  const cfg=settings()
  assert.deepEqual(cfg.permissions,[{action:'*',resource:'*',effect:'deny'}])
  assert.deepEqual(cfg.agents.lecturer.permissions,cfg.permissions)
  assert.equal(visibleText({content:[{type:'thinking',text:'not-public'},{type:'text',text:'答复'}]}),'答复')
  assert.equal(visibleText({content:'成功'}),'成功')
})
test('参数、时间、规则名、长答和玩笑都可以；只拦真正贴代码的消息',()=>{
  const natural='先看看 view.inRange。要不要把判定从 150 米提前到 350 米？如果太早就放弃炮线，先试 2.2 秒怎么样？'
  assert.equal(screen(natural.repeat(5)),'')
  assert.equal(screen('用 `inRange` 试试。'),'')
  for(const text of ['function f(a){return a}','照着做 if (x) fire()','看这个 x=>x+1','act.fire=true','下面是 // @aerial-pilot'])
    assert.ok(screen(text))
  const original=historical()
  assert.ok(screen(original,[original]))
  assert.deepEqual(instruction('这是第2版。【试飞0】'),{action:'试飞',text:'这是第2版。',index:0})
})
test('老师贴代码只请她换种说法，原文不进课堂，不需要第三个模型审核',async()=>{
  const history=[],log=[]
  const reply=await relay({role:'教练',task:'聊天',history,log:x=>log.push(x),
    ask:async n=>n===1?'if (x) {fire()}':'在 300 米试试，你觉得呢？'})
  assert.equal(reply.text,'在 300 米试试，你觉得呢？')
  assert.equal(history.length,1)
  assert.ok(!JSON.stringify([history,log]).includes('fire()'))
})
test('重复贴源码不会转发，收工标记不会发给老师',async()=>{
  const history=[],opts={role:'学生',task:'交卷',history,sources:[historical()],log:()=>{}}
  assert.equal(await relay({...opts,ask:async()=>historical()}),null)
  assert.equal(history.length,0)
  assert.equal((await relay({...opts,ask:async()=>'先留原版。【收工0】'})).index,0)
  assert.equal(history[0].text,'先留原版。')
})
test('四个陪练六图换边，必须一对一使用同一开局',()=>{
  const rows=fixtures(4827).map((g,i)=>({...g,id:i+1,points:1,damage:0,outcome:'D'}))
  assert.equal(rows.length,48)
  assert.equal(new Set(rows.map(g=>g.map)).size,6)
  for(let i=0;i<48;i+=2){
    assert.equal(rows[i].draw,rows[i+1].draw)
    assert.deepEqual([rows[i].seat,rows[i+1].seat],[0,1])
  }
  const r={rows,seed:4827},s=structuredClone(r)
  assert.equal(paired(r,s).equal,48)
  s.rows[1].draw='changed'
  assert.throws(()=>paired(r,s),/配对/)
})
const change=(from,to)=>JSON.stringify([{from,to}])
const patch=change('var ps=1560','var ps=1561')
test('豆包可以直接改原稿或重写全文，替换为字面文本，身份和版本仍受保护',async()=>{
  const base=historical(),next=edit(base,patch)
  await validateHomework(next,base)
  assert(next.includes('var ps=1561'))
  assert.equal(edit(base,next),next)
  assert.ok(edit(base,change('var ps=1560','/*$&*/var ps=1561')).includes('/*$&*/'))
  assert.throws(()=>edit(base,change('var','let')))
  assert.throws(()=>edit(base,'function adjust(view,act,memo){return act}'))
  const kit=edit(base,change('jet: falcon','jet: wisp'))
  await assert.rejects(validateHomework(kit,base))
  await validateHomework(kit,base,true)
  await assert.rejects(validateHomework(kit.replace('jet: wisp','jet: fake'),base,true))
  await assert.rejects(validateHomework(kit.replace('engine: 0.35.5','engine: 0.35.3'),base,true))
  assert.equal(historical(),base)
})
const sample=(source,seed,points=1)=>({source:hash(source),seed,
  stats:Object.fromEntries(['all','rookie','intercept','circle','pressure'].map(k=>[k,{points,penalties:0}])),
  rows:fixtures(seed).map((g,i)=>({...g,id:i+1,points,damage:0,outcome:'D'}))})
async function simulate({name='Astra',round=1,posts,edits=[],run=async(f,s)=>sample(f,s,2),base=historical()}){
  const calls=[],initial=sample(base,7),log=[],files=new Map()
  const result=await teach({name,round,base,initial,call:async(kind,prompt)=>{
    assert.notEqual(kind,'review')
    calls.push({kind,prompt})
    if(kind==='teacher'){
      assert.doesNotMatch(prompt,/AA_MEM|@aerial-pilot|pilot\.seat|var ps=|【试飞|【收工/)
      return '我觉得可以再试一次。2.2 秒是不是太久了？'
    }
    assert.ok(prompt.includes('function pilot(view)')&&prompt.includes('@aerial-pilot'))
    const next=(kind==='code'?edits:posts).shift()
    if(next instanceof Error)throw next
    assert.ok(next,'多余调用 '+kind)
    return next
  },run,save:(k,v)=>files.set(k,v),log:e=>log.push(e)})
  return {calls,files,log,...result}
}
test('学生追问多轮、试飞两次，自行选回第一稿。每一次豆包都看当前全文',async()=>{
  const {calls,report,files,selected}=await simulate({
    posts:['我先解释自己的程序。','为什么？【聊】','好，再问一个。【聊】','先试试。【试飞】','这个挺好。','我想推翻它。【试飞1】','好像不行。','选第一稿。【收工1】'],
    edits:[patch,change('var ps=1561','var ps=1562')]})
  const first=edit(historical(),patch)
  assert.equal(calls.filter(c=>c.kind==='teacher').length,5)
  assert(calls.filter(c=>c.kind==='code')[0].prompt.includes(historical()))
  assert(calls.filter(c=>c.kind==='code')[1].prompt.includes(first))
  assert(calls.at(-1).prompt.includes(files.get('draft-2.pilot.js')))
  assert.equal(files.get('draft-1.pilot.js'),first)
  assert.equal(report.pick,1)
  assert.equal(report.drafts.length,3)
  assert.equal(selected,first)
  assert.equal(report.comparison.better,48)
})
test('学生可从起点再试，完整起点稿只发给该学生，能选回原稿',async()=>{
  const {calls,report,selected}=await simulate({
    posts:['先说我的想法。','试一次。【试飞】','不对劲。','从头试。【试飞0】','还是不对。','留老版。【收工0】'],
    edits:[patch,change('var ps=1560','var ps=1559')]})
  assert(calls.filter(c=>c.kind==='code')[1].prompt.includes(historical()))
  assert.equal(report.drafts[2].parent,0)
  assert.equal(selected,historical())
  assert.equal(report.kept,false)
})
test('独立改稿使用前面选中的版本，和自学班一样不联系老师',async()=>{
  assert.deepEqual(lessons.map(l=>l.minutes),[30,30,40,20])
  const base=edit(historical(),patch)
  for(const [name,round] of [['Self',1],['Opus',4]]){
    const {calls,selected}=await simulate({base,name,round,posts:['我决定保留。【收工0】']})
    assert.equal(calls.length,1);assert(calls[0].prompt.includes(base))
    assert.equal(selected,base)
  }
})
test('两次无效改稿可直接收工，不制造分数',async()=>{
  const {report,selected}=await simulate({posts:['开课。','先试。【试飞】','出了点问题。','先不改了。【收工0】'],edits:['失败','没写完']})
  assert.equal(report.after,null);assert.equal(selected,historical())
})
test('超时和裁判拒收都允许重新交作业，不重复前面的交流',async()=>{
  for(const timeout of [true,false]){
    let n=0
    const {report,calls}=await simulate({posts:['开课。','试试。【试飞】','这次可以。','选修改版。【收工1】'],
      edits:[timeout?Error('模型响应超时'):patch,patch],run:async(f,s)=>{
        if(!timeout&&!n++)throw Error('裁判拒收练习程序')
        return sample(f,s,2)
      }})
    assert.equal(calls.filter(x=>x.kind==='code').length,2)
    assert.equal(calls.filter(x=>x.kind==='teacher').length,2)
    assert.equal(report.pick,1)
  }
})

test('兼容 3.0 旧课回看 · 即使第二稿编程耗尽可试飞时间，仍留出最后90秒由学生选择已验证稿',async()=>{
  let now=0,n=0
  const base=historical(),initial=sample(base,7)
  const {report}=await teach({name:'Self',base,initial,reserveMs:90000,now:()=>now,log:()=>{},save:()=>{},
    run:async(f,s)=>sample(f,s,2),
    call:async(kind,prompt,ms)=>{
      n++
      if(n===1){now+=210000;return '先试试。【试飞0】'}
      if(n===2){now+=340000;return patch}
      if(n===3){now+=230000;return '再试一版。【试飞1】'}
      if(n===4){
        assert.equal(kind,'code')
        assert.equal(ms,30000)
        now+=ms
        throw Error('模型响应超时')
      }
      assert.equal(n,5)
      assert.equal(ms,90000)
      assert.match(prompt,/直接选一个已试过的版本/)
      now+=50000
      return '保留第一稿。【收工1】'
    }})
  assert.equal(report.pick,1)
  assert.equal(report.spentMs,860000)
})
