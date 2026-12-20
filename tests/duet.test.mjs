import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,readFileSync,existsSync,writeFileSync,linkSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {Station} from '../tools/duet/station.mjs'
import {pair,secret,wrap,pathFor,unwrap} from '../tools/duet/seal.mjs'
import {policy,plan,limits,windowFor} from '../tools/duet/timed-policy.mjs'
import {policy as legacy} from '../tools/duet/policy.mjs'
import {decodeEntry as oldDecode,acquireHost} from '../tools/duet/organizer.mjs'
import {decodeEntry} from '../tools/duet/timed-host.mjs'
import {inRoot} from '../tools/duet/files.mjs'
import {persist} from '../tools/duet/persist.mjs'
import {measured} from '../tools/duet/scores.mjs'
import {openSettings} from '../tools/duet/opencode.mjs'
import {sha} from '../tools/invite/draw.mjs'
import {prompts,promptSheet,readyCheck,recall} from '../tools/duet/prompts.mjs'
import {hostGuide,seatGuide} from '../tools/duet/guide.mjs'
import {decodeEntry as cupEntry} from '../tools/duet/cup-host.mjs'
import {policy as cup,plan as cupPlan,phases,totals,limits as cupLimits,issuedLimits} from '../tools/duet/cup-policy.mjs'
test('多人文件赛 · 8、9、10、16 席配对及个人中场数量',()=>{
for(const count of [8,9,10,16]){
 const cfg=cup(count),t=totals(count)
 for(const phase of phases){
  const g=cupPlan(cfg,phase,'11'.repeat(32))
  assert.equal(g.length,t[phase])
  assert.equal(new Set(g.map(x=>x.pair)).size,t.pairs)
  if(phase==='first')for(const id of cfg.seats)assert.equal(g.filter(x=>x.pair.includes(id)).length,t.personal)
 }
 assert(hostGuide({name:'test',seats:cfg.seats}).includes('AA-Seat-'+cfg.seats.at(-1)))
}
})

