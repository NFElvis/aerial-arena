// This CLI is distributed with the workstation. Untrusted pilot input is
// transmitted as plain text. Only the competition runtime executes a pilot.
const fs=require('node:fs')
const path=require('node:path')
const http=require('node:http')
const {createHash}=require('node:crypto')
const {gunzipSync}=require('node:zlib')
const {unzipSync}=require('fflate')
const root=__dirname
const show=value=>console.log(JSON.stringify(value,null,2))
const required=(a,msg)=>{if(!a)throw Error(msg)}
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
function inside(file){
  required(typeof file==='string'&&file.length&& !file.includes('\0'),'请输入本目录内的文件')
  const p=path.resolve(root,file)
  const allowed=v=>{const r=path.relative(fs.realpathSync(root),v);return !!r&&!r.startsWith('..')&&!path.isAbsolute(r)}
  required(allowed(p),'只能读写选手包内的文件')
  let ancestor=p
  while(!fs.existsSync(ancestor)&&ancestor!==root)ancestor=path.dirname(ancestor)
  required(ancestor===root||allowed(fs.realpathSync(ancestor)),'路径跳出了选手目录')
  return p
}
const read=name=>fs.readFileSync(inside(name),'utf8')
const json=name=>JSON.parse(read(name))
function pilot(file){
  const path=inside(file)
  required(fs.existsSync(path),'缺少 '+file+'。请复制 examples/template.pilot.js 并完成本人的驾驶程序')
  const bytes=fs.readFileSync(path)
  required(bytes.length>0&&bytes.length<=131072,'文件为空或过大')
  return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)
}
function write(name,data,create=false){
  const dest=inside(name)
  fs.mkdirSync(path.dirname(dest),{recursive:true})
  if(create&&fs.existsSync(dest))return
  fs.writeFileSync(dest,data)
}
function net(op,args={}){
  const {port,id,token}=json('seat.json')
  required(Number.isInteger(port)&&port>=1&&port<65536&&/^[A-P]$/.test(id)&&/^[a-f0-9]{64}$/.test(token),'席位凭据不完整')
  const data=Buffer.from(JSON.stringify({op,args,id}))
  return new Promise((resolve,reject)=>{
    const request=http.request({host:'127.0.0.1',port,method:'POST',path:'/play',
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','Content-Length':data.length}},res=>{
      const chunks=[]
      res.on('data',part=>chunks.push(part))
      res.on('error',reject)
      res.on('end',()=>{
        try{
          const bytes=Buffer.concat(chunks)
          if(res.headers['content-type']==='application/zip'){
            const expected=res.headers['x-packet-digest']
            required(res.statusCode===200&&expected&&sha(bytes)===expected,'材料包不完整，重新运行 begin 获取')
            resolve({bytes,phase:res.headers['x-phase'],hash:expected})
          }else{
            const result=JSON.parse((res.headers['content-encoding']==='gzip'?gunzipSync(bytes):bytes).toString('utf8'))
            if(!result.ok)throw Error(result.error||'主办机拒绝了请求')
            const seat=json('seat.json')
            required(result.status?.id===seat.id&&result.status.session===seat.session&&result.status.kitHash===seat.kitHash&&
              Object.keys(seat.commitments).every(k=>seat.commitments[k]===result.status.commitments[k]),'赛事信息与席位文件不匹配')
            resolve(result)
          }
        }catch(e){reject(e)}
      })
    })
    request.setTimeout(20*60*1000,()=>request.destroy(Error('主办机超时，请先查看 status')))
    request.on('error',e=>reject(Error('无法连接本机裁判，请联系主办人。'+e.code)))
    request.end(data)
  })
}
const when=t=>t===null?'未开始':new Date(t).toISOString()
function status(v){
  console.log('席位 '+v.id+'  /  '+v.mode+'  /  '+v.stage+'  ·  '+(v.closed!==null?'已封卷':v.began===null?'尚未领包':'剩 '+v.seconds+' 秒')+
    '  ·  可练 '+v.remaining+' 局  ·  截止 '+when(v.deadline))
  console.log(v.receipt?'最近合格回执 '+v.receipt.hash+(v.receipt.carry?' · 沿用首版':''):'本阶段暂无合格提交')
}
function unpack(bytes,phase){
  const list=unzipSync(bytes)
  const prefix=phase==='first'?'':'halftime/'
  if(phase==='first'){
    const manifest=JSON.parse(Buffer.from(list['manifest.json']).toString('utf8'))
    const files={...list,'arena.cjs':fs.readFileSync(__filename)}
    delete files['manifest.json']
    const id=sha(JSON.stringify(Object.keys(files).sort().map(k=>[k,sha(files[k])])))
    required(manifest.kitHash===id&&id===json('seat.json').kitHash,'领到的开发包与发令前公布的版本不符')
  }
  for(const [k,v] of Object.entries(list)){
    required(/^[A-Za-z0-9_.\/-]+$/.test(k)&&!k.split('/').some(x=>!x||x==='.'||x==='..'),'材料文件名无效')
    write(prefix+k,v,true)
  }
  if(phase==='first'&&!fs.existsSync(inside('entrant.pilot.js'))){
    const id=json('seat.json').id
    // Replace only the placeholder id to avoid collisions on import.
    const text=read('examples/template.pilot.js').replace('id: pilot.local','id: pilot.local.'+id)
    write('entrant.pilot.js',text,true)
  }
  return Object.keys(list).length
}
function review(file,flags){
  const data=json(file)
  if(data.format==='arena-invitation-1'){
    const report=data.scores
    if(flags.pilot){
      const row=report.pilots?.find(p=>p.id===flags.pilot)
      required(row,'没有这个席位的统计')
      return show({seat:row,byMap:Object.fromEntries(Object.entries(report.maps).map(([k,v])=>[k,v.board.find(p=>p.id===flags.pilot)])),
        highlights:report.highlights.filter(m=>m.pair.includes(flags.pilot))})
    }
    return show({phase:data.phase,games:data.rows.length,board:report.board,matrix:report.matrix,highlights:report.highlights})
  }
  if(data.stats&&data.rows)return show({stats:data.stats,rows:data.rows.map(r=>[r.no,r.map,r.outcome,r.reason,r.life])})
  const lab=require('./physics.cjs')
  const tick=Number(flags.at??0)
  required(Number.isFinite(tick)&&tick>=0,'--at 单位为秒')
  const state=lab.restore(data,Math.floor(tick*10))
  show({time:state.tick/60,blue:lab.observe(state,0),red:lab.observe(state,1)})
}
function retryLine(file,flags){
  const side=flags.side??'blue',time=Number(flags.at??0),steps=Number(flags.steps??20)
  required(['blue','red'].includes(side)&&Number.isFinite(time)&&time>=0&&Number.isSafeInteger(steps)&&steps>=1&&steps<=1800,
    '示例 fork halftime/replays/00001.sortie.json --side=red --at=1.5 --steps=20')
  const decision=Math.floor(time*10)
  const lab=require('./physics.cjs'),packet=json(file)
  const start=lab.restore(packet,decision)
  required(start.winner===null&&start.tick<packet.record.decision.score.tick,'请选终局前的决策时刻')
  const name='plans/retry-'+side+'-'+decision+'-'+Date.now()+'.json'
  const plan={replay:file,decision,keepRecorded:true,routes:[
    {name:'复现双方原动作',plan:[{steps}]},
    {name:'只把本方改为空操作',plan:[{steps,[side]:{}}]}]}
  write(name,JSON.stringify(plan,null,2))
  console.log('方案 '+name+' · 改完后运行 node arena.cjs predict '+name)
  console.log('保留原操纵的飞行员不会响应路线变化，推演止于录像结束。')
  return predict(name)
}
function predict(file){
  const lab=require('./physics.cjs'),input=json(file)
  const packet=input.replay?json(input.replay):undefined
  required(!input.keepRecorded||packet,'保留原操作需要指定录像')
  const initial=packet?lab.restore(packet,input.decision??0):lab.start(input)
  required(Array.isArray(input.routes)&&input.routes.length,'请填写 routes')
  const routes=input.routes.map(item=>{
    const f=input.keepRecorded?lab.retest(packet,input.decision??0,item.plan):lab.branch(initial,item.plan)
    const end=f.track.at(-1)
    return {name:item.name,elapsed:(f.state.tick-initial.tick)/60,clearance:f.clearance,
      peakG:f.state.p.map((_,i)=>Math.max(...f.track.map(row=>Math.abs(row.planes[i].g)))),
      end:end.planes,winner:f.state.winner,reason:f.state.reason,atTapeEnd:f.atTapeEnd}
  })
  show(routes)
}
async function main(){
  const [op,...parts]=process.argv.slice(2)
  const flags=Object.create(null),pos=[]
  for(const text of parts){
    const m=text.match(/^--([a-z]+)(?:=(.+))?$/)
    if(m)flags[m[1]]=m[2]??true
    else if(text.startsWith('--'))throw Error('选项格式不正确 '+text)
    else pos.push(text)
  }
  const options={fork:['at','steps','side'],practice:['map','seed','lane','pairs','vs','file','other','tapes','trace'],review:['pilot','at']}
  for(const key of Object.keys(flags))required(options[op]?.includes(key),'无效选项 --'+key)
  if(op==='review')return review(pos[0]??'halftime/index.json',flags)
  if(op==='fork')return retryLine(pos[0],flags)
  if(op==='predict')return predict(pos[0]??'examples/plan.json')
  if(op==='env'||op==='status'){
    const {status:v}=await net(op,op==='env'?{runtime:process.versions.node}:{})
    if(op==='env')console.log('环境正常。这里只检查连接，不表示交卷通过。Node '+process.versions.node+' · 裁判 '+v.hostRuntime)
    status(v);show(v);return
  }
  if(op==='begin'){
    const {status:before}=await net('status')
    const {bytes,phase,hash}=await net(op)
    required(phase===before.phase&&(phase==='first'||before.firstPackage===hash),'本次发包阶段或中场包与公布记录不符')
    const count=unpack(bytes,phase)
    console.log('收到 '+count+' 个文件，保留现有工作文件。校验值 '+hash)
    const {status:v}=await net('status');status(v)
    console.log(phase==='first'?'先读 START.md 和 RULES.md，再编辑 entrant.pilot.js。':'中场资料在 halftime/，固定首版可用 '+v.opponents.map(s=>'v1-'+s).join('、'))
    return
  }
  if(op==='seal'){
    required(/^[0-9a-f]{64}$/.test(pos[0]),'请提供回执中的完整校验值。此操作不可撤回。')
    status((await net('seal',{hash:pos[0]})).status);return
  }
  if(!['check','submit','practice'].includes(op)){
    console.log('node arena.cjs env | begin | status | check [文件] | practice [--vs=...] | review | fork | predict | submit | seal <指纹>')
    process.exitCode=1;return
  }
  if(op==='submit')required(!parts.length,'只提交本目录 entrant.pilot.js')
  const file=pilot(op==='check'?pos[0]??'entrant.pilot.js':flags.file??'entrant.pilot.js')
  const args={file}
  if(op==='practice'){
    Object.assign(args,{map:flags.map??'coast',vs:flags.vs??'track',pairs:Number(flags.pairs??1),seed:Number(flags.seed??1),
      lane:flags.lane===undefined?undefined:Number(flags.lane),tapes:!!flags.tapes,trace:!!flags.trace})
    if(args.vs==='self'){required(flags.other,'自战请指定 --other=另一个文件.pilot.js');args.other=pilot(flags.other)}
  }
  const {data,status:v}=await net(op,args)
  status(v)
  if(!data.valid){
    console.error('未通过',data.step??'练习',data.scenario??'',data.problem)
    show(data);process.exitCode=2;return
  }
  if(op==='practice'){
    const folder='practice/'+v.phase+'-'+Date.now()+'-'+v.used
    const {recordings,...report}=data
    write(folder+'/report.json',JSON.stringify(report,null,2))
    recordings.forEach((text,i)=>write(folder+'/replays/'+String(i+1).padStart(3,'0')+'.sortie.json',text))
    console.log('战报 '+folder+'/report.json')
    show({vs:data.vs,...data.stats,duels:data.rows.map(r=>({no:r.no,map:r.map,lane:r.lane,side:r.me?'red':'blue',result:r.outcome,
      seconds:r.seconds,life:r.life,reason:r.reason,peak:r.usage[r.me].peak,error:r.problem}))})
    if(data.stats.penalties)process.exitCode=2
  }else if(op==='submit'){
    required(sha(file)===v.receipt?.hash,'回执与本机文件不符')
    write('receipts/'+v.phase+'-'+v.receipt.version+'.json',JSON.stringify(v.receipt,null,2))
    write('receipts/'+v.phase+'-'+v.receipt.version+'.pilot.js',file,true)
    console.log('交卷合格，已保留本次快照与主办机回执。')
    show(v.receipt)
  }else{
    console.log('双席检查通过。检查不等于提交。')
    show({card:data.card,probes:data.tests.length-2,flights:data.tests.slice(-2)})
  }
}
main().catch(e=>{console.error(e.message??String(e));process.exitCode=1})
