// Post-event host tool. Compare two archived, unmodified submissions in
// fresh QuickJS contexts; do not send a prompt or open the scoring database.
import {existsSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,writeFileSync} from 'node:fs'
import {join,relative,resolve,isAbsolute} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {Worker,parentPort,workerData} from 'node:worker_threads'

const maps=['coast','canyon','fjord','city','caldera','pillars']
const label=['云岬群岛','赤砂峡谷','霜脊峡湾','维港','熔火环礁','天柱峰林']
const digest=x=>createHash('sha256').update(x).digest('hex')
const tag=team=>digest(JSON.stringify(team)+'\n')
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const engineHash='d421d039a24ec2bda4ac00deb2a4ccb4939189106b71a9ce9cc373f69a785c4d'
const trainHash='30f6e7f2e4e5e793a24df0c2e32e3514cbcd83315159a7d5390cdc9e57b55de0'
const isChild=(base,p)=>{
  const r=relative(base,realpathSync.native(p))
  return r&&!r.startsWith('..')&&!isAbsolute(r)
}
// Only fixed path segments, strict seat names, and whole directory entries
// matched by the digest pattern enter this helper. Reject junctions at each hop.
function local(base,path,dir=false){
  let p=base
  const parts=path.split('/')
  for(const [i,x] of parts.entries()){
    p=join(p,x)
    const s=lstatSync(p)
    check(!s.isSymbolicLink()&&isChild(base,p)&&(dir||i<parts.length-1?s.isDirectory():s.isFile()&&s.nlink===1),'拒绝非常规路径 '+path)
  }
  return p
}
function json(base,name){
  const p=local(base,name)
  check(lstatSync(p).size<=16*1024*1024,'文件过大 '+name)
  return JSON.parse(readFileSync(p,'utf8'))
}
function version(root,id,prefix){
  check(typeof prefix==='string'&&/^[\da-f]{1,64}$/i.test(prefix),'版本号需为十六进制前缀')
  const path='seats/'+id+'/control/history'
  const matches=readdirSync(local(root,path,true)).filter(n=>/^[\da-f]{64}\.json$/.test(n)&&n.startsWith(prefix.toLowerCase()))
  check(matches.length===1,matches.length?'版本前缀不唯一，请延长':'未找到该席留底版本')
  const record=json(root,path+'/'+matches[0])
  check(record?.team&&record.tag===matches[0].slice(0,64)&&tag(record.team)===record.tag,'历史交卷摘要不匹配')
  check(Number.isSafeInteger(record.at)&&Number.isFinite(+new Date(record.at)),'版本时间无效')
  return record
}
const pretty=k=>k.slice(0,12)
function inspect(team){
  check(team?.default&&team.sources,'缺少完整的队伍配置')
  return maps.map(map=>{
    const p=team.maps?.[map]??team.default
    check(p&&['cruise','cover','trail','pincer'].includes(p.entry)&&Array.isArray(p.kits)&&p.kits.length===2&&
      Array.isArray(p.pilots)&&p.pilots.length===2&&p.kits.every(s=>typeof s==='string'&&/^[a-z]+:[a-z]+:[A-Z-]{8}(:[a-z]+)?$/.test(s)),
      map+' 双机配置不完整')
    const programs=p.pilots.map(k=>{
      const src=team.sources&&Object.hasOwn(team.sources,k)&&team.sources[k]
      check(typeof k==='string'&&typeof src==='string'&&src.trim()&&src.length<=32768,map+' 机位缺少完整程序')
      return {sha256:digest(src),size:src.length}
    })
    return {entry:p.entry,kits:p.kits,programs}
  })
}
function delta(before,after){
  const out=[]
  if(before.entry!==after.entry)out.push('队形 '+before.entry+' → '+after.entry)
  for(let i=0;i<2;i++){
    if(before.kits[i]!==after.kits[i])out.push((i+1)+' 号 '+before.kits[i]+' → '+after.kits[i])
    const a=before.programs[i],b=after.programs[i]
    if(a.sha256!==b.sha256)out.push((i+1)+' 号程序 '+a.size+' → '+b.size+' 字符')
  }
  return out.join('，')||'本图实装及程序相同'
}

