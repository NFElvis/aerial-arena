// Same local command line for all entrants, independent of the editor.
const {drills,opponents:combatants,target,practiceHint}=require('./roster.mjs')
const {describe,accumulator,line:practiceLine}=require('./feedback.mjs')
const when=t=>new Date(t).toLocaleString('zh-CN',{hour12:false})
function status(s){
  const phase=s.phase==='first'?'首版':'改版'
  const timer=s.closed?'已封卷':s.began==null?'尚未计时':'剩 '+s.seconds+' 秒'
  console.log('席位 '+s.id+' · '+phase+' · '+timer+' · 已练 '+s.used+' 局 · 限时内不限总局数')
  if(s.deadline&&!s.closed){
    console.log('本机时间　可封卷 '+when(s.finishOpensAt)+'　截止 '+when(s.deadline))
    console.log(!s.seconds?'已截止，请停止开发，等待核验。':s.canFinish?'已进入封卷时段。选定版本后执行 finish。':
      '仍在开发期，距允许封卷还有 '+s.finishInSeconds+' 秒。submit 只保存，请继续测试和改进。')
  }
  if(s.opponents.length)console.log('可练首版 '+s.opponents.map(id=>'v1-'+id).join('、')+'　全部用 --vs=all-opponents')
  if(s.receipt)console.log('有效版本 #'+s.receipt.version+' '+s.receipt.hash+(s.receipt.carry?' · 沿用首版':''))
  if(s.checking)console.log('最新保存的文件待核验。')
  if(s.rejected&&!s.closed)console.log('未通过的更新 · '+s.rejected)
  if(!s.receipt&&!s.closed&&s.phase==='final')console.log('本轮还没有新合格稿，到点将沿用首版。')
  if(s.closed)console.log(s.receipt?'停止开发，交卷文件已经在裁判的 Return 目录生成。':'到点且未收到有效首版，请通知主办人。')
}
function archive(file){
  const name='history/'+sha(file)+'.pilot.js'
  if(!fs.existsSync(inside(name)))write(name,file,true)
  return name
}
function receipt(v,file){
  const r=v.receipt
  required(r?.hash===sha(file),'本次文件和有效回执不一致，请查 status')
  const path='receipts/'+v.phase+'-'+r.version
  write(path+'.json',JSON.stringify(r,null,2))
  write(path+'.pilot.js',file,true)
  return path+'.pilot.js'
}
function usage(){
  console.log('在 Work 内运行 .\\aa.cmd 加命令，或 ./node.exe arena.cjs 加命令。')
  console.log('env   status   start   start final   check   selftest   practice   predict   review   fork   history   submit   finish')
  console.log(practiceHint)
  console.log('领包后用 selftest [--file=try.pilot.js] [--trace] [--json] 做基础驾驶自测，不计分，不存稿。')
  console.log('开始前只用 env 或 status。收到发令再 start。例子与用法见 README.md，开赛后读 START.md。')
  console.log('submit 可随时存稿。看 status 的 canFinish，只有为 true 才能用 finish 或 seal 封卷。')
}
async function start(command,phase){
  required(phase==='first'||phase==='final','首版用 start，第二轮用 start final')
  const {status:before}=await net(command==='start'?'open':'status',{phase})
  const {bytes,files,hash,phase:opened,prior,development}=await net('begin',{phase:before.phase})
  required(opened===before.phase&&(opened==='first'||before.firstPackage===hash),'资料阶段或中场校验值不符')
  if(opened==='final'&&json('seat.json').qualified){
    required(development,'新席位缺少对应的开发材料')
    unpack(Buffer.from(development,'base64'),'first')
  }
  const count=opened==='first'?unpack(bytes,opened):files
  required(Number.isInteger(count)&&count>0,'中场资料没有完整送达')
  if(opened==='final'&&prior){
    required(sha(prior)===before.firstHash,'首版快照不一致')
    write('history/first.pilot.js',prior)
  }
  const {status:s}=await net('status');status(s)
  console.log('已领取 '+count+' 个文件。'+(opened==='first'?'从 START.md 开始，编辑 entrant.pilot.js。':
    '个人录像在 halftime/，有效首版在 history/first.pilot.js。可练 '+s.opponents.map(k=>'v1-'+k).join('、')+'，全部用 practice --vs=all-opponents。'))
}
async function practice(file,flags){
  const all=flags.vs==='all'
  const pairs=Number(flags.pairs??1),seed=Number(flags.seed??1),map=flags.map??'coast'
  const lane=flags.lane===undefined?undefined:Number(flags.lane)
  required(Number.isSafeInteger(pairs)&&pairs>0&&Number.isSafeInteger(seed)&&seed>=0&&Number.isSafeInteger(seed+pairs),'pairs 必须是正整数，seed 为非负整数')
  const {status:initial}=await net('status')
  required(initial.began!==null&&!initial.closed,'请先按发令开始本轮')
  const peers=initial.opponents.map(id=>'v1-'+id)
  const group=flags.vs==='all-opponents'
  if(group||flags.vs==='opponent'||flags.vs?.startsWith('v1-')){
    required(initial.phase==='final'&&peers.length,'仅中场后可与已封存首版互练')
    if(flags.vs==='opponent')required(peers.length===1,'请指定 --vs='+peers[0]+' 或 --vs=all-opponents')
    if(flags.vs.startsWith('v1-'))required(peers.includes(flags.vs),'可用对手 '+peers.join('、'))
  }
  const opponents=all?combatants:group?peers:[flags.vs==='opponent'?peers[0]:flags.vs??target]
  required(opponents.every(k=>drills.includes(k)||k==='self'||peers.includes(k)),practiceHint)
  const byOpponent=accumulator(),overall=accumulator()
  const perBatch=map==='all'?2:12
  const tallies={},totals={games:0,wins:0,draws:0,losses:0,penalties:0,points:0,contact:0,crashes:0}
  const name='practice/'+initial.phase+'-'+Date.now()+'-'+newID().slice(0,6)
  const multi=all||group||pairs>perBatch
  let last,part=0
  const snapshot=archive(file)
  const other=flags.vs==='self'?(required(flags.other,'自战请传 --other=另一个版本.pilot.js'),pilot(flags.other)):undefined
  if(other)archive(other)
  const feedback=()=>({overall:overall.report().all,byOpponent:byOpponent.report()})
  const progress=()=>write(name+'/summary.json',JSON.stringify({opponents,map,lane,seed,pairs,snapshot,totals,tallies,feedback:feedback(),parts:part},null,2))
  for(let offset=0;offset<pairs;offset+=perBatch)for(const vs of opponents){
    const take=Math.min(perBatch,pairs-offset)
    const {data,status:v}=await net('practice',{file,map,vs,pairs:take,seed:seed+offset,lane,other,trace:!!flags.trace,tapes:!!flags.tapes})
    if(!data.valid){show(data);process.exitCode=2;return}
    last=v
    const folder=multi?name+'/'+String(part+1).padStart(4,'0'):name
    const {recordings,...report}=data
    for(const row of report.rows){
      row.feedback=describe(row)
      overall.add('all',row)
      byOpponent.add(vs,row)
    }
    write(folder+'/report.json',JSON.stringify({...report,snapshot},null,2))
    recordings.forEach((text,i)=>write(folder+'/replays/'+String(i+1).padStart(3,'0')+'.sortie.json',text))
    for(const k of Object.keys(totals))totals[k]+=data.stats[k]
    for(const row of data.rows){
      const r=tallies[vs+'/'+row.map]??={W:0,D:0,L:0}
      r[row.outcome]++
    }
    part++;progress()
    if(multi)console.log('已完成 '+totals.games+' 局，最近 '+vs+'，报告 '+folder+'/report.json')
    else{
      console.log('战报 '+folder+'/report.json')
      show({duels:data.rows.map(r=>({no:r.no,map:r.map,lane:r.lane,side:r.me?'red':'blue',result:r.outcome,
        seconds:r.seconds,life:r.life,reason:r.reason,feedback:r.feedback,peak:r.usage[r.me].peak,error:r.problem}))})
    }
    if(v.closed||v.seconds<=0){status(v);return}
  }
  status(last)
  console.log('汇总 '+name+'/summary.json')
  const summary=feedback()
  for(const id of opponents)console.log(practiceLine(id,summary.byOpponent[id]))
  if(opponents.length>1)console.log(practiceLine('合计',summary.overall))
  console.log(JSON.stringify({opponents,...totals,tallies,snapshot}))
  if(totals.penalties)process.exitCode=2
}
async function main(){
  const [op,...parts]=process.argv.slice(2)
  if(!op||['help','--help','-h'].includes(op))return usage()
  const flags=Object.create(null),pos=[]
  for(const text of parts){
    const m=text.match(/^--([a-z]+)(?:=(.+))?$/)
    if(m)flags[m[1]]=m[2]??true
    else if(text.startsWith('--'))throw Error('选项格式不正确 '+text)
    else pos.push(text)
  }
  const options={fork:['at','steps','side'],practice:['map','seed','lane','pairs','vs','file','other','tapes','trace'],review:['pilot','at'],
    selftest:['file','trace','json']}
  for(const key of Object.keys(flags)){
    required(options[op]?.includes(key),'无效选项 --'+key)
    if(!['trace','tapes','json'].includes(key))required(typeof flags[key]==='string','请用 --'+key+'=值')
    else if(op==='selftest')required(flags[key]===true,'--'+key+' 无需赋值')
  }
  if(op==='selftest'){
    required(!pos.length,'驾驶自测指定文件请用 selftest --file=try.pilot.js')
    return driveTest(flags)
  }
  if(op==='env'||op==='status'||op==='clock'){
    const {status:v}=await net(op==='env'?'env':'status')
    if(op==='env')console.log('环境正常。工具 '+process.versions.node+' · 裁判 '+v.hostRuntime+'。检查不计时。')
    status(v);show(v);return
  }
  if(op==='start'||op==='begin'){
    required(pos.length<=1,'首轮用 start，第二轮用 start final')
    return start(op,pos[0]??'first')
  }
  if(op==='history'){
    const list=fs.existsSync(inside('history'))?fs.readdirSync(inside('history')).filter(x=>x.endsWith('.pilot.js')):[]
    return show(list.map(file=>'history/'+file))
  }
  if(op==='review')return review(pos[0]??'halftime/index.json',flags)
  if(op==='fork')return retryLine(pos[0],flags)
  if(op==='predict')return predict(pos[0]??'examples/plan.json')
  if(op==='seal'){
    required(/^[0-9a-f]{64}$/.test(pos[0]),'请使用有效回执中的完整校验值。常规交卷只需 finish。')
    status((await net('seal',{hash:pos[0]})).status);return
  }
  required(['check','submit','finish','practice'].includes(op),'未知命令，请看 help')
  required(pos.length<=(op==='check'?1:0),'仅 check 可以直接指定一个文件，交卷只用 entrant.pilot.js')
  const file=pilot(op==='check'?pos[0]??'entrant.pilot.js':flags.file??'entrant.pilot.js')
  if(op==='practice')return practice(file,flags)
  const {data,status:v}=await net(op,{file})
  status(v)
  if(op==='check'&&data.fields){
    const {completed,warnings}=data.fields
    for(const w of warnings)console.log('字段提醒 · '+w.stage+' 读到未定义的 '+w.path+(w.hint?'，请核对 '+w.hint:'，请核对 data/observation.json'))
    console.log('字段探测 '+completed+'/5，提醒 '+warnings.length+' 项。仅覆盖试运行路径，提醒不影响合规或封卷。')
  }
  if(!data.valid){show(data);process.exitCode=2;return}
  const snapshot=archive(file)
  if(op==='check'){
    console.log('双边检查通过，程序已备份。请以 status 显示的有效版本和封卷时段为准。')
    console.log('另用 selftest 检查实际操控。此处只确认程序能按规则运行。')
    show({card:data.card,probes:data.tests.length-2,flights:data.tests.slice(-2),fields:data.fields,snapshot})
  }else{
    const path=receipt(v,file)
    if(data.earlyFinish){
      // A rejected finish must never look like success to an unattended client.
      // Receipt and backup are still available to the participant.
      console.error('提前请求未封卷。本次合格稿已保存，计时继续。'+
        (v.canFinish?'核验期间已到开放时间，请选定后重新执行 finish。':'请继续优化，开放后需再次执行 finish。'))
      process.exitCode=3
    }else console.log(v.closed?'交卷已锁定。请停止编程。':'已保存合格版本，计时继续。')
    show({path,...v.receipt,closed:v.closed,canFinish:v.canFinish,finishInSeconds:v.finishInSeconds,
      earlyFinish:!!data.earlyFinish})
  }
}
main().catch(e=>{console.error(e.message??String(e));process.exitCode=1})
