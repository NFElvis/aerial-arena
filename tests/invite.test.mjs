import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,writeFileSync,existsSync,rmSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {createRequire} from 'node:module'
import {unzipSync} from 'fflate'
import {jetIds} from '../src/fleet.ts'
import {opening,register} from '../src/contest.ts'
import {step,sense} from '../src/core.ts'
import {contestView} from '../src/contestView.ts'
import {decodeAction} from '../src/programAction.ts'
import {decodeSortie,encodeSortie,recordContest,reviewSortie} from '../src/sortie.ts'
import {frozenBuild} from '../tools/frozen-351.mjs'
import {buildBundle,contentHash} from '../tools/invite/bundle.mjs'
import {openEvent} from '../tools/invite/event.mjs'
import {host} from '../tools/invite/server.mjs'
import {sha,practiceDraw} from '../tools/invite/draw.mjs'
import {checkPilot,practicePlan,train} from '../tools/invite/practice.mjs'
import {analyse,publicTape} from '../tools/invite/review.mjs'
import {safeLabel,put,read,privateFile} from '../tools/invite/io.mjs'
import {policy,plan,rank,commitment,matrices} from '../tools/invite/schedule.mjs'
import {runStage} from '../tools/invite/round.mjs'
import {verify,fileName} from '../tools/invite/verify.mjs'
import {request,manage} from './invite/harness.mjs'
import * as lab from '../tools/invite/physics.mjs'

const source=readFileSync(new URL('../tools/invite/kit/template.pilot.js',import.meta.url),'utf8')
const fileWith=(script)=>source.replace('return {thrust:0.35,level:true}',script)
const key='3'.repeat(64)
const setup={blue:'A',red:'B',no:1,draw:practiceDraw('coast',159,4),map:'coast'}
const config={name:'clock',mode:'quick',count:2,kitHash:'test',revision:'test'}
const judge={...await frozenBuild(),runtime:'Node'}
let bundle
function directory(t){
  const dir=mkdtempSync(join(tmpdir(),'aa-invite-'))
  t.after(()=>{if(dirname(dir)===tmpdir())rmSync(dir,{force:true,recursive:true,maxRetries:3})})
  return dir
}