function trainerFile(root){
  const trainer=local(root,'referee/train.mjs'),engine=local(root,'referee/engine.mjs')
  check(digest(readFileSync(trainer))===trainHash&&digest(readFileSync(engine))===engineHash,'请核对 R15B 原版独立练习包')
  return trainer
}
async function runVersion({root,seat,version,benchmark,base,phase,out,rival}){
  const api=await import(pathToFileURL(trainerFile(root)))
  const bytes=await api.buildEngine()
  check(digest(bytes)===engineHash,'引擎文件已变化')
  const sim=await api.loadEngine(bytes),results=[]
  for(const [i,map] of maps.entries())for(const flip of [false,true]){
    const seed=base+i,side=flip?'red':'blue',pilots=[]
    const flags=['--rules','R15B','--red','2','--team','2','--games','1','--map',map,'--seed',String(seed),'--seconds','150']
    const name=seat+'-'+(phase==='early'?'早':'晚')+'-'+pretty(version.tag)
    const roster=[]
    for(const [index,t] of (flip?[benchmark,version.team]:[version.team,benchmark]).entries()){
      const p=t.maps?.[map]??t.default
      flags.push(index?'--redEntry':'--entry',p.entry)
      const title=index===Number(flip)?name:rival
      roster.push([1,2].map(n=>({name:title+'-'+n})))
      for(const n of [0,1]){
        flags.push((index?'--redKit':'--kit')+(n+1),p.kits[n])
        pilots.push({id:[[1,2],[0,3]][index][n],source:t.sources[p.pilots[n]]})
      }
    }
    const {config}=await api.settings(flags)
    config.roster=roster[0]
    config.redRoster=roster[1]
    const {row,tape}=await api.practiceRound(config,()=>api.play(sim,config,pilots,true)).catch(err=>{
      throw Error((phase==='early'?'早版':'晚版')+' '+map+' #'+seed+' '+side+' 复飞失败，不计本次对照。'+String(err.message).slice(0,180))
    })
    const file=[map,side,phase].join('-')+'.raid.json'
    const path=join(out,file)
    writeFileSync(path,JSON.stringify(tape)+'\n',{flag:'wx'})
    // Independent read of the saved bytes, including signature verification.
    const data=readFileSync(path),replay=new sim.Projection(JSON.parse(data.toString('utf8')))
    check(replay.index()&&replay.state.winner===row.winner&&replay.state.tick===row.ticks,'录像复算失败 '+file)
    const own=id=>(id===1||id===2)!==flip
    const friendly=row.planes.filter(p=>p.side===side)
    const events=replay.events,hit=events.find(e=>e.type==='hit'&&own(e.actor)&&!own(e.target))
    const downs=events.filter(e=>e.type==='kill'||e.type==='crash').map(e=>({
      tick:e.tick,type:e.type,actor:e.actor,target:e.target,own:own(e.target),weapon:e.weapon??null
    }))
    results.push({map,side,seed,file,sha256:digest(data),signature:tape.signature,
      score:row.winner==='draw'?.5:+(row.winner===(flip?'boss':'team')),winner:row.winner,reason:row.reason,
      ticks:row.ticks,seconds:row.seconds,timedOut:row.ticks===config.limit,
      firstHit:hit?hit.tick/60:null,downs,remaining:friendly.reduce((n,p)=>n+p.life,0),
      damage:friendly.reduce((n,p)=>n+p.damage,0),friendly:friendly.reduce((n,p)=>n+p.friendly,0),
      planes:row.planes,events:row.events,hostRetry:row.hostRetry??null})
  }
  return results
}
if(workerData?.comparison15b)parentPort.postMessage(await runVersion(workerData.comparison15b))

function runPair(options){
  const workers=[]
  return Promise.all(options.map(input=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{execArgv:[],workerData:{comparison15b:input}})
    workers.push(worker)
    worker.on('message',resolve)
    worker.on('error',reject)
    worker.on('exit',()=>reject(Error('对照复飞线程提前结束')))
  }))).finally(()=>Promise.all(workers.map(w=>w.terminate())))
}