function fixture(t,format=policy()){
  const dir=mkdtempSync(join(tmpdir(),'aa-duet-test-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  for(const folder of ['Judge','Return','Inbox','Work'])mkdirSync(join(dir,folder))
  const kit=Buffer.from('sealed materials'),author=pair(),keys=pair(),access=secret(),session='rehearsal',id='A'
  writeFileSync(join(dir,'Judge/materials.bin'),kit)
  const config={mode:format.mode,limits:format.limits,session,id,keys,access,organizer:author.pub,judge:{fingerprint:'mock'},commitments:{first:'mock'},kitHash:'trial',materials:sha(kit)}
  const host={session,config:format,kitHash:config.kitHash,judge:config.judge,commitments:config.commitments,
    seats:{A:{pub:keys.pub,access}},locked:{first:{}},reports:{first:{}}}
  const time={ms:1797687000000}
  let work=async (op,body)=>op==='practice'?{valid:true,rows:Array(2*body.args.pairs).fill({})}:
    {valid:body.file!=='bad',card:{sha256:sha(body.file),kit:{jet:'falcon'}}}
  let s
  const reopen=()=>s=new Station({dir,config,run:(op,a)=>work(op,a),now:()=>time.ms})
  reopen()
  const send=(op,args)=>s.process({op,args,id,session})
  const read=p=>readFileSync(join(dir,'Return','A-'+p+'.aaresult'))
  const open=p=>(format.mode===cup().mode?cupEntry:decodeEntry)(host,read(p),'A',p)
  const mid=(tag='A',hash=s.state.first.receipt.hash)=>{
    const packet=Buffer.from('replays'),packetHash=sha(packet)
    host.locked.first.A={hash:s.state.first.receipt.hash}
    host.reports.first.packetHash=packetHash
    host.mid={A:packetHash}
    const value={packet:packet.toString('base64'),packetHash,source:'other',ownHash:hash,rival:'B'}
    const sealed=wrap(value,pathFor(session,tag,'mid'),access,author.priv)
    writeFileSync(join(dir,'Inbox/A-mid.aamid'),sealed)
  }
  const ready=()=>{time.ms=windowFor(s.phase,s.current.start,format.limits).opensAt}
  return {dir,get s(){return s},send,time,read,open,mid,reopen,host,config,ready,setWorker:f=>work=f}
}
test('离线双席 · Windows 短时拒绝替换时重用已落盘的临时文件，原回执始终可读',t=>{
 const {dir}=fixture(t),file=join(dir,'Judge','station.dat')
 const next=file+'.'+'a'.repeat(28)+'.part'
 const problem=Object.assign(Error('busy'),{code:'EPERM',path:next,dest:file,syscall:'rename'})
 writeFileSync(file,'valid')
 let calls=0,wait=0
 const write=(p,b)=>{assert.equal(p,file);writeFileSync(next,b,{flag:'wx'});throw problem}
 const replace=(src,dest)=>{
   assert.equal(src,next);assert.equal(dest,file)
   assert.equal(readFileSync(dest,'utf8'),'valid')
   if(++calls<3)throw problem
   assert.equal(readFileSync(src,'utf8'),'new')
   writeFileSync(dest,'new')
 }
 persist(file,'new',write,replace,n=>{wait+=n})
 assert.equal(readFileSync(file,'utf8'),'new')
 assert.equal(calls,3);assert.equal(wait,56)
})
test('离线双席 · 不能落盘时不破坏旧版，不重试不相关的路径或文件错误',t=>{
 const {dir}=fixture(t),file=join(dir,'Judge','station.dat')
 const next=file+'.'+'7'.repeat(28)+'.part'
 writeFileSync(file,'valid');writeFileSync(next,'new')
 const problem=Object.assign(Error('busy'),{code:'EACCES',path:next,dest:file,syscall:'rename'})
 const fail=()=>{throw problem}
 const ms=[]
 assert.throws(()=>persist(file,'new',fail,fail,n=>ms.push(n)),/busy/)
 assert(ms.length>0&&!existsSync(next));assert.equal(readFileSync(file,'utf8'),'valid')
 for(const fields of [{code:'EIO'},{syscall:'open'},{path:file},{dest:next}]){
   const wrong=()=>{throw Object.assign(Error('do not retry'),{...problem,...fields})}
   assert.throws(()=>persist(file,'new',wrong,()=>assert.fail(),()=>assert.fail()),/do not retry/)
   assert.equal(readFileSync(file,'utf8'),'valid')
 }
})
test('离线双席 · 重复双击不会开两份比赛，关闭后可以再启动',t=>{
 const {dir}=fixture(t)
 mkdirSync(join(dir,'private'))
 const release=acquireHost(dir)
 try{assert.throws(()=>acquireHost(dir),/正在执行/)}finally{release()}
 acquireHost(dir)()
 assert(!existsSync(join(dir,'private','host.lock')))
})
test('离线双席 · 两次手工开放不计时，领包才开钟，重复领包和重启不续时',async t=>{
  const f=fixture(t),{send,time}=f
  assert.equal((await send('env')).status.began,null)
  await assert.rejects(send('begin'),/未开放/)
  f.s.enable('first');time.ms+=90_000
  assert.equal((await send('status')).status.seconds,null)
  await send('begin')
  const start=time.ms
  assert.equal(f.s.status().seconds,3600)
  time.ms+=5000
  await send('begin')
  f.reopen();await f.s.resume()
  assert.equal(f.s.status().seconds,3595)
  assert.equal(f.s.status().remaining,null)
  await send('submit',{file:'alpha'})
  await send('submit',{file:'bad'})
  assert.equal(f.s.status().receipt.hash,sha('alpha'))
  time.ms=start+3600000
  await assert.rejects(send('submit',{file:'late'}),/已.*封卷/)
  const a=f.open('first')
  assert.equal(a.file,'alpha');assert.equal(a.closed,a.deadline)
  assert.throws(()=>f.s.enable('first'))
  f.mid('B');assert.throws(()=>f.s.enable('final'),/无法核对/)
  f.mid('A','wrong');assert.throws(()=>f.s.enable('final'),/另一份/)
  f.mid();f.s.enable('final')
  time.ms+=3600000
  assert.equal(f.s.status().began,null)
  await send('begin')
  assert.equal(f.s.status().seconds,1800)
  assert.equal(f.s.status().remaining,null)
  time.ms+=1800000
  f.reopen();await f.s.resume()
  assert.equal(f.open('final').file,'alpha')
  assert.equal(f.open('final').receipt.carry,true)
})
test('离线双席 · 截止前最后 1 毫秒登记可在截止后完成；出错中断保留待验版本',async t=>{
  const f=fixture(t)
  f.s.enable('first');await f.send('begin')
  f.time.ms+=3599999
  f.setWorker(async()=>{throw Error('interrupted')})
  await assert.rejects(f.send('submit',{file:'snapshot'}),/interrupted/)
  f.time.ms+=5000
  assert.equal(f.s.status().checking,true)
  assert.equal(f.s.status().closed,null)
  f.setWorker(async(op,{file})=>({valid:true,card:{sha256:sha(file),kit:{}}}))
  f.reopen();await f.s.resume()
  const v=f.open('first')
  assert.equal(v.receipt.received,v.deadline-1);assert(v.receipt.verified>v.deadline)
  assert.equal(v.file,'snapshot');assert.equal(v.reason,'deadline')
})
test('离线双席 · 未交首版不生成空白成绩，迟交无效',async t=>{
  const f=fixture(t)
  f.s.enable('first');await f.send('begin')
  f.time.ms+=3600000;f.s.tick()
  assert(!existsSync(f.s.sealPath()))
  assert.throws(()=>f.s.enable('final'))
  await assert.rejects(f.send('seal',{hash:'x'}))
})
test('离线双席 · 不能读别席，回执限定届次、席位、阶段及原文件，第二轮可替换首版',async t=>{
  const f=fixture(t)
  await assert.rejects(f.s.process({op:'env',id:'B',session:'rehearsal'}))
  f.s.enable('first');await f.send('begin')
  await f.send('submit',{file:'alpha'})
  await f.send('submit',{file:'beta'})
  f.ready()
  await assert.rejects(f.send('seal',{hash:sha('alpha')}),/指纹/)
  await f.send('seal',{hash:sha('beta')})
  const bytes=f.read('first')
  assert.equal(f.open('first').receipt.version,2)
  assert(!bytes.includes('beta'))
  for(const route of ['rehearsal/A/final','rehearsal/B/first','other/A/first']){
    assert.throws(()=>unwrap(bytes,route,f.config.access,f.config.keys.pub))
  }
  bytes[86]^=2
  assert.throws(()=>decodeEntry(f.host,bytes,'A','first'))
  f.mid();f.s.enable('final');await f.send('begin')
  await f.send('submit',{file:'gamma'})
  f.ready()
  await f.send('seal',{hash:sha('gamma')})
  assert.equal(f.open('final').file,'gamma')
  assert.equal(f.open('first').file,'beta')
})
test('通用试赛 · 跨过旧额度继续训练，只在每批控制内存，开放中场后才能练对手',async t=>{
  const f=fixture(t)
  const practice=(pairs,vs='dodge')=>f.send('practice',{file:'test',pairs,vs})
  assert.equal((await f.send('open',{phase:'first'})).status.seconds,null)
  await f.send('begin',{phase:'first'})
  await assert.rejects(practice(1,'v1-B'))
  for(const id of ['track','weave','cross','extend','constructor','__proto__'])await assert.rejects(practice(1,id))
  assert.equal(f.s.status().used,0)
  await assert.rejects(practice(13)) // Internal packet only. Clients split this transparently.
  await practice(1)
  assert.equal(f.s.status().used,2)
  f.s.current.used=898
  await practice(12)
  await practice(1)
  assert.equal(f.s.status().remaining,null)
  f.ready()
  const first=(await f.send('finish',{file:'test'})).status
  assert.equal(first.used,924)
  assert.equal(f.open('first').used,924)
  assert.throws(()=>oldDecode({...f.host,config:legacy(2,'duet')},f.read('first'),'A','first'),/时限/)
  assert.throws(()=>policy(2,'open-duet'),/随附/)
  f.mid()
  await f.send('open',{phase:'final'})
  await f.send('begin',{phase:'final'})
  f.s.current.used=448
  await practice(3,'v1-B')
  assert.equal(f.s.status().used,454)
  assert.equal(f.s.status().remaining,null)
  f.ready()
  await f.send('finish',{file:'test2'})
  assert.equal(f.open('final').used,454)
  await assert.rejects(practice(1))
})
test('驾驶自测只能在计时中运行，不读取中场对手，不动回执、额度和时限',async t=>{
  const f=fixture(t)
  const command=()=>f.send('selftest',{file:'candidate',trace:true,other:'ignored',vs:'v1-B',rival:'ignored',seed:90,finish:true})
  await assert.rejects(command(),/尚未开始/)
  assert.equal(f.s.status().began,null)
  await startRound(f,'first')
  await f.send('submit',{file:'original'})
  const trial=async()=>{
    const before=f.s.status()
    const saved=readFileSync(f.s.saving)
    let attempted=0
    f.setWorker(async(op,body)=>{
      attempted++
      assert.equal(op,'selftest')
      assert.deepEqual(body,{file:'candidate',trace:true})
      return {valid:true,flights:[]}
    })
    assert.equal((await command()).data.valid,true)
    assert.equal(attempted,1)
    assert.deepEqual(f.s.status(),before)
    assert.deepEqual(readFileSync(f.s.saving),saved)
    f.setWorker(async()=>{throw Error('临时计算故障')})
    await assert.rejects(command(),/临时计算故障/)
    assert.equal(f.s.busy,false)
    assert.deepEqual(f.s.status(),before)
  }
  await trial()
  f.ready()
  await f.send('seal',{hash:sha('original')})
  await assert.rejects(command(),/封卷/)
  f.mid()
  await f.send('open',{phase:'final'})
  await f.send('begin',{phase:'final'})
  await trial()
  f.time.ms=f.s.status().deadline
  await assert.rejects(command(),/封卷/)
  assert.equal(f.open('final').file,'original')
})
test('通用试赛 · 未改模板不给分，保存和主动交卷采用相同校验，无效更新保留合格稿',async t=>{
  const f=fixture(t),p=join(f.dir,'Work/entrant.pilot.js')
  f.config.template=sha('starter')
  await f.send('open',{phase:'first'});await f.send('begin')
  await assert.rejects(f.send('finish',{file:'starter'}),/占位/)
  function write(text){writeFileSync(p,text);f.s.capture()}
  write('starter');f.time.ms+=2000;await f.s.settle()
  assert(!f.s.status().receipt)
  write('alpha')
  assert(f.s.status().checking)
  f.time.ms+=1900;await f.s.settle()
  assert.equal(f.s.status().receipt.auto,true)
  assert.equal(f.s.status().receipt.version,1)
  await f.send('submit',{file:'alpha'})
  assert.equal(f.s.status().receipt.version,1)
  write('bad');f.time.ms+=2800;await f.s.settle()
  assert(f.s.status().rejected)
  assert.equal(f.s.status().receipt.hash,sha('alpha'))
  assert.equal((await f.send('finish',{file:'bad'})).data.valid,false)
  assert(!f.s.status().closed)
  f.ready()
  const s=(await f.send('finish',{file:'beta'})).status
  assert.equal(s.reason,'pilot')
  assert.equal(s.receipt.version,2)
  assert.equal(f.open('first').file,'beta')
  await assert.rejects(f.send('finish',{file:'gamma'}))
})
test('通用试赛 · 改版在开钟前恢复已交首版并保留未交草稿，重领不丢新改动',async t=>{
  const f=fixture(t),name=join(f.dir,'Work/entrant.pilot.js')
  await f.send('open',{phase:'first'});await f.send('begin')
  f.ready()
  await f.send('finish',{file:'first-approved'})
  const unpublished='draft'.repeat(40000)
  writeFileSync(name,unpublished)
  f.mid();await f.send('open',{phase:'final'})
  assert.equal(f.s.status().began,null)
  const packet=await f.send('begin',{phase:'final'})
  assert.equal(packet.prior,'first-approved')
  assert.equal(readFileSync(name,'utf8'),packet.prior)
  assert.equal(readFileSync(join(f.dir,'Work/history/unsubmitted-'+sha(unpublished)+'.pilot.js'),'utf8'),unpublished)
  f.s.capture();assert(!f.s.status().checking)
  writeFileSync(name,'second-draft')
  f.time.ms+=1000;await f.send('begin',{phase:'final'})
  assert.equal(f.s.status().seconds,1799)
  assert.equal(readFileSync(name,'utf8'),'second-draft')
})
test('通用试赛 · 裁判重启后只收截止前读到的草稿，截止后保存不计入',async t=>{
  const f=fixture(t),name=join(f.dir,'Work/entrant.pilot.js')
  await f.send('open',{phase:'first'});await f.send('begin')
  await f.send('submit',{file:'prev'})
  const deadline=f.s.current.deadline
  f.time.ms=deadline-1
  writeFileSync(name,'in-time');f.s.capture()
  f.time.ms=deadline
  writeFileSync(name,'late');f.s.capture()
  f.reopen();await f.s.resume()
  const v=f.open('first')
  assert.equal(v.file,'in-time');assert.equal(v.closed,deadline)
  assert.equal(v.receipt.received,deadline-1)
  assert.equal(v.receipt.auto,true)
})
test('通用试赛 · 练习占用裁判时仍记录截止前的有效改稿，完成后才能自动封卷',async t=>{
  const f=fixture(t),name=join(f.dir,'Work/entrant.pilot.js')
  await f.send('open',{phase:'first'});await f.send('begin')
  const end=f.s.current.deadline
  f.setWorker(async(op,{file})=>{
    if(op!=='practice')return {valid:true,card:{sha256:sha(file),kit:{}}}
    f.time.ms=end-400
    writeFileSync(name,'flying');f.s.capture()
    f.time.ms=end+300;await f.s.settle()
    return {valid:true,rows:[{},{}]}
  })
  await f.send('practice',{file:'prev',pairs:1})
  await f.s.settle()
  assert.equal(f.open('first').file,'flying')
  assert.equal(f.open('first').used,2)
})
async function startRound(f,phase){
  await f.send('open',{phase:'first'})
  await f.send('begin')
  if(phase==='final'){
    f.ready();await f.send('finish',{file:'my-first'});f.mid()
    f.time.ms+=721498
    await f.send('open',{phase});await f.send('begin',{phase})
  }
}
for(const [phase,after,length] of [['first',50,60],['final',27,30]]){
  test(phase+' · 早 1 毫秒只存合格稿，阻止 seal 和直接锁定，准点可交',async t=>{
    const f=fixture(t)
    assert.equal(f.s.status().canFinish,false)
    assert.equal(f.s.status().finishInSeconds,null)
    await startRound(f,phase)
    const start=f.time.ms,opens=start+after*60000
    const initial=f.s.status()
    assert.equal(initial.finishOpensAt,opens)
    assert.equal(initial.finishInSeconds,after*60)
    assert.equal(initial.deadline,start+length*60000)
    assert.equal(initial.canFinish,false)
    f.time.ms=opens-1
    const {data,status:s}=await f.send('finish',{file:'candidate'})
    assert(data.valid&&data.earlyFinish)
    assert.equal(s.closed,null);assert.equal(s.finishInSeconds,1)
    assert.equal(s.seconds,(length-after)*60+1)
    assert.equal(s.receipt.hash,sha('candidate'))
    await assert.rejects(f.send('seal',{hash:s.receipt.hash}),/未封卷/)
    assert.throws(()=>f.s.lock('pilot',opens-1),/尚未进入/)
    assert.throws(()=>f.s.lock('deadline'),/尚未截止/)
    assert(!existsSync(f.s.sealPath()))
    f.reopen();await f.s.resume()
    f.time.ms=opens
    await f.send('begin',{phase})
    const opened=f.s.status()
    assert(opened.canFinish);assert.equal(opened.seconds,(length-after)*60)
    assert.equal(opened.finishInSeconds,0)
    assert.equal(opened.began,start)
    assert(!existsSync(f.s.sealPath()))
    await f.send('seal',{hash:opened.receipt.hash})
    const entry=f.open(phase)
    assert.equal(entry.receipt.received,opens-1)
    assert.equal(entry.requestedAt,opens);assert.equal(entry.closed,opens)
    assert(!f.s.status().canFinish);assert.equal(entry.reason,'pilot')
    for(const change of [{requestedAt:opens-1},{closed:opens-1},{requestedAt:opens+1},
      {requestedAt:null},{closed:s.deadline},{mode:'open-duet'},{reason:'deadline'}]){
      const sealed=f.s.encode(phase,{...entry,...change})
      assert.throws(()=>decodeEntry(f.host,sealed,'A',phase))
    }
  })
  test(phase+' · 核验跨过开放时刻和重启不会让旧请求变成封卷',async t=>{
    const f=fixture(t)
    await startRound(f,phase)
    const opens=f.s.status().finishOpensAt
    f.time.ms=opens-1
    f.setWorker(async()=>{throw Error('interrupted')})
    await assert.rejects(f.send('finish',{file:'early'}),/interrupted/)
    f.time.ms=opens+2000
    f.setWorker(async(op,{file})=>({valid:file!=='bad',card:{sha256:sha(file),kit:{}}}))
    f.reopen();await f.s.resume()
    assert.equal(f.s.status().receipt.hash,sha('early'))
    assert.equal(f.s.status().closed,null)
    assert(!existsSync(f.s.sealPath()))
    assert.equal((await f.send('finish',{file:'bad'})).data.valid,false)
    assert.equal(f.s.status().receipt.hash,sha('early'))
    const locked=await f.send('finish',{file:'improved'})
    assert(locked.status.closed);assert.equal(f.open(phase).file,'improved')
  })
  test(phase+' · 仅存稿后中途退出，到点恢复时自动交最后有效版',async t=>{
    const f=fixture(t)
    await startRound(f,phase)
    await f.send('finish',{file:'baseline'})
    await f.send('practice',{file:'baseline',vs:'dodge',pairs:1})
    await f.send('submit',{file:'better'})
    await f.send('finish',{file:'bad'})
    assert(!existsSync(f.s.sealPath()))
    f.time.ms=f.s.status().deadline+100
    f.reopen();await f.s.resume()
    const e=f.open(phase)
    assert.equal(e.reason,'deadline');assert.equal(e.requestedAt,null)
    assert.equal(e.used,2);assert.equal(e.file,'better')
    await assert.rejects(f.send('finish',{file:'late'}))
    await assert.rejects(f.send('seal',{hash:e.receipt.hash}))
  })
  test(phase+' · 截止前 1 毫秒的合格申请允许核验跨过截止，按到点归档',async t=>{
    const f=fixture(t)
    await startRound(f,phase)
    const deadline=f.s.status().deadline
    f.time.ms=deadline-1
    f.setWorker(async(op,{file})=>{
      f.time.ms=deadline+600
      return {valid:true,card:{sha256:sha(file),kit:{}}}
    })
    await f.send('finish',{file:'right-before-end'})
    const e=f.open(phase)
    assert.equal(e.receipt.received,deadline-1);assert.equal(e.closed,deadline)
    assert.equal(e.reason,'deadline');assert.equal(e.file,'right-before-end')
  })
}
test('06 文件赛 · 改版第 30 分钟开窗，第 40 分钟截止，裁判重启和收件校验遵守同一时限',async t=>{
  assert.deepEqual(cupLimits.final,{minutes:40,finishAfterMinutes:30,practice:null})
  assert.deepEqual(cupLimits.first,{minutes:60,finishAfterMinutes:50,practice:null})
  assert.throws(()=>issuedLimits({...cupLimits,final:{...cupLimits.final,minutes:41}}))
  for(const how of ['seal','finish','deadline']){
    const f=fixture(t,cup(10))
    await startRound(f,'final')
    const start=f.time.ms
    assert.equal(f.s.status().seconds,2400)
    assert.equal(f.s.status().finishInSeconds,1800)
    f.time.ms=start+27*60000
    assert(!f.s.status().canFinish)
    f.time.ms=start+30*60000-1
    const {data,status}=await f.send('finish',{file:'candidate'})
    assert(data.earlyFinish&&!status.closed)
    await assert.rejects(f.send('seal',{hash:status.receipt.hash}),/未封卷/)
    f.time.ms++
    f.reopen();await f.s.resume()
    assert(f.s.status().canFinish)
    assert.equal(f.s.status().seconds,600)
    if(how==='seal')await f.send('seal',{hash:status.receipt.hash})
    if(how==='finish')await f.send('finish',{file:'approved'})
    if(how==='deadline'){
      f.time.ms=start+40*60000-1
      assert(f.s.status().canFinish)
      f.time.ms++
      await assert.rejects(f.send('finish',{file:'too-late'}))
      f.reopen();await f.s.resume()
    }
    const v=f.open('final')
    assert.equal(v.file,how==='finish'?'approved':'candidate')
    assert.equal(v.closed,start+(how==='deadline'?40:30)*60000)
    assert.throws(()=>cupEntry(f.host,f.s.encode('final',{...v,requestedAt:start+27*60000}),'A','final'))
  }
})
test('旧双席赛第二轮沿用首版同样要等满 27 分钟，可以在窗口用首版回执封卷',async t=>{
  const f=fixture(t);await startRound(f,'final')
  const hash=f.s.status().firstHash
  await assert.rejects(f.send('seal',{hash}),/未封卷/)
  assert(!existsSync(f.s.sealPath()))
  f.ready()
  await f.send('seal',{hash})
  const e=f.open('final')
  assert(e.receipt.carry)
  assert.equal(e.file,'my-first');assert.equal(e.closed-e.start,27*60000)
})
test('双席发令材料与计时规则同源，两张发令卡都能找到相同的指令与叫回通知',()=>{
  assert.equal(prompts.length,2)
  const pages=[hostGuide({name:'trial',session:'event',kitHash:'code'}),seatGuide('A'),seatGuide('B')]
  for(const [i,phase] of ['first','final'].entries()){
    const rule=cupLimits[phase],msg=prompts[i].body
    assert(msg.includes('满 '+rule.finishAfterMinutes+' 分钟'))
    assert(msg.includes('超过 '+(rule.minutes-rule.finishAfterMinutes)*60+' 秒'))
    for(const word of ['canFinish','finish','seal','submit','status','不限局数','不发源码','CONTROLS.md','selftest'])assert(msg.includes(word),word)
    assert(!/AA-Seat-|[A-Z]:\\|赛号|gull|wick|bell|post|Codex|OpenCode/.test(msg))
    assert(promptSheet.includes(msg))
  }
  assert.match(prompts[1].body,/start final/)
  assert.match(prompts[1].body,/practice --vs=all-opponents/)
  assert.match(prompts[1].body,/history\/first\.pilot\.js/)
  for(const text of [readyCheck,recall,...prompts.map(p=>p.body)]){
    for(const page of pages)assert(page.includes(text))
  }
  assert.match(recall,/勿重新开赛/)
})
test('核验跨过开窗时刻后需要再申请，没交的草稿不会因 seal 被拒而丢失',async t=>{
  const f=fixture(t)
  await startRound(f,'first')
  const open=f.s.status().finishOpensAt
  f.time.ms=open-6000
  await f.send('submit',{file:'early'})
  writeFileSync(join(f.dir,'Work/entrant.pilot.js'),'pending-edit')
  f.s.capture()
  await assert.rejects(f.send('seal',{hash:sha('early')}),/未封卷/)
  assert(f.s.status().checking)
  f.time.ms+=2000;await f.s.settle()
  assert.equal(f.s.status().receipt.hash,sha('pending-edit'))
  f.setWorker(async(op,{file})=>{
    f.time.ms+=4500
    return {valid:true,card:{sha256:sha(file),kit:{}}}
  })
  const result=await f.send('finish',{file:'approved'})
  assert(result.data.earlyFinish&&result.status.canFinish&&!result.status.closed)
  assert.equal(result.status.receipt.received,open-4000)
  assert.equal(result.status.receipt.verified,open+500)
  assert(!existsSync(f.s.sealPath()))
  await f.send('seal',{hash:sha('approved')})
  assert.equal(f.open('first').requestedAt,open+500)
})
test('离线双席 · 固定六图四航线，首轮 48、终版 192、交叉验证 192 局各自使用新开局',()=>{
 const p=policy()
 assert.deepEqual(p.limits,limits)
 assert.deepEqual(p.seats,['A','B'])
 assert.throws(()=>policy(3))
 const old=new Set()
 for(const [phase,total] of Object.entries({first:48,final:192,compare:192})){
   const list=plan(p,phase,'2'.repeat(64))
   assert.equal(list.length,total)
   assert.equal(new Set(list.map(g=>g.map)).size,6)
   const seen=new Set()
   for(let i=0;i<list.length;i+=2){
     const a=list[i],b=list[i+1]
     assert.equal(a.draw,b.draw);assert.equal(a.blue,b.red);assert.equal(a.red,b.blue);assert(!old.has(a.draw));seen.add(a.draw)
   }
   assert.equal(seen.size,phase==='final'?96:24)
   for(const draw of seen)old.add(draw)
 }
})
test('离线双席 · 把换边组作为抽样单元，不把全胜组拆成单局随机抽取',()=>{
 const rows=[{map:'coast',draw:'m',blue:'A',red:'B',winner:'A',points:[3,0]},{map:'coast',draw:'m',blue:'B',red:'A',winner:'A',points:[0,3]}]
 const sheet={phase:'first',rows,scores:{maps:{coast:{name:'海面'}}}}
 const m=measured(sheet,120)
 assert.equal(m.a,1);assert.equal(m.diff,6);assert.equal(m.low,6);assert.equal(m.high,6)
 assert.throws(()=>measured({...sheet,rows:[...rows].reverse()}))
 assert.throws(()=>measured({...sheet,rows:[rows[0]]}))
})
test('离线双席 · 工作区限制链接、路径穿越、Windows 保留名与额外权限',t=>{
 const f=fixture(t),base=join(f.dir,'Work')
 for(const path of ['../Judge/station.json','C:/drive.txt','path/../../test','.git/config','CON','COM1.txt','a.txt:jam','text. '])assert.throws(()=>inRoot(base,path))
 writeFileSync(join(base,'normal.txt'),'ok')
 try{
    linkSync(join(base,'normal.txt'),join(base,'other.txt'))
    assert.throws(()=>inRoot(base,'other.txt'))
 }catch(e){
    if(!['EPERM','ENOTSUP','EACCES'].includes(e.code))throw e
    t.diagnostic('外层操作系统已禁止创建硬链接。原生 Windows 还会检查成功建立链接后本工具的拒绝行为。')
 }
 const opt=openSettings(f.dir)
 assert.equal(opt.default_agent,'air-seat')
 assert.deepEqual(opt.permissions,opt.agents['air-seat'].permissions)
 assert.equal(opt.permissions[0].effect,'deny')
 assert.deepEqual(opt.permissions.slice(1).map(r=>r.action),['duel_list','duel_read','duel_write','duel_replace','duel_arena','duel_calc'])
})