test('正式邀请赛每条航线轮换两端，首轮、正赛、四组对照各用独立开局',()=>{
  const config=policy(),first=plan(config,'first',key),final=plan(config,'final',key),compare=plan(config,'compare',key)
  assert.deepEqual([first.length,final.length,compare.length],[288,1152,1152])
  const seen=new Set()
  for(const [phase,rows]of Object.entries({first,final,compare})){
    const directions={}
    for(let k=0;k<rows.length;k+=2){
      const a=rows[k],b=rows[k+1]
      assert.deepEqual({...a,blue:a.red,red:a.blue,swap:1,no:k+2},b)
      assert.equal(1+(parseInt(a.draw.slice(0,2),16)>>1&3),a.lane)
      if(a.pair==='AB'&&(phase!=='compare'||a.version==='11')){
        assert.ok(!seen.has(a.draw));seen.add(a.draw)
      }else assert.ok(seen.has(a.draw))
      const pair=directions[a.map+'/'+a.pair+'/'+a.lane]??=[0,0]
      pair[parseInt(a.draw.slice(0,2),16)&1]++
    }
    const courses=pair=>rows.filter(g=>g.pair===pair).map(g=>[g.map,g.lane,g.draw,g.swap,g.version])
    for(const pair of ['AC','AD','BC','BD','CD'])assert.deepEqual(courses(pair),courses('AB'))
    if(phase==='final')for(const side of Object.values(directions))assert.deepEqual(side,[2,2])
    if(phase==='compare')for(let i=0;i<rows.length;i+=8)assert.equal(new Set(rows.slice(i,i+8).map(r=>r.draw)).size,1)
  }
  assert.equal(seen.size,144)
  assert.equal(plan(config,'first',key,['A','C','D']).length,144)
  assert.notEqual(commitment(config,'first',key),commitment(config,'final',key))
  assert.notEqual(commitment(config,'first',key),commitment(policy(3),'first',key))
  assert.throws(()=>policy(1));assert.throws(()=>policy(17));assert.throws(()=>policy(4,'shadow'))
  for(const value of ['../cup','..','CON','PRN','X/room','x\\file'])assert.throws(()=>safeLabel(value))
})
test('计分拒绝缺局与重复，平分可并列，同时违规双方各计一负，改版对照按选手而非座位汇总',()=>{
  const rules=policy(2,'quick')
  const rows=plan(rules,'first',key).slice(0,2).map(g=>({...g,points:[0,0],winner:null,life:[100,100],faults:[],verdict:'untouched'}))
  assert.throws(()=>rank(rows.slice(0,1),rules.seats),/换边/)
  assert.throws(()=>rank([...rows,...rows],rules.seats),/重复/)
  assert.throws(()=>rank([rows[0],{...rows[1],draw:'1'.repeat(32)}],rules.seats),/换边/)
  assert.deepEqual(rank(rows,rules.seats).map(p=>[p.rank,p.draws,p.points]),[[1,2,0],[1,2,0]])
  Object.assign(rows[1],{verdict:'doubleFault',faults:[0,1]})
  assert.deepEqual(rank(rows,rules.seats).map(p=>[p.penalties,p.losses,p.draws]),[[1,1,1],[1,1,1]])
  const comparison=plan(rules,'compare',key).map(g=>({...g,points:g.swap?[0,3]:[3,0],winner:g.swap?g.red:g.blue,verdict:'elimination'}))
  const result=matrices(comparison)
  for(const row of Object.values(result.AB))assert.deepEqual([row.games,row.wins,row.points,row.against],[4,4,12,0])
})
test('公开试飞在五机上逐项匹配原始裁判与 60 步每秒输入，预测不修改实况',()=>{
  for(const [i,jet]of jetIds.entries()){
    const map=policy().maps[i],draw=practiceDraw(map,48,3)
    const options={map,seed:48,lane:3,blue:{jet,pack:'PPMMSSBB'},red:{jet,first:'swift'}}
    const s=lab.start(options)
    const control=opening({map,draw,players:[{kit:lab.kit(options.blue)},{kit:lab.kit(options.red)}]})
    const blue={pointer:{right:.35,up:-.12},thrust:.7,boost:true},red={up:.51,right:-.12,flaps:true}
    const original=structuredClone(s)
    const b=lab.branch(s,[{steps:20,blue,red}])
    assert.deepEqual(s,original)
    for(let k=0;k<20;k++){
      assert.deepEqual(lab.observe(s),JSON.parse(JSON.stringify(contestView(sense(control,0)))))
      const pair=[blue,red].map((a,id)=>decodeAction(JSON.stringify(a),sense(control,id),true))
      for(let n=0;n<6;n++)step(control,pair)
      lab.advance(s,[blue,red])
    }
    assert.deepEqual(s,control);assert.deepEqual(b.state,control)
    assert.equal(b.track.at(-1).tick,120)
    assert.equal(b.track.at(-1).planes[0].speed,control.p[0].speed)
  }
})
test('近似推演只读本机可见字段，假想敌机真实位置、场上弹体不改变预测',()=>{
  const seed=lab.start(),a=lab.place(seed,0,{x:0,y:1300,z:2200,yaw:0,speed:176})
  const one=lab.observe(lab.place(a,1,{x:10,y:1300,z:2100}))
  const two=lab.observe(lab.place(a,1,{x:10,y:1300,z:30000}))
  assert.ok(one.visible&&!two.visible);assert.equal(two.other.x,null)
  const plan=[{steps:12,action:{thrust:1,up:.35,fire:true,missile:true}}]
  const p=lab.predict(one,plan)
  assert.deepEqual(p,lab.predict(two,plan));assert.ok(p.approximate)
  assert.deepEqual(p,lab.predict({self:one.self,loadout:one.loadout},plan))
  assert.throws(()=>lab.advance(a,[{cheat:true},{}]),/未知/)
  assert.throws(()=>lab.branch(a,[{steps:1801}]))
  assert.throws(()=>lab.start({map:'bad'}))
})
test('实战自检定位首次显形、受损和加时异常，练习必须整组且不可超支',async()=>{
  for(const [cond,expected]of [['view.visible','contact'],['view.self.life===24','damaged'],['view.round.phase==="extra"','extra']]){
    const r=await checkPilot(fileWith('if('+cond+')throw Error("blocked");return {}'))
    assert.deepEqual([r.step,r.scenario,r.valid],['probe',expected,false])
  }
  assert.equal((await checkPilot('broken')).valid,false)
  assert.equal((await checkPilot(' '.repeat(32769))).valid,false)
  assert.equal(practicePlan({map:'all',pairs:2}).length,24)
  assert.throws(()=>practicePlan({map:'all',pairs:3}))
  assert.throws(()=>practicePlan({lane:0}))
  assert.throws(()=>practicePlan({seed:1.4}))
})
test('单方和双方异常录像保留判罚，屏蔽真实身份、源码散列与错误原文',async()=>{
  const good=await register(source),bad=await register(fileWith('throw Error("my_private_string")'))
  for(const [left,verdict]of [[good,'forfeit'],[bad,'doubleFault']]){
    const record=await recordContest([left,bad],setup.map,setup.draw,judge)
    const text=await publicTape(record,setup,'exercise',judge)
    for(const secret of ['my_private_string','pilot.local','新飞行员','参赛席',good.card.sha256,bad.card.sha256])
      assert.equal(text.includes(secret),false)
    const tape=await decodeSortie(text,judge)
    assert.equal(reviewSortie(tape,judge,false).corrections,0)
    const a=analyse(tape,setup)
    assert.equal(a.summary.verdict,verdict)
    assert.equal(a.summary.tick,0)
    assert.equal(a.events.filter(e=>e[3]==='fault').length,left===good?1:2)
  }
  const r=await train({args:{file:source,vs:'v1-B',tapes:true},rival:fileWith('throw Error("my_private_string")'),judge})
  assert.ok(r.valid);assert.equal(r.stats.wins,2)
  assert.ok(!JSON.stringify(r).includes('my_private_string'))
})
test('只认可主办机截止前收到的最新有效文件，到点后的核验与重启不漏卷',async t=>{
  let now=12000,failNext=false
  const dir=directory(t),options={...config,now:()=>now,run:async job=>{
    if(failNext){failNext=false;throw Error('进程中断')}
    try{return {valid:true,card:(await register(job.file)).card}}catch{return {valid:false}}
  }}
  const m=await openEvent(dir,options)
  assert.throws(()=>m.begin('A'))
  m.startPhase()
  const a=m.begin('A')
  assert.equal(a.deadline,now+90*60000)
  now+=40;assert.equal(m.begin('A').deadline,a.deadline)
  assert.equal(m.status('B').began,null)
  assert.ok((await m.action('A','submit',{file:source})).valid)
  assert.ok(!(await m.action('A','submit',{file:'bad'})).valid)
  assert.equal(m.status('A').receipt.hash,sha(source))
  await assert.rejects(m.action('A','practice',{file:source,vs:'v1-B'}),/改版/)
  await assert.rejects(m.action('A','seal',{hash:'1'.repeat(64)}),/指纹/)
  now=a.deadline
  await assert.rejects(m.action('A','submit',{file:source}),/封卷/)
  assert.equal(m.status('A').closed,now)
  assert.equal(m.copy('A','first'),source)
  assert.throws(()=>m.ready('first'),/仍有/)
  const b=m.begin('B')
  now=b.deadline-1;failNext=true
  const pending=m.action('B','submit',{file:source})
  now=b.deadline+1000
  await assert.rejects(pending,/进程中断/)
  assert.equal(m.status('B').closed,null)
  const resumed=await openEvent(dir,options)
  assert.equal(resumed.status('B').receipt.received,b.deadline-1)
  assert.equal(resumed.status('B').closed,b.deadline)
  assert.deepEqual(resumed.ready('first'),['A','B'])
  await assert.rejects(openEvent(dir,{...options,revision:'changed'}),/不一致/)
  writeFileSync(resumed.frozenPath('A',sha(source)),source+' ')
  await assert.rejects(openEvent(dir,options),/回执/)
})
test('已预留练习不重复扣减，首版缺席不入围，终版未交沿用首版',async t=>{
  let now=100,confirm
  const dir=directory(t)
  const m=await openEvent(dir,{...config,count:3,now:()=>now,run:async job=>job.kind==='practice'?
    new Promise(ok=>{confirm=ok}):{valid:true,card:(await register(job.file)).card}})
  m.startPhase();m.begin('A');m.begin('B');m.lock('C','first','absent')
  const both=m.action('A','practice',{file:source,pairs:2})
  assert.equal(m.status('A').remaining,896)
  await assert.rejects(m.action('A','practice',{file:source}),/已有任务/)
  confirm({valid:true,rows:[1,2,3,4]});await both
  assert.equal(m.status('A').used,4)
  assert.equal(m.status('A').remaining,896)
  for(const id of ['A','B']){
    await m.action(id,'submit',{file:source})
    await m.action(id,'seal',{hash:sha(source)})
  }
  assert.deepEqual(m.ready('first'),['A','B'])
  m.state.reports.first={packetHash:key};m.state.stage='intermission';m.startPhase()
  assert.throws(()=>m.begin('C'))
  assert.deepEqual(m.begin('A').opponents,['B'])
  assert.equal(m.status('A').remaining,450)
  now+=45*60000
  m.tick();m.lock('B','final','absent')
  assert.equal(m.status('B').receipt.carry,true);assert.equal(m.status('A').receipt.carry,true)
  assert.equal(m.copy('A','final'),source)
  assert.deepEqual(m.ready('final'),['A','B'])
})
test('独立选手包可离线推演，保留 75 条五机实测且打包不含陪练或主办材料',async t=>{
  bundle=await buildBundle()
  const b=bundle,dir=directory(t)
  const files=unzipSync(b.raw)
  for(const [name,data] of Object.entries(files))put(join(dir,name),data)
  const manifest=read(join(dir,'manifest.json'))
  assert.equal(manifest.kitHash,b.kitHash)
  assert.equal(manifest.fingerprint,judge.fingerprint)
  for(const [k,digest] of Object.entries(manifest.files))assert.equal(sha(files[k]),digest)
  delete files['manifest.json']
  assert.equal(contentHash({...files,...b.boots}),b.kitHash)
  assert.equal(read(join(dir,'data','trials.json')).bench.length,75)
  assert.ok(Object.keys(files).every(k=>!/(seat|private|challenge|\.pilot\.js)/i.test(k)||k==='examples/template.pilot.js'))
  assert.ok(b.used.every(k=>!/(combatPilot|fleetPilot|pilotProfile|builtin-pilot|quickjs)/i.test(k)))
  const offline=createRequire(import.meta.url)(join(dir,'physics.cjs'))
  const s=lab.start(),f=offline.start(),cmd=[{pointer:{right:.2,up:-.1}},{thrust:.65}]
  for(let i=0;i<15;i++){offline.advance(f,cmd);lab.advance(s,cmd)}
  assert.deepEqual(offline.observe(f),lab.observe(s))
  const early=await register(fileWith("if(view.time>2.5)throw Error('end');return {up:.65}"))
  const d=await recordContest([early,early],setup.map,setup.draw,judge)
  const raw=await encodeSortie(d)
  for(const i of [0,12,23])assert.deepEqual(offline.observe(offline.restore(raw,i)),lab.observe(lab.restore(raw,i)))
  assert.throws(()=>offline.restore(raw,100))
  assert.throws(()=>offline.restore(raw.replace('"coast"','"pillars"'),1))
})
test('从已核准的回放保留双方输入能复现原局，只改一席不带入后续录像状态',async()=>{
  const a=await register(fileWith('return {pointer:{right:.5,up:-.32},thrust:.8}'))
  const b=await register(fileWith('return {right:-.3,up:.5,thrust:.9}'))
  const d=await recordContest([a,b],setup.map,setup.draw,judge)
  assert.ok(d.decision.score.tick>180)
  const raw=await encodeSortie(d),before=lab.restore(raw,12)
  const same=lab.retest(raw,12,[{steps:18}])
  const modified=lab.retest(raw,12,[{steps:18,blue:{}}])
  assert.deepEqual(lab.observe(same.state),lab.observe(lab.restore(raw,30)))
  assert.notEqual(modified.state.p[0].x,same.state.p[0].x)
  assert.deepEqual(lab.restore(raw,12),before)
  const atEnd=lab.retest(raw,Math.max(0,Math.floor(d.decision.score.tick/6)-50),[{steps:1800}])
  assert.equal(atEnd.state.tick,d.decision.score.tick);assert.ok(atEnd.atTapeEnd)
  assert.equal(atEnd.state.winner,d.decision.score.winner)
  assert.deepEqual(atEnd.state.p.map(p=>p.life),d.decision.score.life)
  assert.throws(()=>lab.retest(raw,0,[{steps:2,unknown:true}]))
})
test('邀请赛涂装绑定同一届下的席位，不合并同名的普通程序',async()=>{
  const {screening,filmOwner}=await import('../src/inviteFilm.ts')
  const id='id:s1.12345678abcdefff.A'
  assert.equal(filmOwner(id),id)
  assert.equal(filmOwner(id+'1'),id);assert.equal(filmOwner(id+'2'),id)
  assert.equal(filmOwner('id:local.A1'),'id:local.A1')
  assert.equal(filmOwner('id:s1.12345678abccaaaa.B2'),'id:s1.12345678abccaaaa.B')
  assert.equal(screening(undefined),undefined)
  assert.equal(screening({round:'first',number:'../3'}),undefined)
  assert.deepEqual(screening({round:'final',number:'87',reader:'1',demo:'1',frame:'946'}),
    {heading:'排练 · 正赛 #87',round:'final',number:'87',visitor:true,frame:946})
  assert.equal(screening({round:'compare',number:'4',frame:'20000'}).frame,0)
})
test('战报曲线按同一步的最终机况计算差距，区分碰撞、部件与截断伤害',async t=>{
  const {timeline}=await import('../tools/invite/timeline.mjs')
  const {csv}=await import('../tools/invite/summary.mjs')
  const {eventColumns}=await import('../tools/invite/review.mjs')
  const dir=directory(t),phase='first',id=33
  const file=join(dir,'reports',phase,'events.csv')
  const lines=[[1,0,0,'end'],[id,6,.1,'hit','B','A','swift','hull',24,76,98,490,800,810],
    [id,6,.1,'hit','A','B','classic','port',2,76,98,490,800,810],
    [id,102,1.7,'collision','','B','','',25,76,73,5,730,736],
    [id,400,6.667,'kill','A','B','joint','hull',73,76,0,375,860,759],
    [id,400,6.667,'end','','','','',0,76,0,375,860,759],[34,2,0,'end']]
  put(file,csv(eventColumns,lines))
  const empty={shots:{},hits:{},damage:{}}
  const g={...setup,no:id,life:[76,0],comeback:22,winner:'A',tick:400,stats:[empty,empty]}
  const kits={A:lab.kit(),B:lab.kit()}
  const r=await timeline(dir,phase,g,kits)
  assert.equal(r.turn.tick,6);assert.equal(r.hits.length,4);assert.equal(r.largest.tick,400)
  assert.equal(r.hits[1].weapon,'猎隼')
  assert.ok(r.seats.every(s=>s.pack.includes('青隼')))
  await assert.rejects(timeline(dir,phase,{...g,comeback:24},kits),/机况/)
})
test('公开观众席等待正赛收官，仅提供只读报告，拒绝管理及选手指令',async t=>{
  const {watch}=await import('../tools/invite/watch.mjs')
  const dir=directory(t),p=privateFile(dir,'event.json')
  const state={judge,config:policy(2),stage:'intermission',name:'screen-test',reports:{first:{games:2,packetHash:sha('mock')}}}
  put(p,JSON.stringify(state))
  await assert.rejects(watch({dir}),/结束/)
  state.stage='complete';put(p,JSON.stringify(state))
  put(join(dir,'reports','first.zip'),'mock')
  const ui=await watch({dir})
  try{
    const {origin}=ui
    assert.ok((await (await fetch(origin+'/')).text()).includes('<main data-reader>'))
    for(const path of ['/manage','/play','/private/event.json','/first/film/3','/final/index','/first/timeline','/compare/zip'])
      assert.equal((await fetch(origin+path)).status,404)
    assert.equal((await fetch(origin+'/manage',{method:'POST'})).status,403)
    const schedule=await (await fetch(origin+'/schedule')).json()
    assert.deepEqual(schedule,{name:'screen-test',mode:'official',reports:{first:{games:2}}})
    assert.equal((await fetch(origin+'/schedule',{headers:{Origin:'https://example.org'}})).status,403)
  }finally{await ui.close()}
})
test('主办与选手凭据隔离，复赛沿用封存对局，离线复核拒绝更改后的战报与录像',async t=>{
  const dir=directory(t)
  bundle??=await buildBundle()
  const service=await host({dir,count:2,mode:'quick',jobs:2,bundle})
  try{
    const {origin,meet}=service
    assert.equal((await request(service,'status',{},'A',true)).status,400)
    assert.equal((await request(service,'status',{},'B',false,'A')).status,400)
    const status=await (await request(service,'env',{},'A')).json()
    assert.ok(status.ok);assert.ok(status.status.connected>0)
    const output=JSON.stringify(status)
    for(const hidden of [meet.state.admin,meet.state.players.B.token,meet.state.keys.final])assert.ok(!output.includes(hidden))
    assert.equal((await request(service,'begin',{},'A')).status,400)
    await manage(service,'release')
    const bad=fileWith("if(view.time>.2)throw Error('private_testing_text');return {}")
    // Put a deliberate fault in a test fixture to cover the zero-damage
    // adjudication and the interrupted-stage resume path.
    for(const id of ['A','B']){
      const bytes=await request(service,'begin',{},id)
      assert.equal(sha(Buffer.from(await bytes.arrayBuffer())),bundle.hash)
      const hash=sha(bad)
      put(meet.frozenPath(id,hash),bad)
      meet.state.players[id].first.receipt={hash}
      meet.lock(id,'first','pilot')
    }
    await assert.rejects(runStage(meet,'first',bundle,{jobs:1,progress:()=>{throw Error('test outage')}}),/test outage/)
    assert.equal(meet.state.reports.first,undefined)
    const log=privateFile(dir,'first','results','1.json')
    assert.ok(existsSync(log))
    const firstHash=read(log).digest
    await runStage(meet,'first',bundle,{jobs:1})
    assert.equal(read(log).digest,firstHash)
    const {url}=await manage(service,'ticket',{phase:'first',kind:'index'})
    const index=await (await fetch(origin+url)).json()
    assert.equal((await fetch(origin+url)).status,400)
    assert.equal(index.scores.board[0].losses,4)
    const chart=await manage(service,'ticket',{phase:'first',kind:'timeline',no:1})
    const data=await (await fetch(origin+chart.url)).json()
    assert.equal(data.no,1);assert.equal(data.hits.length,0)
    assert.equal((await fetch(origin+chart.url)).status,400)
    const base=join(dir,'reports','first'),expected=meet.state.commitments.first
    assert.equal((await verify(base,expected)).verified,4)
    await assert.rejects(verify(base,'f'.repeat(64)))
    const csv=join(base,'overview.csv'),backup=readFileSync(csv)
    writeFileSync(csv,'tampered')
    await assert.rejects(verify(base,expected),/逐局表/)
    writeFileSync(csv,backup)
    const tape=join(base,fileName(1))
    assert.ok(!readFileSync(tape,'utf8').includes('private_testing_text'))
    writeFileSync(tape,'{}')
    await assert.rejects(verify(base,expected))
  }finally{await service.close()}
})