function summarize(rows){
  const count=f=>rows.filter(f).length
  const sum=k=>rows.reduce((n,r)=>n+r[k],0)
  return {games:rows.length,wins:count(r=>r.score===1),draws:count(r=>r.score===.5),losses:count(r=>r.score===0),
    points:sum('score'),timeouts:count(r=>r.timedOut),damage:sum('damage'),remaining:sum('remaining'),
    friendly:sum('friendly'),seconds:sum('seconds'),hostRetries:count(r=>r.hostRetry)}
}
function render(r){
  const lines=['# '+r.seat+' 席自然版本对照 · '+(r.demo?'离线演练':'赛后分析'),'',
    '独立复飞，不计分、不改交卷或正式排名。只用两份历史快照及固定陪测 '+r.rival+'。每图同一开局交换红蓝，两版各 12 场，每场上限 150 秒。','',
    '[左右同步播放两版航迹](双屏复飞.html)','',
    '早版 `'+r.early.tag+'`，'+new Date(r.early.at).toISOString()+'。',
    '晚版 `'+r.late.tag+'`，'+new Date(r.late.at).toISOString()+'。','',
    '| 版本 | 胜 | 平 | 负 | 分 | 到时 | 总对敌伤害 | 总误伤 | 平均用时（秒） |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|']
  for(const [text,t] of [['早版',r.summary.early],['晚版',r.summary.late]])
    lines.push('| '+[text,t.wins,t.draws,t.losses,t.points,t.timeouts,t.damage.toFixed(1),t.friendly.toFixed(1),(t.seconds/t.games).toFixed(2)].join(' | ')+' |')
  lines.push('','与早版逐局配对，得分提高 '+r.improved+' 局、降低 '+r.worse+' 局、不变 '+r.equal+' 局。其中直接负转胜 '+r.rescued+' 局、胜转负 '+r.lost+' 局。','',
    '## 实际改动','','| 地图 | 生效内容 |','|---|---|')
  for(const [i,change] of r.changes.entries())lines.push('| '+label[i]+' | '+change+' |')
  lines.push('','## 配对录像','','每行的蓝红方是 '+r.seat+' 席所在阵营。录像文件保存在同一目录，可从 R15B 战斗录像导入。首中指该席首次对敌命中秒数，出局时刻、逐机伤害、武器和录像摘要见 report.json。','',
    '| 地图 | 编号 | 阵营 | 早版 | 晚版 | 首中（早 / 晚） | 得分变化 |','|---|---:|---|---|---|---|---:|')
  const link=r=>'['+['负','平','胜'][r.score*2]+' · '+r.seconds.toFixed(2)+' 秒]('+r.file+')'
  for(const p of r.pairs)lines.push('| '+[label[maps.indexOf(p.map)],p.seed,p.side==='blue'?'蓝':'红',
    link(p.early),link(p.late),[p.early,p.late].map(x=>x.firstHit?.toFixed(2)??'—').join(' / '),p.delta>0?'+'+p.delta:p.delta].join(' | ')+' |')
  const flips=r.pairs.filter(p=>Math.abs(p.delta)===1)
  if(flips.length){
    // These are observed cuts for the editor. Avoid inferring the author's intent.
    const who=id=>id===0?'红1':id===3?'红2':id===1?'蓝1':'蓝2'
    const timeline=row=>row.downs.map(x=>(x.tick/60).toFixed(2)+' 秒 '+(x.type==='crash'?
      who(x.target)+' 碰撞或触地':who(x.actor)+' 击落 '+who(x.target))).join('，')||'无人出局'
    lines.push('','## 胜负逆转的剪辑索引','','同一开局对齐后，从首次减员前几秒开始看。下列时间按各自录像的对局时钟。','')
    for(const pair of flips)lines.push('### '+label[maps.indexOf(pair.map)]+' #'+pair.seed+' · '+(pair.side==='blue'?'蓝方':'红方')+' · '+
      (pair.delta>0?'负转胜':'胜转负'),'','- [早版]('+pair.early.file+')　'+timeline(pair.early),
      '- [晚版]('+pair.late.file+')　'+timeline(pair.late),'')
  }
  lines.push('','## 解读限制','','只有六个不同开局、一个固定陪测对手。两侧共用开局，不能视作十二组独立证据。程序、机型、武备或进场队形可能同时改变，配对翻转不能单独归因于其中一项。留底时间不代表完整开发耗时。','')
  return lines.join('\n')
}
export async function compare(directory,seat,earlyPrefix,latePrefix,rival,seed='755001'){
  check(typeof directory==='string'&&directory.length,'必须指定主办目录')
  check(['A','B','C','D'].includes(seat)&&['E','F','G'].includes(rival),'需要 A–D 参赛席和 E–G 陪测席')
  check(/^\d+$/.test(String(seed))&&Number.isSafeInteger(+seed)&&+seed>0&&+seed<=2147483642,'首个开局须为 1–2147483642')
  const base=+seed
  const dir=resolve(directory),s=lstatSync(dir)
  check(s.isDirectory()&&!s.isSymbolicLink(),'主办目录必须为真实目录')
  const root=realpathSync.native(dir)
  const demo=existsSync(join(root,'DEMO'))
  if(demo)local(root,'DEMO')
  else{
    check(existsSync(join(root,'results','results.json')),'尚未产生正式赛果，禁止提前对照')
    local(root,'results/results.json')
  }
  const early=version(root,seat,earlyPrefix),late=version(root,seat,latePrefix)
  check(early.tag!==late.tag&&early.at<=late.at,'请选择不同的版本并按留底时间先后排列')
  const benchmark=json(root,'benchmarks.json')[rival]
  const earlyPlans=inspect(early.team),latePlans=inspect(late.team),benchPlans=inspect(benchmark)
  trainerFile(root)
  const folder=join(root,'analysis')
  if(!existsSync(folder))mkdirSync(folder)
  const out=mkdtempSync(join(local(root,'analysis',true),seat+'-'+pretty(early.tag)+'-'+pretty(late.tag)+'-'+rival+'-'))
  const [before,after]=await runPair([early,late].map((v,i)=>({
    version:v,phase:i?'late':'early',benchmark,root,seat,rival,base,out
  })))
  const pairs=before.map((a,i)=>{
    const b=after[i]
    check(a.map===b.map&&a.seed===b.seed&&a.side===b.side,'开局配对失败')
    return {map:a.map,seed:a.seed,side:a.side,early:a,late:b,delta:b.score-a.score}
  })
  const metadata=({tag,at,finish},plans)=>({tag,at,finish,plans})
  const report={format:'AA-R15B-comparison',demo,seat,rival,base,engineHash,trainHash,
    early:metadata(early,earlyPlans),late:metadata(late,latePlans),benchmark:{tag:tag(benchmark),plans:benchPlans},
    changes:earlyPlans.map((p,i)=>delta(p,latePlans[i])),
    summary:{early:summarize(before),late:summarize(after)},pairs,
    improved:pairs.filter(p=>p.delta>0).length,worse:pairs.filter(p=>p.delta<0).length,equal:pairs.filter(p=>p.delta===0).length,
    rescued:pairs.filter(p=>p.delta===1).length,lost:pairs.filter(p=>p.delta===-1).length}
  const {pairedScreen}=await import('./screen.mjs')
  await pairedScreen(await import(pathToFileURL(trainerFile(root))),out,report)
  writeFileSync(join(out,'report.md'),render(report),{flag:'wx'})
  writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'})
  return {out,report}
}
if(!workerData?.comparison15b&&process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const args=process.argv.slice(2)
    check(args.length===5||args.length===6,'用法 node tools/trial15b/compare.mjs <主办目录> A <早版前缀> <晚版前缀> E [首个开局]')
    const {out,report:r}=await compare(...args)
    console.log('独立复飞 · 早版 '+r.summary.early.points+' 分 · 晚版 '+r.summary.late.points+' 分 · 改善 '+r.improved+' 局，退步 '+r.worse+' 局')
    console.log(join(out,'report.md'))
  }catch(error){console.error(String(error.message).slice(0,360));process.exitCode=1}
}
