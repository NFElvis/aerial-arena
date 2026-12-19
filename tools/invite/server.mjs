import {createServer} from 'node:http'
import {join} from 'node:path'
import {readFileSync,existsSync} from 'node:fs'
import {timingSafeEqual} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {openEvent,Notice} from './event.mjs'
import {runStage,packetPath} from './round.mjs'
import {buildBundle} from './bundle.mjs'
import {hashFile} from './archive.mjs'
import {zip,safeLabel,put,privateFile,read} from './io.mjs'
import {library,stream,restrict} from './films.mjs'
import {nonce,phases} from './schedule.mjs'

const isSecret=(value,token)=>typeof value==='string'&&typeof token==='string'&&/^[a-f0-9]{64}$/.test(value)&&
  timingSafeEqual(Buffer.from(value),Buffer.from(token))
const refuse=message=>{throw new Notice(message)}
const send=(res,v,code=200)=>{
  if(res.destroyed||res.headersSent)return
  const data=Buffer.from(JSON.stringify(v)),compress=data.length>8192
  res.writeHead(code,{'Content-Type':'application/json',...(compress?{'Content-Encoding':'gzip'}:{})})
  res.end(compress?gzipSync(data,{level:1}):data)
}
async function body(req){
  if(req.headers['content-type']!=='application/json')refuse('只收 JSON')
  const chunks=[]
  let n=0
  for await(const c of req){
    n+=c.length
    if(n>560000)refuse('请求过大')
    chunks.push(c)
  }
  try{return JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(Buffer.concat(chunks)))}
  catch{refuse('无法读取请求')}
}
function deliver(meet,bundle){
  const {session,admin,players,port,config,commitments}=meet.state
  const link='http://127.0.0.1:'+port+'/#'+admin
  put(privateFile(meet.dir,'打开赛务台.html'),'<!doctype html><meta charset="utf-8"><title>打开赛务台</title><a href="'+link+'">打开本机赛务台</a><script>location.replace(document.querySelector("a").href)</script>')
  for(const [id,p] of Object.entries(players)){
    const access={id,session,port,token:p.token,kitHash:bundle.kitHash,commitments}
    const bootstrap={...bundle.boots,'seat.json':JSON.stringify(access,null,2),
      'READY.md':'# '+id+' 席 · '+(config.mode==='official'?'邀请赛':'排练')+'\n\n在独立目录解压，仅使用本目录和主办人指定的工具。禁止读取其他席位、仓库源码或其他目录。不要外传 seat.json。\n\n先运行 node arena.cjs env，只验证连接。主办人发出开始信号后执行 node arena.cjs begin，首次领取即计时。读 START.md。开发完成后显式执行 node arena.cjs submit，核对回执。\n'}
    put(join(meet.dir,'deliver',id+'.zip'),zip(bootstrap))
  }
}
function validateOp(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||typeof value.op!=='string'||
    !value.args||typeof value.args!=='object'||Array.isArray(value.args))refuse('无效命令')
  return value
}
export async function host({dir,name='cup',mode='official',count=4,port,jobs=4,bundle,now,log=()=>{}}){
  safeLabel(name)
  if(!Number.isInteger(jobs)||jobs<1||jobs>8)throw Error('同时运行的裁判数应在 1 到 8 之间')
  bundle??=await buildBundle()
  const old=existsSync(privateFile(dir,'event.json'))?read(privateFile(dir,'event.json')):null
  if(old?.port&&port&&port!==old.port)throw Error('请复用原赛事端口，已发席位不能换地址')
  const expectedPort=old?.port??port??0
  if(!Number.isInteger(expectedPort)||expectedPort<0||expectedPort>65535)throw Error('端口无效')
  let meet,origin,play
  const passes=new Map(),wall=readFileSync(new URL('desk.html',import.meta.url))
  const ticket=(kind,phase,n=0)=>{
    const report=meet.state.reports[phase]
    if(!phases.includes(phase)||!report||!['zip','film','index','timeline'].includes(kind))refuse('尚未发布')
    if((kind==='film'||kind==='timeline')&&(!Number.isInteger(n)||n<1||n>report.games))refuse('场号无效')
    for(const [token,p]of passes)if(p.end<Date.now())passes.delete(token)
    const token=nonce()
    passes.set(token,{kind,phase,n,end:Date.now()+60000})
    return '/open/'+token+(kind==='film'?'?watch=ruling&view=pair&frame=0':'')
  }
  async function getResource(req,res,path){
    const token=path.slice('/open/'.length)
    const pass=passes.get(token)
    passes.delete(token)
    if(!pass||pass.end<Date.now())refuse('访问票已失效，请从赛务台重新打开')
    return play(res,pass.kind,pass.phase,pass.n)
  }
  async function handle(req,res){
    restrict(res)
    if(!meet||!play||req.headers.host!==origin.slice(7)||req.headers.origin&&req.headers.origin!==origin)refuse('仅限本机访问')
    const path=req.url.split('?')[0]
    if(req.method==='GET'&&path==='/'){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(wall);return
    }
    if(req.method==='GET'&&path.startsWith('/open/'))return getResource(req,res,path)
    if(req.method!=='POST'||!['/play','/manage'].includes(path)){res.writeHead(404).end();return}
    const secret=req.headers.authorization?.match(/^Bearer ([0-9a-f]{64})$/)?.[1]
    if(!secret)refuse('缺少凭据')
    const {op,args,id}=validateOp(await body(req))
    if(path==='/manage'){
      if(!isSecret(secret,meet.state.admin))refuse('需要主办方凭据')
      if(op==='release')meet.startPhase()
      else if(op==='absent'){
        const phase=meet.state.stage,seat=args.seat
        if(!['first','final'].includes(phase)||!meet.eligible(phase).includes(seat)||
          meet.state.players[seat][phase].began!==null)refuse('仅可标记没有开钟的席位')
        meet.lock(seat,phase,'absent')
      }else if(op==='run'){
        const phase=args.phase
        meet.ready(phase)
        void runStage(meet,phase,bundle,{jobs,progress:v=>{if(v.done%24===0||v.done===v.total)log(phase+' '+v.done+'/'+v.total)}})
          .then(v=>log(phase+' published '+v.games),e=>log('暂停 '+e.message))
      }else if(op==='ticket')return send(res,{ok:true,url:ticket(args.kind,args.phase,args.no)})
      else if(op!=='status')refuse('未知管理命令')
      return send(res,{ok:true,status:meet.overview()})
    }
    if(!meet.state.config.seats.includes(id)||!isSecret(secret,meet.state.players[id]?.token))refuse('席位不匹配')
    if(op==='begin'){
      const before=meet.status(id)
      if(before.stage==='final'&&(!before.firstPackage||!existsSync(packetPath(dir,'first'))))refuse('尚未准备好中场包')
      const {phase}=meet.begin(id)
      const headers={'Content-Type':'application/zip','X-Phase':phase,'X-Packet-Digest':phase==='first'?bundle.hash:before.firstPackage}
      if(phase==='first'){res.writeHead(200,headers);res.end(bundle.raw)}
      else stream(res,packetPath(dir,'first'),headers)
      return
    }
    if(op==='env'){
      const seat=meet.state.players[id]
      if(!seat.connected){
        seat.connected=meet.now()
        seat.runtime=typeof args.runtime==='string'&&/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(args.runtime)?args.runtime:null
        meet.log('connected',{id})
      }
    }
    if(op==='env'||op==='status')return send(res,{ok:true,status:meet.status(id)})
    const data=await meet.action(id,op,args)
    send(res,{ok:true,data,status:meet.status(id)})
  }
  const srv=createServer((req,res)=>handle(req,res).catch(e=>{
    if(e instanceof Notice)send(res,{ok:false,error:e.message},400)
    else{
      log('主办机故障 '+e.message)
      send(res,{ok:false,error:'主办机未完成本次操作，请查状态或联系主办人'},503)
    }
  }))
  await new Promise((ok,bad)=>{srv.once('error',bad);srv.listen(expectedPort,'127.0.0.1',ok)})
  try{
    port=srv.address().port
    origin='http://127.0.0.1:'+port
    meet=await openEvent(dir,{name,count,mode,kitHash:bundle.kitHash,revision:bundle.revision,now})
    if(meet.state.port&&meet.state.port!==port)throw Error('此赛事已有另一台服务')
    for(const [p,r]of Object.entries(meet.state.reports)){
      if(r.packetHash!==await hashFile(packetPath(dir,p)))throw Error('已封存的资料包损坏 '+p)
    }
    meet.state.port=port;meet.persist()
    play=library(dir,meet.state.judge,mode)
    deliver(meet,bundle)
  }catch(e){srv.close();throw e}
  const clock=setInterval(()=>{try{meet.tick()}catch(e){meet.issue='时钟保存失败，请检查磁盘';log(e.message)}},500)
  clock.unref()
  return {meet,port,origin,async close(){
    clearInterval(clock)
    await new Promise(done=>{srv.close(done);srv.closeIdleConnections()})
  }}
}
