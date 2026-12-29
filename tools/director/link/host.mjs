import {createServer} from 'node:tls'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {existsSync,mkdirSync,readFileSync} from 'node:fs'
import {once} from 'node:events'
import {check,digest,token,validToken,privateIP,frames,read,write,requestFor,send} from './protocol.mjs'

function cert(dir,host){
  const key=join(dir,'server.key'),pem=join(dir,'server.pem')
  if(!existsSync(pem)||!existsSync(key)){
    const git=join(process.env.ProgramFiles??'C:/Program Files','Git/usr/bin/openssl.exe')
    const bin=process.platform==='win32'&&existsSync(git)?git:'openssl'
    execFileSync(bin,['req','-x509','-newkey','ec','-pkeyopt','ec_paramgen_curve:P-256','-nodes','-days','30',
      '-keyout',key,'-out',pem,'-subj','/CN=Aerial-Arena-Coach','-addext','subjectAltName=IP:'+host],
      {windowsHide:true,timeout:15000,stdio:'pipe'})
  }
  return {key:readFileSync(key),cert:readFileSync(pem,'utf8')}
}
export async function openHost({dir,host,port=0,live=false,waitMs=900000,onStatus=()=>{}}){
  check(privateIP(host),'只允许指定本机、局域网或私有组网地址')
  mkdirSync(dir,{recursive:true,mode:0o700})
  const path=n=>join(dir,n),file=path('pair.json'),device=path('device.json')
  const tls=cert(dir,host)
  const prior=existsSync(file)?read(file):null
  check(!prior||prior.host===host&&prior.live===live&&prior.cert===tls.cert,'配对的机器或模式已变化')
  const reportFile=path('link.json')
  const report=existsSync(reportFile)?read(reportFile):{live,connections:0,disconnects:0,reissued:0,answers:[],duplicates:0}
  let socket,pending,connected,closing=false
  const ready=new Promise(resolve=>{connected=resolve})
  const clients=new Set()
  const notify=state=>{
    report.status=state
    write(reportFile,report)
    onStatus(state,report)
  }
  function dispatch(){
    if(!pending||!socket)return
    if(pending.sent)report.reissued++
    pending.sent=true
    send(socket,pending.job)
    notify('等待远程教练 · 第'+pending.job.round+'阶段 '+pending.job.scene)
  }
  function settle(error,answer){
    const task=pending
    if(!task)return
    clearTimeout(task.timeout)
    pending=null
    if(error)task.reject(error)
    else task.resolve(answer)
  }
  const server=createServer({...tls,minVersion:'TLSv1.3',handshakeTimeout:6000},s=>{
    clients.add(s)
    s.on('error',()=>{})
    const authTimer=setTimeout(()=>s.destroy(),8000)
    s.once('close',()=>{
      clearTimeout(authTimer)
      clients.delete(s)
      if(socket===s){
        socket=null
        if(!closing){report.disconnects++;notify('远程教练离线，等待自动重连')}
      }
    })
    frames(s,m=>{
      if(socket!==s){
        const valid=m.type==='hello'&&m.protocol===1&&m.session===invite.session&&m.live===live&&
          m.ticket===invite.ticket&&validToken(m.secret)&&(!existsSync(device)||read(device).key===digest(m.secret))
        if(!valid||closing){clearTimeout(authTimer);send(s,{type:'deny'});s.end();s.destroySoon();return}
        if(!existsSync(device))write(device,{key:digest(m.secret)})
        clearTimeout(authTimer)
        const last=socket
        socket=s
        last?.destroy()
        send(s,{type:'ok'})
        report.connections++
        notify('已连接远程教练')
        connected()
        dispatch()
        return
      }
      if(m.type==='bye'&&closing){s.end();return}
      if(m.type==='failed'&&pending&&m.id===pending.job.id){
        settle(Error('远程教练运行中断，请检查教练电脑的登录、模型与未决任务'))
        return
      }
      check(m.type==='reply'&&validToken(m.id),'回答无效')
      if(!pending||pending.job.id!==m.id){
        check(report.answers.some(r=>r.id===m.id),'答复编号错误')
        report.duplicates++
        send(s,{type:'ack',id:m.id})
        return
      }
      const {job}=pending
      check(typeof m.answer==='string'&&m.answer.trim()&&m.answer.length<=50000&&
        (live?/^[\w.:-]*opus[\w.:-]*$/i.test(m.model):m.model==='offline'),'模型或回答错误')
      const answered=report.answers.find(r=>r.id===m.id)
      const fingerprint=digest(m.answer)
      check(!answered||answered.fingerprint===fingerprint,'同一任务出现不同答案')
      if(!answered)report.answers.push({id:m.id,round:job.round,scene:job.scene,model:m.model,cached:m.cached===true,fingerprint})
      const record=path('reply-'+m.id+'.json')
      write(record,{id:m.id,answer:m.answer})
      notify('远程教练已回复')
      send(s,{type:'ack',id:m.id})
      settle(null,m.answer)
    })
  })
  server.maxConnections=8
  const invite=prior??{protocol:1,host,port,live,ticket:token(),session:token(),cert:tls.cert}
  server.listen({host,port:invite.port,exclusive:true})
  await once(server,'listening')
  invite.port=server.address().port
  write(file,invite)
  notify('等待远程教练配对')
  return {file,invite,report,ready,
    async ask(serial,prompt,meta){
      check(!closing&&!pending,'同一教练已有未完成请求')
      const job=requestFor(invite.session,serial,prompt,meta)
      const record=path('reply-'+job.id+'.json')
      if(existsSync(record)){
        const saved=read(record)
        check(saved.id===job.id&&report.answers.some(e=>e.id===job.id&&digest(saved.answer)===e.fingerprint),'已保存的远程回执有误')
        return saved.answer
      }
      return new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>settle(Error('等待远程教练超时，可恢复续跑')),waitMs)
        pending={resolve,reject,job,timeout}
        dispatch()
      })
    },
    async close(ok=false){
      closing=true
      settle(Error('本场已关闭'))
      const end=new Promise(resolve=>server.close(resolve))
      send(socket,{type:'end'})
      const timer=setTimeout(()=>{for(const s of clients)s.destroy()},1500)
      await end
      clearTimeout(timer)
      notify(ok?'完成':'中断')
    }}
}
