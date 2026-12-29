import test from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,readFileSync,readdirSync} from 'node:fs'
import {parseLink} from '../tools/director/link.mjs'
import {requestFor,token,privateIP,validateJob} from '../tools/director/link/protocol.mjs'
import {openHost} from '../tools/director/link/host.mjs'
import {runCoach} from '../tools/director/link/coach.mjs'
import {coachArgs,parseCoach} from '../tools/director/link/opus.mjs'
import {scripted} from '../tools/director/episode-cast.mjs'
import {historical} from '../tools/director/lesson-judge.mjs'
const local='127.0.0.1',meta={round:1,scene:'teach'}
test('模拟不能启用外部服务，配对地址和期号必须有效',()=>{
  assert.equal(parseLink(['simulate','my-1']).live,false)
  assert.equal(parseLink(['host','test','192.168.3.9','--offline']).live,false)
  for(const args of [['simulate','bad','--live'],['host','test','0.0.0.0','--live'],['host','test',local],['simulate','../../a'],['host','test',local,'--live','--reuse=a']])assert.throws(()=>parseLink(args))
  assert.equal(privateIP('100.64.22.33'),true)
  assert.equal(privateIP('192.168.256.1'),false)
  assert.equal(privateIP('1.1.1.1'),false)
})
test('允许正常技术询问，阻止源码、学生作业、其他角色与跨班任务',()=>{
  const s=token(),prompt='豆包问，inRange 是否考虑提前量？'
  const q=requestFor(s,2,prompt,{...meta,trial:{source:historical(),rows:[123],stats:{all:{points:47}}}})
  assert.equal(q.points,47)
  assert.doesNotMatch(JSON.stringify(q),/source|@aerial-pilot|rows/)
  assert.equal(q.id,requestFor(s,2,prompt,{...meta,trial:{stats:{all:{points:47}}}}).id)
  for(const bad of [{lane:'Astra'},{role:'student'},{scene:'code'},{round:4},{cmd:'run'},{prompt:historical()},{prompt:'私下交作业'}])
    assert.throws(()=>validateJob({...q,...bad}))
})
test('Claude Code 参数只能由教练端指定，无法核验的答复拒收，全程不运行外部模型',()=>{
  const args=coachArgs(),value=k=>args[args.indexOf(k)+1]
  assert.equal(value('--tools'),'')
  assert.equal(value('--model'),'opus')
  assert.equal(value('--permission-mode'),'dontAsk')
  assert.ok(args.includes('--strict-mcp-config'))
  assert.ok(!args.includes('--dangerously-skip-permissions'))
  const fixture={type:'result',subtype:'success',is_error:false,result:'说说你的理由',modelUsage:{'claude-opus-fixture':{}}}
  assert.equal(parseCoach(JSON.stringify(fixture)).answer,fixture.result)
  for(const bad of [{is_error:true},{result:''},{modelUsage:{}},{modelUsage:{'claude-sonnet-test':{}}}])assert.throws(()=>parseCoach(JSON.stringify({...fixture,...bad})))
})
test('本机加密配对，拒绝其他设备、错误票据和错误模式，恢复后按任务号去重', {timeout:30000},async()=>{
  const dir=mkdtempSync(join(tmpdir(),'director-test-'))
  const params={dir,host:local,waitMs:3000}
  let h=await openHost(params)
  const store=join(dir,'worker'),invitation=h.invite
  const worker=opts=>runCoach({invitation,store,live:false,...opts})
  let b
  try{
    await assert.rejects(worker({live:true}),/模式/)
    await assert.rejects(worker({invitation:{...invitation,ticket:token()}}),/拒绝/)
    b=worker()
    await h.ready
    await assert.rejects(worker({store:join(dir,'other')}),/拒绝/)
    const a=await h.ask('Opus-1','学生问，警报响了怎么办？',meta)
    assert.equal(a,scripted('Opus','teacher','',meta))
    await h.close(true);await b
    h=await openHost(params)
    b=worker()
    await h.ready
    assert.equal(await h.ask('Opus-1','学生问，警报响了怎么办？',meta),a)
    assert.equal(h.report.answers.length,1)
    const letter=await h.ask('Opus-2','请写信',{round:3,scene:'letter'})
    assert.ok(letter.includes('｜'))
    assert.equal(h.report.answers.length,2)
    for(const file of readdirSync(join(store,invitation.session)))assert.doesNotMatch(readFileSync(join(store,invitation.session,file),'utf8'),/学生问|@aerial-pilot/)
  }finally{await h.close(true);await b}
})
